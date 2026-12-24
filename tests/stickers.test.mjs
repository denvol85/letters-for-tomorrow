import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
for(const path of ['www/index.html','webapp/index.html']){
 const html=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const start=html.indexOf('/* Original transparent sticker artwork.');
 const end=html.indexOf('const dialog=document.createElement',start);
 const source=html.slice(start,end);
 test(path+' stickers use existing photo/page storage and autosave without rewriting existing content',()=>{
  let saved=0,mode=0,scroll=0;const originals=['data:image/jpeg;base64,old'],layouts=[{page:0,width:40}];
  const ctx=vm.createContext({photos:originals,photoLayout:layouts,page:2,photoImportBusy:false,dragMode:false,photoSelected:-1,en:false,$:id=>id==='editor'?{hidden:false}:{click:()=>scroll++},autoSave:()=>saved++,updateScrollMode:()=>mode++});
  vm.runInContext(source+'globalThis.insert=insertSticker;globalThis.dates=dateParts;})();',ctx);
  const png='data:image/png;base64,Stickers';
  assert.equal(ctx.insert(png),true);assert.equal(originals[0],'data:image/jpeg;base64,old');assert.equal(originals[1],png);assert.equal(layouts[0].width,40);assert.equal(layouts[1].page,2);assert.equal(layouts[1].sticker,true);assert.equal(ctx.photoSelected,1);assert.equal(ctx.dragMode,true);assert.equal(saved,1);assert.equal(mode,1);assert.equal(scroll,1);
  ctx.photoImportBusy=true;assert.equal(ctx.insert(png),false);assert.equal(originals.length,2);
  assert.equal(ctx.dates('2024-12-24',false).month,'dicembre');assert.equal(ctx.dates('2024-12-24',true).month,'December');
  assert.match(html,/photoLayout:photoLayout\.map\(x=>\(\{\.\.\.x\}\)\),photos:\[\.\.\.photos\]/);
  assert.match(html,/im\.src=src/);assert.match(html,/await img\(l\.photos\[k\]\)/);
  assert.match(html,/p\.sticker\?5:15/);assert.match(html,/photos\.push\(photos\[index\]\)/);
 });
}
