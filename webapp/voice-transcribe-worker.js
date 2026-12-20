/* Preview: model and WASM served from this origin; browser-compatible JS module from pinned CDN. PCM stays in the worker. */
let engine=null, Streamer=null, loading=null, failedResource='', manifestPromise=null, activeModel='base';
const rawFetch=self.fetch.bind(self);
// Android's packaged WebView has no bundled model weights. Fetch only public static assets from the test deployment.
// Reuse the same public pinned model assets used by the Android 1.5.14 release. No recordings are sent to this host.
const modelOrigin='https://voice-memories-test-letters-for-tomorrow.denise-vollaro1.workers.dev';
const runtimeBase=new URL('/vm-model-base-v2/runtime/',modelOrigin);
let base=new URL('/vm-model-base-v2/',modelOrigin),modelBase=new URL('Xenova/whisper-base/',base);
self.fetch=async(input,init)=>{
 const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,self.location.href);
 const safe=url.origin+url.pathname;
 try{
  if(url.origin===modelBase.origin&&url.pathname.startsWith(modelBase.pathname)&&url.pathname.endsWith('.onnx')){
   if(!manifestPromise)manifestPromise=rawFetch(new URL('manifest.json',base),{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error('Model manifest HTTP '+r.status);return r.json()});
   const manifest=await manifestPromise;
   const file=url.pathname.slice(modelBase.pathname.length),entry=manifest[file];
   if(entry){
    const body=new ReadableStream({async start(controller){try{for(const part of entry.parts){const res=await rawFetch(new URL(part,modelBase),{credentials:'omit',referrerPolicy:'no-referrer'});if(!res.ok)throw Error('Model part HTTP '+res.status+' '+part);const reader=res.body.getReader();for(;;){const {done,value}=await reader.read();if(done)break;controller.enqueue(value)}}controller.close()}catch(e){controller.error(e)}}});
    return new Response(body,{status:200,headers:{'Content-Type':'application/octet-stream','Content-Length':String(entry.size)}});
   }
  }
  return await rawFetch(input,init)
 }catch(e){failedResource=safe;throw Error('Network: '+safe+' — '+String(e?.message||e))}
};
self.onmessage=async({data})=>{
 if(data.type!=='transcribe')return;
 let stage='runtime';failedResource='';
 try{
  const requested=data.model==='small'?'small':'base';
  if(requested!==activeModel){if(engine)await engine.dispose();engine=null;loading=null;manifestPromise=null;activeModel=requested;base=new URL(requested==='small'?'/vm-model-small-v1/':'/vm-model-base-v2/',modelOrigin);modelBase=new URL('Xenova/whisper-'+requested+'/',base)}
  if(!engine){
   self.postMessage({type:'loading'});
   if(!loading)loading=(async()=>{
    const {pipeline,env,WhisperTextStreamer}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
    Streamer=WhisperTextStreamer;env.allowLocalModels=true;env.allowRemoteModels=false;env.localModelPath=base.href;env.useBrowserCache=true;
    if(env.backends?.onnx?.wasm){env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;env.backends.onnx.wasm.wasmPaths=runtimeBase.href}
    stage='model';self.postMessage({type:'model'});
    return pipeline('automatic-speech-recognition','Xenova/whisper-'+activeModel,{device:'wasm',dtype:'q8',progress_callback:p=>{if(p.status==='progress'&&Number.isFinite(p.progress))self.postMessage({type:'progress',percent:Math.round(p.progress)})}});
   })();
   try{engine=await loading}catch(e){loading=null;throw e}
  }
  stage='inference';self.postMessage({type:'working'});
  const opts={task:'transcribe',do_sample:false,num_beams:data.lightweight?1:3,condition_on_prev_tokens:false};if(data.samples.length>25*16000){opts.chunk_length_s=25;opts.stride_length_s=4;}if(data.language!=='auto')opts.language=data.language;
  if(data.lightweight&&Streamer){let count=0;opts.streamer=new Streamer(engine.tokenizer,{skip_prompt:true,callback_function:()=>{},token_callback_function:()=>{count++;if(count===1||count%5===0)self.postMessage({type:'tokens',count})}})}
  const result=await engine(data.samples,opts);self.postMessage({type:'done',text:String(result.text||'').trim()});
 }catch(e){let message=String(e?.message||e);if(failedResource&&!message.includes(failedResource))message+=' — '+failedResource;self.postMessage({type:'error',message:stage+': '+message})}
};