import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../www/index.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../www/letter-fonts.css',import.meta.url),'utf8');
const start=html.indexOf('// Paper presets retain'),end=html.indexOf('let eraser=false;',start);
assert.ok(start>=0&&end>start);
const calls=[];
const gradient={addColorStop(...v){calls.push(['stop',...v])}};
const g=new Proxy({}, {get(target,key){if(key in target)return target[key];if(key==='createRadialGradient')return ()=>gradient;return (...args)=>calls.push([key,...args])},set(target,key,value){target[key]=value;calls.push([key,value]);return true}});
const elements=new Map();
function makeElement(tag='div',id=''){
 return {tagName:tag.toUpperCase(),id,children:[],dataset:{},hidden:false,value:'',style:{},classList:{contains(name){return this.owner?.className===name}},setAttribute(k,v){this[k]=v},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},querySelectorAll(){return this.children},addEventListener(k,f){this['on'+k]=f},getContext(){return g},toDataURL(){return 'data:image/png;base64,abc'},showModal(){this.open=true},close(){this.open=false}};
}
const $=id=>{if(!elements.has(id))elements.set(id,makeElement('div',id));return elements.get(id)};
let saved=0;
const context=vm.createContext({document:{createElement:makeElement},$,en:false,c:makeElement('canvas','ink'),autoSave:()=>saved++});
vm.runInContext(html.slice(start,end),context);
const run=code=>vm.runInContext(code,context);
assert.equal(run('PAPER_STYLES.length'),12);
assert.equal(run('PAPER_STYLES[11].pattern'),'floral-lined');
assert.equal(run('normalPaperId(99)'),0);
assert.equal(run('normalPaperDesign(0,{base:"#ffffff",line:"#E6E9DF"})'),null);
assert.equal(run('normalPaperDesign(3,{base:"bad",line:"bad"})'),null);
assert.equal(run('normalPaperDesign(9,{base:"#fefefe",line:"#aabbcc"}).line'),'#aabbcc');
assert.equal(run('paperTextColor("#141414")'),'#ffffff');
context.g=g;
for(let id=0;id<12;id++){
 calls.length=0;context.id=id;run('drawPaperArtwork(g,0,0,600,840,id,{base:"#fafafa",line:"#aabbcc"})');
 assert.ok(calls.some(c=>c[0]==='fillStyle'&&c[1]==='#fafafa'));
 assert.ok(calls.some(c=>c[0]==='fillRect'));
 if([0,3,9,10,11].includes(id))assert.ok(calls.some(c=>c[0]==='strokeStyle'&&c[1]==='#aabbcc'));
 if(id===11){assert.ok(calls.some(c=>c[0]==='ellipse'),'floral corner decoration');assert.ok(calls.some(c=>c[0]==='moveTo'&&c[1]===72&&c[2]>0),'writing lines inset from decorations');assert.ok(calls.some(c=>c[0]==='lineTo'&&c[1]===528),'writing lines span the centre');}
}
run('applyPaperSurface(c,3)');assert.match(context.c.style.background,/repeating-linear-gradient/);
run('applyPaperSurface(c,6,{base:"#fafafa",line:"#aabbcc"})');assert.equal(context.c.style.backgroundColor,'#fafafa');assert.match(context.c.style.backgroundImage,/data:image/);
run('openPaperDialog()');assert.equal($('paperGallery').children.length,12);assert.equal($('paperDialog').open,true);
$('paperGallery').children[9].onclick();$('paperBaseColor').value='#ededed';$('paperLineColor').value='#aabbcc';$('paperBaseColor').oninput();$('paperCancel').onclick();assert.equal(run('paper'),0);assert.equal(saved,0);
run('openPaperDialog()');$('paperGallery').children[9].onclick();$('paperBaseColor').value='#ededed';$('paperLineColor').value='#aabbcc';$('paperBaseColor').oninput();$('paperApply').onclick();assert.equal(run('paper'),9);assert.equal(run('paperDesign.base'),'#ededed');assert.equal(run('paperDesign.line'),'#aabbcc');assert.equal(saved,1);
run('openPaperDialog()');$('paperGallery').children[11].onclick();$('paperBaseColor').value='#fffafa';$('paperLineColor').value='#9eaa92';$('paperBaseColor').oninput();$('paperApply').onclick();assert.equal(run('paper'),11);assert.equal(run('paperDesign.base'),'#fffafa');assert.equal(saved,2);
assert.equal((html.match(/paperDesign\?\{paperDesign:\{\.\.\.paperDesign\}\}/g)||[]).length,2);
assert.match(html,/applyPaperSurface\(sheet,l.paper,l.paperDesign\)/);assert.match(html,/drawPaperArtwork\(g,x,y,w,h,paperId,pd,pd\?\.photo\?await img\(pd\.photo\):null\)/);
assert.match(html,/await loadDiaryFonts\(b\)/);assert.match(html,/!document.querySelector\('dialog\[open\]'\)/);
const fonts=[...css.matchAll(/@font-face\{font-family:'([^']+)'.*?base64,([A-Za-z0-9+/=]+)\)/g)];
assert.equal(fonts.length,6);
for(const [,name,data] of fonts){const font=Buffer.from(data,'base64');assert.equal(font.subarray(0,4).toString(),'wOFF');assert.ok(font.length>10000);assert.ok(html.includes('value="'+name+'"'))}
assert.equal((css.match(/SIL Open Font License, Version 1\.1/gi)||[]).length>=6,true);
console.log('12 paper styles, custom colours, cancel/apply, legacy, reader/PDF, and 6 licensed offline fonts passed.');

// Spacing and a validated photo alter both writing and printed paper.
context.photo='data:image/jpeg;base64,YQ==';
assert.equal(run('normalPaperDesign(11,{spacing:12,photo,photoOpacity:40}).spacing'),12);
assert.equal(run('paperWritingStep(11,{spacing:12})'),12);
assert.equal(run('paperWritingStep(9,{spacing:6})'),12);
assert.equal(run('normalPaperDesign(0,{photo:"https://example.com/image.jpg"})'),null);
assert.equal(run('normalPaperDesign(0,{photo,photoOpacity:110}).photoOpacity'),100);
calls.length=0;run('drawPaperArtwork(g,0,0,600,840,11,{photo,photoOpacity:40,spacing:12},{width:400,height:600})');
assert.ok(calls.some(c=>c[0]==='globalAlpha'&&c[1]===0.4));assert.ok(calls.some(c=>c[0]==='drawImage'));
run('applyPaperSurface(c,11,{photo,photoOpacity:40,spacing:12})');assert.match(context.c.style.backgroundImage,/data:image\/jpeg/);
