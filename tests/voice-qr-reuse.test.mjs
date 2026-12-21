import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const js=readFileSync('www/voice-auto-qr.js','utf8');
const src=js.slice(js.indexOf('const types='),js.indexOf('async function sendStaged'));
function identity(){
 return new Function('window','crypto',src+';return voiceShareKey')({LFTVoiceLock:{readBytes:b=>b.arrayBuffer()}},webcrypto);
}
const record=(bytes='test-audio',id='record-1',title='first title')=>({id,title,filename:'audio.opus',blob:new Blob([bytes],{type:'audio/ogg'})});
test('same audio identity on phone and tablet, independent of title',async()=>{
 const key=identity(),r=record();
 const first=await key(r,false,'',false);
 assert.match(first,/^[a-f0-9]{64}$/);
 assert.equal(first,await key(record('test-audio','record-1','new title'),false,'',false));
 assert.notEqual(first,await key(record('different-audio'),false,'',false));
 assert.notEqual(first,await key(record('test-audio','record-2'),false,'',false));
});
test('protected share uses a separate identity for password, protection and recovery setting',async()=>{
 const key=identity(),r=record(),p='a long good password';
 const pw=await key(r,true,p,false);
 assert.equal(pw,await key(record(),true,p,false));
 assert.notEqual(pw,await key(r,true,'a different password',false));
 assert.notEqual(pw,await key(r,true,p,true));
 assert.notEqual(pw,await key(r,false,'',false));
});
test('repeat export short-circuits upload; first export and variant create only when missing',async()=>{
 const code=js.slice(js.indexOf('async function reuseOrUpload('),js.indexOf('async function upload('));
 const uploads=[],lookups=[],reuses=[],stored=new Map();
 const call=new Function('window','voiceShareKey','lookupShare','upload',code+';return reuseOrUpload')(
  {AndroidDrive:{lookupVoiceQr(){},tagVoiceQr(){}}},
  async(r,protect,password,recover)=>JSON.stringify([r.id,protect,password,recover]),
  async(key)=>{lookups.push(key);return stored.get(key)||''},
  async(r,protect,password,recover,key)=>{uploads.push(key);const url='https://drive.google.com/file/d/file'+uploads.length+'/view';stored.set(key,url);return url}
 );
 const exp=(r,protect=false,password='',recover=false)=>call(r,protect,password,recover,()=>reuses.push(r.id));
 const first=await exp(record());assert.equal(await exp(record()),first);
 const second=await exp(record(),true,'a long good password');assert.notEqual(first,second);
 assert.equal(await exp(record(),true,'a long good password'),second);
 assert.equal(uploads.length,2);assert.equal(lookups.length,4);assert.deepEqual(reuses,['record-1','record-1']);
});
test('failed lookup does not silently upload another copy',async()=>{
 const code=js.slice(js.indexOf('async function reuseOrUpload('),js.indexOf('async function upload('));
 let uploaded=false;
 const call=new Function('window','voiceShareKey','lookupShare','upload',code+';return reuseOrUpload')({AndroidDrive:{lookupVoiceQr(){},tagVoiceQr(){}}},async()=> 'key',async()=>{throw Error('offline')},async()=>{uploaded=true});
 await assert.rejects(call(record(),false,''),/offline/);assert.equal(uploaded,false);
});
test('native verifies Drive owner, scope, sharing, content and old recovery key invalidation',()=>{
 const java=readFileSync('native/MainActivity.java','utf8');
 assert.match(java,/!f\.optBoolean\("ownedByMe"\)/);
 assert.match(java,/"reader"\.equals\(perm\.optString\("role"\)\)/);
 assert.match(java,/!expected\.equalsIgnoreCase\(actual\)/);
 assert.match(java,/if\(!existing\.isEmpty\(\)\)return existing/);
 assert.match(java,/!sha\.equalsIgnoreCase\(f\.optString\("sha256Checksum"\)\)/);
 assert.match(java,/if\(!protect&&validQrShareKey\(shareKey\)\)/);
 assert.match(java,/put\("lftQrShareKey",org\.json\.JSONObject\.NULL\)/);
 assert.equal(js,readFileSync('webapp/voice-auto-qr.js','utf8'));
});
