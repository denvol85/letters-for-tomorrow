import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const files=existsSync('webapp/index.html')?['webapp/index.html']:['www/index.html'];
for(const filename of files){
 const html=readFileSync(filename,'utf8');
 const start=html.indexOf('let photoImportBusy=false;');
 const end=html.indexOf("$('save').onclick=",start);
 assert.ok(start>=0&&end>start,'import code found');
 const code=html.slice(start,end);
 const create=new Function('decode','en',`
  let photos=['previous'],photoLayout=[{page:0,x:2,y:3,width:25}],page=1,pageLoad=9,dragMode=false,photoSelected=-1;
  let saves=0,renders=0,modeChanges=0;
  const alerts=[],attrs=new Map(),controls={
   editor:{hidden:false},photoImportStatus:{hidden:true,textContent:''},
   addPhotoTool:{disabled:false,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)},
   photo:{files:[],value:'selected'},scrollTool:{click:()=>modeChanges++}
  };
  const $=id=>controls[id],alert=msg=>alerts.push(msg);
  const updateScrollMode=()=>renders++,autoSave=()=>saves++;
  ${code}
  readLetterPhoto=decode;
  return {importLetterPhotos,multiPhotoPositions,waitForPhotoImport,controls,attrs,alerts,
    changePage:()=>{page=0;pageLoad++},leave:()=>{controls.editor.hidden=true},
    state:()=>({photos,photoLayout,page,dragMode,photoSelected,saves,renders,modeChanges,photoImportBusy})};
 `);
 const img=(src,w=1000,h=800)=>({src,width:w,height:h});
 test(filename+' decodes and downscales each image with read/decode error handling',async()=>{
  let drawn=null;
  class FileReaderStub{
   readAsDataURL(file){if(file.error){this.onerror();return}this.result=file;this.onload()}
  }
  class ImageStub{
   set src(file){if(file.broken){this.onerror();return}this.width=file.width;this.height=file.height;this.onload()}
  }
  const doc={createElement:()=>({width:0,height:0,getContext:()=>({drawImage:(_im,_x,_y,w,h)=>{drawn=[w,h]}}),toDataURL:()=> 'data:image/jpeg;base64,abc'})};
  const source=code.slice(code.indexOf('function readLetterPhoto'),code.indexOf('function multiPhotoPositions'));
  const read=new Function('FileReader','Image','document',source+';return readLetterPhoto')(FileReaderStub,ImageStub,doc);
  assert.deepEqual(await read({width:4000,height:2000}),{src:'data:image/jpeg;base64,abc',width:1400,height:700});
  assert.deepEqual(drawn,[1400,700]);
  await assert.rejects(read({error:true}),/could not be read/);
  await assert.rejects(read({broken:true}),/could not be decoded/);
 });
 test(filename+' uses multi-file selection only for letter images',()=>{
  assert.match(html,/<input id="photo"[^>]*type="file"[^>]*multiple/);
  assert.doesNotMatch(html,/<input id="(?:diaryPhoto|paperPhoto)"[^>]*\bmultiple\b/);
  assert.match(html,/const files=Array\.from\(\$\('photo'\)\.files/);
  assert.match(html,/\$\('photo'\)\.value='';/);
 });
 test(filename+' adds three individually editable images without overwriting existing ones',async()=>{
  let active=0,peak=0,order=[];
  const env=create(async f=>{active++;peak=Math.max(peak,active);order.push(f);await Promise.resolve();active--;return img(f)},false);
  await env.importLetterPhotos(['first','second','third']);
  const s=env.state();
  assert.equal(peak,1);assert.deepEqual(order,['first','second','third']);
  assert.deepEqual(s.photos,['previous','first','second','third']);
  assert.deepEqual(s.photoLayout[0],{page:0,x:2,y:3,width:25});
  assert.equal(new Set(s.photoLayout.slice(1).map(p=>p.x+':'+p.y)).size,3);
  assert.ok(s.photoLayout.slice(1).every(p=>p.page===1&&p.width>=15&&p.x+p.width<=100&&p.y>=0&&p.y<100));
  assert.equal(s.photoSelected,1);assert.equal(s.dragMode,true);assert.equal(s.saves,1);assert.equal(s.renders,1);assert.equal(s.modeChanges,1);
  assert.equal(env.controls.addPhotoTool.disabled,false);assert.equal(env.controls.photoImportStatus.hidden,true);assert.equal(env.attrs.size,0);
 });
 test(filename+' preserves normal single-photo behaviour',async()=>{
  const env=create(async f=>img(f),true);
  await env.importLetterPhotos(['single']);
  assert.deepEqual(env.state().photoLayout[1],{width:40,align:50,x:10,y:10,page:1});
  assert.equal(env.state().saves,1);
 });
 test(filename+' imports valid photos if another file cannot be decoded',async()=>{
  const env=create(async f=>{if(f==='broken')throw Error('decode');return img(f)},true);
  await env.importLetterPhotos(['one','broken','two']);
  assert.deepEqual(env.state().photos,['previous','one','two']);
  assert.equal(env.state().saves,1);assert.match(env.alerts[0],/1 photo.*2 photo/);
 });
 test(filename+' handles cancellation and a completely failed import',async()=>{
  const env=create(async()=>{throw Error('decode')},false);
  await env.importLetterPhotos([]);assert.equal(env.alerts.length,0);
  await env.importLetterPhotos(['broken']);
  assert.deepEqual(env.state().photos,['previous']);assert.equal(env.state().saves,0);
  assert.equal(env.controls.addPhotoTool.disabled,false);assert.match(env.alerts[0],/1 foto non importate/);
 });
 test(filename+' blocks duplicate imports and never writes to the wrong page',async()=>{
  let release;
  const env=create(()=>new Promise(r=>release=r),true);
  const first=env.importLetterPhotos(['one']);
  assert.equal(env.state().photoImportBusy,true);assert.equal(env.controls.addPhotoTool.disabled,true);
  assert.equal(env.waitForPhotoImport(),true);
  await env.importLetterPhotos(['two']);
  env.changePage();release(img('one'));await first;
  assert.deepEqual(env.state().photos,['previous']);assert.equal(env.state().saves,0);
  assert.equal(env.waitForPhotoImport(),false);
 });
 test(filename+' packs portrait and landscape images independently',()=>{
  const env=create(async()=>img('dummy'),true);
  const p=env.multiPhotoPositions([img('a',1400,800),img('b',800,1400),img('c',400,1400),img('d',1000,1000)],2);
  assert.equal(p.length,4);assert.ok(p[2].width<p[0].width);
  assert.equal(new Set(p.map(v=>v.x+':'+v.y)).size,4);
  assert.ok(p.every(v=>v.page===2&&v.x>=0&&v.x+v.width<=100&&v.y>=0&&v.y<100));
 });
}
