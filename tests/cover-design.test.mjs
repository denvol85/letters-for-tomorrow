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
assert.equal($('coverFont').value,'Georgia');assert.equal($('coverDedFont').value,'Georgia');
assert.equal(run('readCoverStyle().dedFont'),undefined,'Legacy matching fonts keep the original stored layout');
assert.equal(original.children[0].style.fontFamily,'Georgia');assert.equal(original.children[1].style.fontFamily,'Georgia');
$('coverFont').value='Playfair Display';$('coverDedFont').value='Caveat';
const splitStyle=run('readCoverStyle()');assert.equal(splitStyle.font,'Playfair Display');assert.equal(splitStyle.dedFont,'Caveat');
context.splitBook={...context.legacyBook,coverStyle:splitStyle};context.splitCover=makeElement('button');
run('setCoverStyle(splitBook)');run('paintCover(splitCover,splitBook)');
assert.equal($('coverFont').value,'Playfair Display');assert.equal($('coverDedFont').value,'Caveat');
assert.equal(context.splitCover.children[0].style.fontFamily,'Playfair Display');assert.equal(context.splitCover.children[1].style.fontFamily,'Caveat');
// With equal choices, drop the optional field; an older diary keeps both fonts.
$('coverDedFont').value='Playfair Display';assert.equal(run('readCoverStyle().dedFont'),undefined);
const fontOptions=id=>[...html.match(new RegExp('<select id="'+id+'">([\\s\\S]*?)</select>'))[1].matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual(fontOptions('coverFont'),fontOptions('coverDedFont'));assert.equal(fontOptions('coverDedFont').length,10);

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
// Exercise the real PDF cover text block with distinct family/style and line wrapping.
assert.match(html,/drawCoverPdfText\(g,b,style,design\);\s*let jpeg=/);
const painted=[];context.g={font:'',measureText(text){return {width:text.length*10}},fillText(text){painted.push([text,this.font])}};
context.b=context.splitBook;context.style=splitStyle;context.design={photoMode:'full'};
run("drawCoverPdfText(g,b,style,design)");
assert.match(painted[0][1],/^bold .*Playfair Display$/);assert.match(painted[1][1],/^italic .*Caveat$/);
assert.match(html,/\['diaryDedication',cs.dedColor,cs.dedSize,cs.dedFont\|\|cs.font/);
assert.match(html,/\[b.coverStyle\?\.font,b.coverStyle\?\.dedFont,/);

console.log('Cover styles: legacy preserved; framed geometry constrained; custom style saved, restored, rendered and connected to sync/PDF.');

// Layout, weight and independent alignment survive saving and restoration.
run('setCoverStyle(legacyBook)');
$('coverFreeText').checked=true;$('coverTitleX').value=32;$('coverTitleY').value=22;$('coverTitleBold').checked=false;$('coverTitleItalic').checked=true;$('coverTitleAlign').value='left';
$('coverDedX').value=72;$('coverDedY').value=80;$('coverDedBold').checked=true;$('coverDedItalic').checked=false;$('coverDedAlign').value='right';
context.freeStyle=run('readCoverStyle()');assert.equal(context.freeStyle.typography.free,true);assert.equal(context.freeStyle.typography.title.x,32);assert.equal(context.freeStyle.typography.dedication.y,80);
context.freeBook={...context.legacyBook,coverStyle:context.freeStyle};context.freeCover=makeElement('button');run('setCoverStyle(freeBook);paintCover(freeCover,freeBook)');
assert.equal(context.freeCover.children[0].style.left,'32%');assert.equal(context.freeCover.children[0].style.fontWeight,'normal');assert.equal(context.freeCover.children[1].style.textAlign,'right');assert.equal(context.freeCover.children[1].style.fontWeight,'bold');
assert.equal($('coverTitleItalic').checked,true);
for(const key of ['vintage','romantic','botanical','minimal']){context.key=key;run('chooseCoverTemplate(key)');assert.equal(run('readCoverStyle().design.spine'),'custom');assert.equal(run('coverDraft'),'data:image/jpeg;base64,abc')}

// Outline and shadow are independent, optional and survive reopening.
run('setCoverStyle(legacyBook)');
assert.equal(run('readCoverStyle().effects'),undefined);
$('coverTitleOutline').value=2;$('coverTitleOutlineColor').value='#412d26';
$('coverDedShadow').value=3;$('coverDedShadowColor').value='#172238';
context.effectStyle=run('readCoverStyle()');assert.equal(context.effectStyle.effects.title.outline,2);assert.equal(context.effectStyle.effects.title.shadow,0);
assert.equal(context.effectStyle.effects.dedication.shadow,3);assert.equal(context.effectStyle.effects.dedication.outline,0);
context.effectBook={...context.legacyBook,coverStyle:context.effectStyle};context.effectCover=makeElement('button');
run('setCoverStyle(effectBook);paintCover(effectCover,effectBook)');
assert.equal($('coverTitleOutlineColor').value,'#412d26');assert.equal($('coverDedShadowColor').value,'#172238');
assert.match(context.effectCover.children[0].style.webkitTextStroke,/#412d26/);assert.match(context.effectCover.children[1].style.textShadow,/#172238/);
assert.equal(context.effectCover.children[0].style.textShadow,undefined);assert.equal(context.effectCover.children[1].style.webkitTextStroke,undefined);
context.invalidEffects={title:{outline:100,outlineColor:'bad',shadow:-1},dedication:null};const normalized=run('normalizeCoverEffects(invalidEffects)');
assert.equal(normalized.title.outline,5);assert.equal(normalized.title.outlineColor,'#302722');assert.equal(normalized.title.shadow,0);
run('setCoverStyle(legacyBook)');assert.equal(run('readCoverStyle().effects'),undefined);

// A4 cover preview and exported page use the same canvas renderer, font,
// line breaks, alignment and physical coordinates without altering saved data.
for(const path of ['../www/index.html','../webapp/index.html']){
 const source=fs.readFileSync(new URL(path,import.meta.url),'utf8');
 assert.match(source,/#liveCover\.cover-a4-preview,#diaryArtwork\.cover-a4-preview\{aspect-ratio:1240\/1754/);
 const methods=source.slice(source.indexOf('// Cover design values are optional'),source.indexOf('async function cleanDeletedVoiceLinks(){'));
 const makeCanvas=()=>{const calls=[],stack=[];return {calls,style:{},setAttribute(){},getContext(){return {shadowColor:'transparent',shadowOffsetX:0,shadowOffsetY:0,shadowBlur:0,clearRect(){calls.length=0},measureText(t){return {width:t.length*parseFloat(this.font.match(/([\d.]+)px/)[1])*.52}},save(){stack.push({shadowColor:this.shadowColor,shadowOffsetX:this.shadowOffsetX,shadowOffsetY:this.shadowOffsetY,shadowBlur:this.shadowBlur,lineWidth:this.lineWidth,strokeStyle:this.strokeStyle})},restore(){Object.assign(this,stack.pop())},strokeText(...args){calls.push(['stroke',this.strokeStyle,this.lineWidth,...args])},fillText(...args){calls.push(['fill',this.font,this.textAlign,this.fillStyle,this.shadowColor,this.shadowOffsetX,this.shadowOffsetY,this.shadowBlur,...args])}}}}};
 const canvas=makeCanvas();
 const ctx=vm.createContext({document:{createElement(){return canvas}},en:false});
 vm.runInContext(methods,ctx);
 const el={id:'liveCover',style:{setProperty(){}},classList:{add(){}},append(){}};
 for(const enabled of [false,true])for(const free of [false,true])for(const size of [16,32,48])for(const name of ['Lettere ad Isabel','Un titolo più lungo che si dispone su più righe']){
  const b={name,dedication:'La nostra vita insieme',coverStyle:{titleSize:size,dedSize:22,font:'Playfair Display',dedFont:'Georgia',typography:{free,title:{x:50,y:42},dedication:{x:50,y:58}}}};
  if(enabled)b.coverStyle.effects={title:{outline:2,outlineColor:'#412d26',shadow:2,shadowColor:'#302722'},dedication:{outline:3,outlineColor:'#172238',shadow:0}};
  const before=JSON.stringify(b);const previewTitle={textContent:b.name,style:{}},previewDed={textContent:b.dedication,style:{}};
  const pdf=makeCanvas();Object.assign(ctx,{el,b,previewTitle,previewDed,pdf});
  vm.runInContext('paintA4CoverText(el,b,b.coverStyle,normalizeCoverDesign(),previewTitle,previewDed);drawCoverPdfText(pdf.getContext(),b)',ctx);
  assert.deepEqual(canvas.calls,pdf.calls);
  assert.equal(canvas.calls.some(c=>c[0]==='stroke'),enabled);if(enabled){assert.ok(canvas.calls.some(c=>c[0]==='stroke'&&c[1]==='#412d26'));assert.ok(canvas.calls.some(c=>c[0]==='stroke'&&c[1]==='#172238'));assert.ok(canvas.calls.some(c=>c[0]==='fill'&&c[4]==='#302722'));}
  assert.equal(canvas.width,1240);assert.equal(canvas.height,1754);
  assert.equal(JSON.stringify(b),before);
  assert.ok(parseFloat(previewTitle.style.top)<parseFloat(previewDed.style.top));
 }
}
