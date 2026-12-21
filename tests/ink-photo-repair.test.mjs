import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for(const path of ['www/index.html','webapp/index.html']){
 const html=readFileSync(path,'utf8');
 test(path+' selects only a photo present on the current page; selection does not modify content',()=>{
  const src=html.slice(html.indexOf('function selectEditorPhoto('),html.indexOf('function renderPhotoControls('));
  const setup=new Function(src+`
   let dragMode=true,photoSelected=-1,page=1,photos=['a','b','c'],photoLayout=[{page:0},{page:1,x:10},{page:1,x:30}],renders=0;
   const directObjects=()=>true,showPhotos=()=>renders++;
   return {selectEditorPhoto,state:()=>({photoSelected,photoLayout,photos,renders}),disable:()=>dragMode=false}
  `)();
  assert.equal(setup.selectEditorPhoto(0),false);
  assert.equal(setup.selectEditorPhoto(1),true);
  assert.equal(setup.selectEditorPhoto(2),true);
  setup.disable();assert.equal(setup.selectEditorPhoto(1),false);
  assert.deepEqual(setup.state(),{photoSelected:2,photoLayout:[{page:0},{page:1,x:10},{page:1,x:30}],photos:['a','b','c'],renders:2});
  assert.match(html,/picker\.onchange=.*selectEditorPhoto/);
  assert.match(html,/window\.LFTConfigureNativeInk\?\.\(\);drawBlocks/);
 });
 test(path+' native ink commits original color and drains before page navigation or saving',()=>{
  assert.match(html,/strokeColor\|\|\$\('color'\)\.value/);
  assert.match(html,/await window\.LFTFlushNativeInk\(\)/);
  assert.match(html,/inkReadActions=new Set\(\['prevPage','nextPage'/);
  assert.match(html,/AndroidInk\?\.isWriting\?\.\(\)/);
 });
}
test('native keeps preview through actual WebView visual state and releases photo taps immediately',()=>{
 const java=readFileSync('native/MainActivity.java','utf8');
 assert.match(java,/if\(!enabled\)inkEnabled=false;if\(inkActive\)return/);
 assert.match(java,/web\.postVisualStateCallback\(sequence/);
 assert.match(java,/else drawInkPreview\(canvas,liveInk,liveDots/);
 assert.match(java,/flushInkBatch\(\);getBridge\(\)\.getWebView\(\)\.evaluateJavascript\("window.nativeInkFlushed/);
 assert.match(java,/inkUncommitted=true;inkPointer=/);
});
