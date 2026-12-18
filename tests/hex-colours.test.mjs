import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../www/index.html',import.meta.url),'utf8');
const src=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].find(m=>m[1].includes('function normalizeHexColour('))[1];
const els=new Map(),eventLog=[],listeners={};
function element(tag='div',id=''){
 return {tagName:tag.toUpperCase(),id,style:{},dataset:{},children:[],value:'',classList:{toggle(){}},setAttribute(k,v){this[k]=v},addEventListener(k,f){this['on'+k]=f},append(node){this.children.push(node)},showModal(){this.open=true},close(){this.open=false;this.onclose?.()},dispatchEvent(e){eventLog.push([this.id,e.type,this.value]);this['on'+e.type]?.(e)}};
}
const $=id=>{if(!els.has(id))els.set(id,element('input',id));return els.get(id)};
const context=vm.createContext({document:{createElement:tag=>element(tag),addEventListener:(type,fn,capture)=>{assert.equal(capture,true);listeners[type]=fn}},$,en:false,Event:class{constructor(type,options){this.type=type;this.bubbles=options.bubbles}}});
vm.runInContext(src,context);const run=code=>vm.runInContext(code,context);
for(const [input,expected] of [['#A3B18A','#a3b18a'],['  a3b18a ','#a3b18a'],['#ABC','#aabbcc'],['abc','#aabbcc'],['000000','#000000'],['#abcd',null],['red',null],['#gggggg',null],['#12345678',null],['#12',null],['',null]])assert.equal(run('normalizeHexColour('+JSON.stringify(input)+')'),expected);
for(const [h,s,l,hex] of [[0,100,50,'#ff0000'],[120,100,50,'#00ff00'],[240,100,50,'#0000ff'],[0,0,100,'#ffffff'],[0,0,0,'#000000'],[300,100,50,'#ff00ff']])assert.equal(run('hslColourToHex('+[h,s,l].join(',')+')'),hex);
const ids=['diaryColor','coverSpineColor','coverTitleColor','coverDedColor','color','textColor','selectionColor','paperBaseColor','paperLineColor'];
assert.deepEqual(Array.from(run('Object.keys(colourTargets)')),ids);
for(const id of ids){
 const target=$(id);target.type='color';target.value='#a3b18a';
 let prevented=false;
 listeners.click({target,preventDefault(){prevented=true}});
 assert.equal(prevented,true);assert.equal($('colourDialog').open,true);assert.equal($('colourHex').value,'#A3B18A');
 $('colourHex').value='#13579B';$('colourHex').oninput();assert.equal($('colourPreview').style.backgroundColor,'#13579b');assert.equal(target.value,'#a3b18a');
 $('colourHex').value='bad!';$('colourHex').oninput();assert.equal($('colourApply').disabled,true);
 $('colourApply').onclick();assert.equal($('colourDialog').open,true);assert.equal(target.value,'#a3b18a');
 $('colourCancel').onclick();assert.equal(target.value,'#a3b18a');assert.equal($('colourDialog').open,false);
 listeners.click({target,preventDefault(){}});$('colourHex').value='13579B';$('colourHex').oninput();assert.equal($('colourApply').disabled,false);
 const n=eventLog.length;$('colourApply').onclick();assert.equal(target.value,'#13579b');assert.deepEqual(eventLog.slice(n),[[id,'input','#13579b'],[id,'change','#13579b']]);assert.equal($('colourDialog').open,false);
}
const target=$('paperLineColor');target.disabled=true;listeners.click({target,preventDefault(){}});assert.equal($('colourDialog').open,false);target.disabled=false;
context.en=true;listeners.click({target,preventDefault(){}});assert.equal($('colourTitle').textContent,'Line and decoration colour');$('colourPalette').children[0].onclick();assert.equal($('colourHex').value,'#FFFFFF');
$('colourHue').value=120;$('colourSaturation').value=100;$('colourLightness').value=50;$('colourHue').oninput();assert.equal($('colourHex').value,'#00FF00');$('colourApply').onclick();assert.equal(target.value,'#00ff00');
assert.match(html,/if\(\$\('colourDialog'\).open\)\{\$\('colourDialog'\).close\(\);return;\}if\(\$\('paperDialog'\).open\)/);
assert.match(html,/new MutationObserver\(configureNative\).observe\(\$\('colourDialog'\)/);
console.log('HEX colours: all 9 targets, parsing, exact application, cancel, invalid entry, disabled controls, palette, sliders and English labels passed.');
