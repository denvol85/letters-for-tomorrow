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
for(const path of ['www/index.html','webapp/index.html']){
 const html=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
 test(path+' expanded artwork, multi-file import, and synced collection tombstones',()=>{
  const start=html.indexOf('/* Original transparent sticker artwork.');const end=html.indexOf('const dialog=document.createElement',start);
  const ctx=vm.createContext({en:false,document:{createElement:()=>({getContext:()=>new Proxy({}, {get:()=>()=>{},set:()=>true}),toDataURL:()=> 'data:image/png;base64,test'})}});
  vm.runInContext(html.slice(start,end)+'globalThis.catalog=catalog;globalThis.artwork=artwork;})();',ctx);
  assert.equal(ctx.catalog.length,38);assert.equal(new Set(ctx.catalog.map(item=>item[0])).size,38);
  for(const [id] of ctx.catalog)assert.equal(ctx.artwork(id,'2026-12-24',false),'data:image/png;base64,test');
  const a=html.indexOf('function mergePersonalizations('),b=html.indexOf('function personalizationEntries(',a);
  vm.runInContext(html.slice(a,b)+'globalThis.merge=mergePersonalizations;',ctx);
  const sticker={id:'custom-1',name:'test',src:'data:image/png;base64,test',updatedAt:10};
  const removed={id:sticker.id,updatedAt:20,deleted:true};
  assert.equal(ctx.merge({stickers:[sticker]},{}).stickers[0].src,sticker.src);
  assert.equal(ctx.merge({stickers:[removed]},{stickers:[sticker]}).stickers[0].deleted,true);
  assert.match(html,/accept="image\/png,image\/webp,\.png,\.webp" multiple/);
  assert.match(html,/savePersonalization\('stickers',\{id:'custom-'/);
  assert.match(html,/String\.fromCharCode\(\.\.\.bytes\.slice\(8,12\)\)==='WEBP'/);
  assert.match(html,/cv\.toDataURL\('image\/png'\)/);
 });
}
