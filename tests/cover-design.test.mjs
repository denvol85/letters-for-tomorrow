import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../www/index.html',import.meta.url),'utf8');
const start=html.indexOf('// Cover design values are optional'),end=html.indexOf('async function cleanDeletedVoiceLinks(){',start);
assert.ok(start>=0&&end>start);
const elements=new Map();
function makeElement(tag='div',id=''){
 return {tagName:tag.toUpperCase(),id,children:[],dataset:{},hidden:false,value:'',style:{setProperty(k,v){this[k]=v}},classList:{add(){},toggle(){}},setAttribute(){},append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes}};
}
const $=id=>{if(!elements.has(id))elements.set(id,makeElement('div',id));return elements.get(id)};
const context=vm.createContext({document:{createElement:makeElement},$,en:false,coverDraft:'data:image/jpeg;base64,abc'});
vm.runInContext(html.slice(start,end),context);
const run=(code)=>vm.runInContext(code,context);
const legacy=run('normalizeCoverDesign()');
assert.equal(legacy.photoMode,'full');assert.equal(legacy.spine,'original');assert.equal(legacy.material,'original');assert.equal(run('customCoverDesign(normalizeCoverDesign())'),false);
for(const photoMode of ['frame','polaroid'])for(const angle of [-35,0,35])for(const x of [0,50,100])for(const y of [0,50,100]){
 context.input={photoMode,photoAngle:angle,photoX:x,photoY:y,photoSize:1000,spine:'custom',spineColor:'#123456',material:'leather'};
 const d=run('normalizeCoverDesign(input)'),c=Math.abs(Math.cos(d.photoAngle*Math.PI/180)),s=Math.abs(Math.sin(d.photoAngle*Math.PI/180)),ratio=photoMode==='polaroid'?.91:4/3;
 const hw=d.photoSize*(c+s/ratio)/2,hh=d.photoSize*.75*(s+c/ratio)/2;
 assert.ok(d.photoX-hw>=9-1e-8&&d.photoX+hw<=97+1e-8&&d.photoY-hh>=3-1e-8&&d.photoY+hh<=97+1e-8);
 assert.ok(d.photoSize>=26&&d.photoSize<=82);
}
const invalid=run("normalizeCoverDesign({photoMode:'bad',material:'bad',spine:'custom',spineColor:'red',photoAngle:400})");
assert.equal(invalid.photoMode,'full');assert.equal(invalid.material,'original');assert.equal(invalid.spineColor,'#212721');assert.equal(invalid.photoAngle,35);
context.legacyBook={name:'Lettere a Isabel',color:'#a3b18a',dedication:'Per te',cover:'data:image/jpeg;base64,abc',coverStyle:{titleColor:'#ffffff',dedColor:'#ffffff',titleSize:28,dedSize:18,font:'Georgia',position:'center'}};
run('setCoverStyle(legacyBook)');
assert.equal(run('readCoverStyle().design'),undefined);
const original=makeElement('button');context.original=original;run('paintCover(original,legacyBook)');
assert.match(original.style.backgroundImage,/data:image/);assert.equal(original.children.length,2);
assert.equal(original.children[0].textContent,'Lettere a Isabel');
context.customBook={...context.legacyBook,coverStyle:{...context.legacyBook.coverStyle,position:'flex-start',design:{photoMode:'polaroid',spine:'black',material:'cloth',photoX:53,photoY:64,photoSize:53,photoAngle:-12}}};
run('setCoverStyle(customBook)');
const saved=run('readCoverStyle()');assert.equal(saved.design.photoMode,'polaroid');assert.equal(saved.design.spine,'black');assert.equal(saved.design.material,'cloth');assert.equal(saved.design.photoAngle,-12);
assert.equal(saved.titleColor,'#ffffff');assert.equal(saved.dedSize,18);assert.equal(saved.position,'flex-start');
const cover=makeElement('button');context.cover=cover;run('paintCover(cover,customBook)');
assert.equal(cover.style.backgroundImage,'none');assert.equal(cover.style['--cover-spine-color'],'#20241f');assert.equal(cover.dataset.material,'cloth');
assert.ok(cover.children.some(x=>x.className==='cover-photo-frame is-polaroid'&&x.children[0].src===context.legacyBook.cover));
assert.ok(cover.children.some(x=>x.className==='cover-spine'));
assert.equal($('liveCover').children.find(x=>x.className?.includes('cover-photo-frame')).children.length,3);
$('coverPhotoMode').value='frame';run('changeCoverPhotoMode()');assert.equal(run('readCoverStyle().position'),'flex-start');assert.equal(run('readCoverStyle().design.photoAngle'),0);
$('coverPhotoMode').value='full';run('changeCoverPhotoMode()');assert.equal(run('readCoverStyle().design.photoMode'),'full');assert.equal($('coverPhotoAdjustments').hidden,true);
assert.match(html,/\['name','color','cover','dedication','coverStyle','coverUpdated'\]/);
assert.match(html,/drawCoverPdfPhoto\(g,photo,cv.width,cv.height,design\)/);
console.log('Cover styles: legacy preserved; framed geometry constrained; custom style saved, restored, rendered and connected to sync/PDF.');
