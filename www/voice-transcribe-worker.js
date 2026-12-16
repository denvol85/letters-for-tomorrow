/* Experimental local transcription. Model/runtime downloads only; PCM is processed in this worker. */
let engine=null, loading=null;
self.onmessage=async({data})=>{
 if(data.type!=='transcribe')return;
 try{
  if(!engine){
   self.postMessage({type:'loading'});
   if(!loading)loading=(async()=>{
    const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
    env.allowLocalModels=false;env.useBrowserCache=true;
    env.backends.onnx.wasm.numThreads=1;
    return pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{
      device:'wasm',dtype:'q8',
      progress_callback:p=>{if(p.status==='progress'&&Number.isFinite(p.progress))self.postMessage({type:'progress',percent:Math.round(p.progress)})}
    });
   })();
   try{engine=await loading}catch(e){loading=null;throw e}
  }
  self.postMessage({type:'working'});
  const opts={task:'transcribe',chunk_length_s:25,stride_length_s:4};
  if(data.language!=='auto')opts.language=data.language;
  const result=await engine(data.samples,opts);
  self.postMessage({type:'done',text:String(result.text||'').trim()});
 }catch(e){self.postMessage({type:'error',message:String(e?.message||e)})}
};