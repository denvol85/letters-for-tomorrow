/* Experimental local transcription: only public model/runtime files are downloaded. */
let engine=null, loading=null, failedResource='';
const rawFetch=self.fetch.bind(self);
self.fetch=async(input,init)=>{
 const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,self.location.href);
 const safe=url.origin+url.pathname;
 try{return await rawFetch(input,init)}
 catch(e){failedResource=safe;throw Error('Network: '+safe+' — '+String(e?.message||e))}
};
self.onmessage=async({data})=>{
 if(data.type!=='transcribe')return;
 let stage='runtime';failedResource='';
 try{
  if(!engine){
   self.postMessage({type:'loading'});
   if(!loading)loading=(async()=>{
    const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
    env.allowLocalModels=false;env.useBrowserCache=true;
    if(env.backends?.onnx?.wasm){
     env.backends.onnx.wasm.numThreads=1;
     env.backends.onnx.wasm.proxy=false;
     env.backends.onnx.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
    }
    stage='model';
    self.postMessage({type:'model'});
    const opts={device:'wasm',dtype:'q8',progress_callback:p=>{if(p.status==='progress'&&Number.isFinite(p.progress))self.postMessage({type:'progress',percent:Math.round(p.progress)})}};
    try{return await pipeline('automatic-speech-recognition','Xenova/whisper-tiny',opts)}
    catch(e){
     if(!/fetch|network|download|load resource/i.test(String(e?.message||e)))throw e;
     self.postMessage({type:'model'});
     failedResource='';
     return await pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',opts);
    }
   })();
   try{engine=await loading}catch(e){loading=null;throw e}
  }
  stage='inference';
  self.postMessage({type:'working'});
  const opts={task:'transcribe',chunk_length_s:25,stride_length_s:4};
  if(data.language!=='auto')opts.language=data.language;
  const result=await engine(data.samples,opts);
  self.postMessage({type:'done',text:String(result.text||'').trim()});
 }catch(e){let message=String(e?.message||e);if(failedResource&&!message.includes(failedResource))message+=' — '+failedResource;self.postMessage({type:'error',message:stage+': '+message})}
};