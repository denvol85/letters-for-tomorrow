import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

const filenames=existsSync('webapp/index.html')?['webapp/index.html',...(readFileSync('www/index.html','utf8').includes('function installTwoFingerPan')?['www/index.html']:[])]:['www/index.html'];
for(const file of filenames){
 const html=readFileSync(file,'utf8');
 const panSource=html.slice(html.indexOf('function installTwoFingerPan'),html.indexOf('function cancelLetterTouchForPan'));
 const install=new Function(panSource+';return installTwoFingerPan')();
 const setup=()=>{
  const listeners=new Map(),hostListeners=new Map(),targets={blank:{},text:{},photo:{},photo2:{},outside:{}},captured=[],scroll=[],cancel=[],zooms=[];
  const root={addEventListener:(name,fn)=>listeners.set(name,fn)};
  const host={contains:t=>t!==targets.outside,setPointerCapture:id=>captured.push(id),addEventListener:(name,fn)=>hostListeners.set(name,fn)};
  let enabled=true;
  const controller=install(host,root,{enabled:()=>enabled,photo:t=>t===targets.photo||t===targets.photo2?t:null,cancel:(...args)=>cancel.push(args),pan:(...args)=>scroll.push(args),zoom:(...args)=>zooms.push(args)});
  const fire=(name,id,x,y,target=targets.blank,pointerType='touch')=>{
   const e={pointerId:id,clientX:x,clientY:y,target,pointerType,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true}};
   listeners.get(name)?.(e);return e;
  };
  return {targets,captured,scroll,cancel,zooms,controller,fire,disable:()=>enabled=false};
 };
 test(file+' two fingers pan without forwarding gestures to editing tools',()=>{
  const t=setup();
  assert.equal(t.fire('pointerdown',1,10,20).stopped,undefined);
  assert.equal(t.fire('pointerdown',2,80,20).stopped,true);
  assert.deepEqual(t.cancel,[[1,t.targets.blank]]);
  assert.deepEqual(t.captured,[1,2]);assert.equal(t.controller.active(),true);
  assert.equal(t.fire('pointermove',1,10,0).stopped,true);
  assert.equal(t.fire('pointermove',2,80,0).stopped,true);
  assert.equal(t.scroll.reduce((n,a)=>n+a[1],0),20);
  assert.equal(t.fire('pointerup',1,10,0).stopped,true);
  assert.equal(t.fire('pointermove',2,80,-30).stopped,true);
  assert.equal(t.scroll.length,1);
  assert.equal(t.fire('pointerup',2,80,-30).stopped,true);
  assert.equal(t.controller.active(),false);
  assert.equal(t.fire('click',2,80,-30).stopped,true);
  assert.equal(t.fire('pointerdown',3,20,20).stopped,undefined);
  assert.equal(t.fire('pointerup',3,20,20).stopped,undefined);
  assert.equal(t.fire('click',3,20,20).stopped,undefined);
 });
 test(file+' editing pinch zooms, parallel movement pans, and the gesture cannot draw',()=>{
  const t=setup();t.fire('pointerdown',1,20,50);t.fire('pointerdown',2,80,50);
  t.fire('pointermove',1,10,50);assert.equal(t.zooms.length,0);assert.equal(t.scroll.length,0);
  assert.equal(t.fire('pointermove',2,90,50).stopped,true);
  assert.equal(t.zooms.length,1);assert.equal(t.zooms[0][0],80/60);assert.equal(t.scroll.length,0);
  t.fire('pointermove',1,20,50);t.fire('pointermove',2,80,50);
  assert.ok(Math.abs(t.zooms.reduce((v,a)=>v*a[0],1)-1)<1e-10);
  assert.deepEqual(t.cancel,[[1,t.targets.blank]]);
  t.fire('pointerup',1,20,50);t.fire('pointermove',2,95,50);t.fire('pointerup',2,95,50);
  assert.equal(t.zooms.length,3);assert.equal(t.controller.active(),false);
  assert.match(html,/pan:scrollLetterBy,zoom:zoomLetterAt/);
 });
 test(file+' anchored one-finger pinch and parallel pan are distinct',()=>{
  const t=setup();t.fire('pointerdown',1,20,50);t.fire('pointerdown',2,80,50);
  t.fire('pointermove',2,120,50);assert.equal(t.zooms.length,1);assert.equal(t.scroll.length,0);
  t.fire('pointerup',1,20,50);t.fire('pointerup',2,120,50);
  t.fire('pointerdown',3,20,50);t.fire('pointerdown',4,80,50);
  t.fire('pointermove',3,40,50);t.fire('pointermove',4,100,50);
  assert.equal(t.zooms.length,1);assert.deepEqual(t.scroll,[[-20,0]]);
 });
 test(file+' one finger, stylus and disabled mode remain normal',()=>{
  const t=setup();
  t.fire('pointerdown',1,0,0,t.targets.blank,'pen');t.fire('pointerdown',2,2,2,t.targets.blank,'pen');
  assert.equal(t.controller.active(),false);assert.equal(t.cancel.length,0);
  t.disable();t.fire('pointerdown',3,0,0);t.fire('pointerdown',4,2,2);
  assert.equal(t.controller.active(),false);assert.equal(t.scroll.length,0);
 });
 test(file+' same photo pinch is preserved; different objects pan',()=>{
  const t=setup();
  t.fire('pointerdown',1,0,0,t.targets.photo);
  assert.equal(t.fire('pointerdown',2,4,0,t.targets.photo).stopped,undefined);
  assert.equal(t.controller.active(),false);assert.equal(t.cancel.length,0);
  t.fire('pointerup',1,0,0);t.fire('pointerup',2,4,0);
  t.fire('pointerdown',3,0,0,t.targets.photo);
  t.fire('pointerdown',4,4,0,t.targets.blank);
  assert.equal(t.controller.active(),true);assert.deepEqual(t.cancel,[[3,t.targets.photo]]);
 });
 test(file+' three fingers do not draw, and the gesture ends cleanly',()=>{
  const t=setup();t.fire('pointerdown',1,0,10);t.fire('pointerdown',2,100,10);t.fire('pointerdown',3,50,10);
  t.fire('pointermove',3,50,0);assert.equal(t.scroll.length,0);
  t.fire('pointerup',3,50,0);t.fire('pointermove',2,100,0);t.fire('pointermove',1,0,0);assert.equal(t.scroll.length,1);
  t.fire('pointercancel',2,100,0);t.fire('pointercancel',1,0,10);assert.equal(t.controller.active(),false);
 });
 test(file+' ink thickness is invariant across viewport and zoom; pressure is opt-in',()=>{
  const widthSource=html.slice(html.indexOf('function normalizedPenWidth()'),html.indexOf('function inkSample('));
  const readWidth=new Function('$','c','zoom',widthSource+';return normalizedPenWidth()');
  for(const viewport of [330,720,1200])for(const zoom of [1,1.5,3]){
   assert.equal(readWidth(()=>({value:'2'}),{getBoundingClientRect:()=>({width:viewport*zoom})},zoom),2);
   assert.equal(readWidth(()=>({value:'5.5'}),{getBoundingClientRect:()=>({width:viewport*zoom})},zoom),5.5);
  }
  assert.ok(html.includes("localStorage.getItem('lft-pen-pressure')==='1'"));
  assert.ok(html.includes('configureWithPressure(...args,toolbarBottom,pressureEnabled)'));
  assert.ok(html.includes("ctx.lineWidth=eraser?+$('eraserSize').value:normalizedPenWidth()"));
  assert.ok(html.includes('ctx.lineWidth=w||normalizedPenWidth()'));
  const native=readFileSync('native/MainActivity.java','utf8');
  assert.ok(native.includes('inkPressureEnabled=false'));
  assert.ok(native.includes('inkWidth*(inkPressureEnabled?Math.max(.65f,Math.min(1.35f,.45f+pressure)):1f)'));
  assert.ok(native.includes('inkPressureEnabled=pressureEnabled'));
 });
 test(file+' text box can be narrowed without altering the emoji, size, or position',()=>{
  const source=html.slice(html.indexOf('function resizeTextBlock'),html.indexOf('// Separate handles keep'));
  const {resizeTextBlock,restoreTextGesture}=new Function(source+';return {resizeTextBlock,restoreTextGesture}')();
  const b={x:5,y:12,width:90,size:5.2,text:'❤️',preferredWidth:90},node={style:{},classList:{remove(){}}},g={x:900,bx:5,by:12,width:90,originalPreferredWidth:90,r:{width:1000,height:1400},moved:false};
  resizeTextBlock({clientX:60},g,b,node);
  assert.ok(b.width<8&&b.width>=6);assert.equal(b.text,'❤️');assert.equal(b.size,5.2);assert.equal(b.x,5);assert.equal(b.y,12);assert.equal(b.preferredWidth,b.width);
  restoreTextGesture(g,b,node);assert.equal(b.width,90);assert.equal(b.preferredWidth,90);
  const narrow={x:95,y:12,width:5,size:8,text:'😀'},g2={x:0,r:{width:1000},width:5,moved:false};
  resizeTextBlock({clientX:500},g2,narrow,node);assert.equal(narrow.width,5);
 });
 test(file+' pan restores only provisional touch ink and retains prior history',()=>{
  const source=html.slice(html.indexOf('function cancelLetterTouchForPan'),html.indexOf('let zoom=1,pinchStart=null'));
  const harness=new Function(source+`
   let drawing=true,drawingPointer=1,inkLast=[1],inkMid=[1],touchStrokeUndo={canvas:'original',history:['prior'],future:['redo']},history=['prior','original'],future=[],inkGesture=null,restored=null,saved=0;
   let inkSelection=null,tapMask=null;
   const restoreInkHistory=v=>restored=v,autoSave=()=>saved++;
   cancelLetterTouchForPan(1,{closest:()=>null});
   return {drawing,drawingPointer,touchStrokeUndo,history,future,restored,saved}
  `)();
  assert.deepEqual(harness,{drawing:false,drawingPointer:null,touchStrokeUndo:null,history:['prior'],future:['redo'],restored:'original',saved:1});
  assert.match(html,/normalizedPenWidth\(\),true,nativeGeneration/);
  assert.match(html,/text-resize-handle/);
 });
}
