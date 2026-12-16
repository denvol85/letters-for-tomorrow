// Preview only: download public, pinned Whisper model and browser runtime during build.
import {mkdir,readFile,writeFile,copyFile,stat} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const cache=join(root,'.wrangler','voice-model-cache-base-v2');
const output=join(root,'.wrangler','public-site','vm-model-base-v2');
const smallOutput=join(root,'.wrangler','public-site','vm-model-small-v1');
const smallRevision='2d67713f236afa48a18992566e7647f6ca848e13';
const revision='fe2c6a2f96fa5e8e931a3fdd87914c3e2a7945ae';
const hf='https://huggingface.co/Xenova/whisper-base/resolve/'+revision+'/';
const cdn='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
const files=['config.json','generation_config.json','tokenizer.json','tokenizer_config.json','preprocessor_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx'];
const chunkSize=16*1024*1024;
async function get(path,url){
 const local=join(cache,path);await mkdir(dirname(local),{recursive:true});
 try{const x=await readFile(local);if(x.length>0)return x}catch{}
 let last;
 for(let i=0;i<3;i++){try{const res=await fetch(url,{signal:AbortSignal.timeout(120000)});if(!res.ok)throw Error('HTTP '+res.status);const x=Buffer.from(await res.arrayBuffer());if(!x.length)throw Error('Empty file');if(path.endsWith('.json'))JSON.parse(x.toString());if(path.endsWith('.onnx')&&x.length<1000000)throw Error('Model file unexpectedly small');await writeFile(local,x);return x}catch(e){last=e}}
 throw Error('Cannot fetch '+path+': '+last);
}
export async function prepareVoiceModel(){
 const manifest={};
 for(const file of files){
  const bytes=await get(file,hf+file),dest=join(output,'Xenova','whisper-base',file);await mkdir(dirname(dest),{recursive:true});
  if(bytes.length<=chunkSize)await writeFile(dest,bytes);
  else{const parts=[];for(let i=0;i<bytes.length;i+=chunkSize){const part=file+'.part'+parts.length;await writeFile(join(output,'Xenova','whisper-base',part),bytes.subarray(i,i+chunkSize));parts.push(part)}manifest[file]={size:bytes.length,parts}}
 }
 for(const file of ['transformers.web.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']){
  const bytes=await get('runtime/'+file,cdn+file);const dest=join(output,'runtime',file);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,bytes)
 }
 await writeFile(join(output,'manifest.json'),JSON.stringify(manifest));
 const smallManifest={};
 for(const file of files){
  const bytes=await get('small-'+smallRevision+'/'+file,'https://huggingface.co/Xenova/whisper-small/resolve/'+smallRevision+'/'+file);
  const dest=join(smallOutput,'Xenova','whisper-small',file);await mkdir(dirname(dest),{recursive:true});
  if(bytes.length<=chunkSize)await writeFile(dest,bytes);
  else{const parts=[];for(let i=0;i<bytes.length;i+=chunkSize){const part=file+'.part'+parts.length;await writeFile(join(smallOutput,'Xenova','whisper-small',part),bytes.subarray(i,i+chunkSize));parts.push(part)}smallManifest[file]={size:bytes.length,parts}}
 }
 await writeFile(join(smallOutput,'manifest.json'),JSON.stringify(smallManifest));
 console.log('Voice models prepared: Base and Small, chunked for preview.');
}