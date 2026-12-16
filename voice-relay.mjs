// Relay only publicly link-shared encrypted LFT voice files. No credentials, storage or decryption.
const MAX=64*1024*1024+2048;
const headers={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const fail=(status)=>new Response('Voice file unavailable',{status,headers});
const permitted=u=>u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(u.hostname==='drive.google.com'||u.hostname==='drive.usercontent.google.com'||u.hostname.endsWith('.googleusercontent.com'));
async function relay(request,url){
 if(request.method!=='GET')return fail(405);
 if(request.headers.get('Sec-Fetch-Site')==='cross-site')return fail(403);
 const id=url.searchParams.get('id')||'',key=url.searchParams.get('resourcekey')||'';
 if(!/^[A-Za-z0-9_-]{10,150}$/.test(id)||(key&&!/^[A-Za-z0-9_-]{1,200}$/.test(key)))return fail(400);
 let dest=new URL('https://drive.usercontent.google.com/download');
 dest.searchParams.set('id',id);dest.searchParams.set('export','download');dest.searchParams.set('confirm','t');if(key)dest.searchParams.set('resourcekey',key);
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),45000);
 let reader;
 try{
  let res;
  for(let i=0;i<5;i++){
   if(!permitted(dest))return fail(502);
   res=await fetch(dest.href,{redirect:'manual',signal:ctrl.signal,headers:{'Accept':'application/octet-stream'},cf:{cacheTtl:0,cacheEverything:false}});
   if(![301,302,303,307,308].includes(res.status))break;
   const next=res.headers.get('location');await res.body?.cancel();if(!next)return fail(502);dest=new URL(next,dest);
  }
  if(!res?.ok||!res.body||/text\/html/i.test(res.headers.get('content-type')||'')||Number(res.headers.get('content-length'))>MAX){await res?.body?.cancel();return fail(502)}
  reader=res.body.getReader();
  let first=[],total=0,prefix=new Uint8Array(9),pos=0;
  while(pos<9){const {done,value}=await reader.read();if(done){await reader.cancel();return fail(415)}total+=value.byteLength;if(total>MAX){await reader.cancel();return fail(413)}first.push(value);const n=Math.min(9-pos,value.byteLength);prefix.set(value.subarray(0,n),pos);pos+=n}
  if(!['LFTVOICE1','LFTVOICE2'].includes(new TextDecoder().decode(prefix))){await reader.cancel();return fail(415)}
  const stream=new ReadableStream({
   async pull(controller){try{if(first.length){controller.enqueue(first.shift());return}const {done,value}=await reader.read();if(done){clearTimeout(timer);controller.close();return}total+=value.byteLength;if(total>MAX)throw Error('Size limit');controller.enqueue(value)}catch(e){clearTimeout(timer);await reader.cancel().catch(()=>{});controller.error(e)}},
   async cancel(){clearTimeout(timer);await reader.cancel().catch(()=>{})}
  });
  return new Response(stream,{headers:{...headers,'Content-Type':'application/octet-stream'}});
 }catch{await reader?.cancel().catch(()=>{});return fail(502)}
 finally{if(!reader)clearTimeout(timer)}
}
export default {async fetch(request,env){const url=new URL(request.url);if(url.pathname==='/api/voice-file')return relay(request,url);return env.ASSETS.fetch(request)}};
