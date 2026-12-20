import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,existsSync} from 'node:fs';
for(const path of ['www/index.html','webapp/index.html'].filter(existsSync)){
 const html=readFileSync(path,'utf8');
 test(path+' shelf proportional typography and overlap guard',()=>{
  assert.match(html,/el\.clientWidth\/270,el\.clientHeight\/360/);
  assert.match(html,/getBoundingClientRect\(\).*inside=/);
  assert.match(html,/a\.bottom\+2<=b\.top/);
  assert.match(html,/scheduleShelfFit\(\);\$\('homeEmpty'\)/);
  assert.doesNotMatch(html,/#covers \.shelf-book span:(?:first-child|nth-child\(2\))\{font-size:/);
  assert.match(html,/node\.dataset\.coverSize=String\(size\)/);
 });
}
const html=readFileSync('www/index.html','utf8');
const script=html.match(/<script id="app-update-script">([\s\S]*?)<\/script>/)[1];
function setup(hasNative=true){
 const elements={},calls=[];
 const document={documentElement:{lang:'it'},getElementById(id){return elements[id]??={hidden:true,disabled:false,addEventListener(_,fn){this.listener=fn}}}};
 let next=0;const timers=new Map();
 const window=hasNative?{AndroidUpdates:{installedVersion:()=> '1.5.20',check:id=>calls.push(id),openStore:()=>calls.push('store')}}:{};
 vm.runInNewContext(script,{window,document,setTimeout:fn=>{timers.set(++next,fn);return next},clearTimeout:id=>timers.delete(id)});
 return {window,document,elements,calls,timers};
}
test('checks availability, displays installed version and opens Play only on click',()=>{
 const {window,elements,calls,document}=setup();
 assert.equal(elements.appUpdatePanel.hidden,false);
 assert.equal(elements.appInstalledVersion.textContent,'Versione installata: 1.5.20');
 elements.checkAppUpdate.onclick();elements.checkAppUpdate.onclick();assert.deepEqual(calls,[1]);
 assert.equal(elements.checkAppUpdate.disabled,true);
 window.lftAppUpdateResult(1,'available');assert.equal(elements.checkAppUpdate.disabled,false);
 assert.match(elements.appUpdateStatus.textContent,/disponibile un aggiornamento/);
 assert.equal(elements.openUpdateStore.hidden,false);
 elements.openUpdateStore.onclick();assert.deepEqual(calls,[1,'store']);
 document.documentElement.lang='en';elements.settingsLanguage.listener();
 assert.match(elements.appUpdateStatus.textContent,/An update is available/);
 elements.checkAppUpdate.onclick();window.lftAppUpdateResult(1,'available');
 assert.equal(elements.checkAppUpdate.disabled,true);window.lftAppUpdateResult(2,'latest');
 assert.equal(elements.openUpdateStore.hidden,true);assert.match(elements.appUpdateStatus.textContent,/latest version/);
});
test('failed or timed-out check never reports latest and permits retry',()=>{
 const {window,elements,timers}=setup();elements.checkAppUpdate.onclick();[...timers.values()][0]();
 assert.match(elements.appUpdateStatus.textContent,/Non è stato possibile/);
 assert.equal(elements.openUpdateStore.hidden,false);
 elements.checkAppUpdate.onclick();window.lftAppUpdateResult(2,'unknown');assert.equal(elements.checkAppUpdate.disabled,false);
});
test('Android only, also available on Free',()=>{
 const context=setup(false);assert.equal(context.elements.appUpdatePanel,undefined);
 assert.match(html,/id="appUpdatePanel" hidden/);
 assert.doesNotMatch(script,/commercialPremium/);
 assert.match(readFileSync('native/MainActivity.java','utf8'),/AppUpdateManagerFactory\.create[\s\S]*?UPDATE_NOT_AVAILABLE/);
});
test('cover thumbnail reduces font size proportionally and stacks close anchors without changing stored positions',()=>{
 const source=html.slice(html.indexOf('function fitShelfCover('),html.indexOf('function refreshShelfCovers('));
 const fit=new Function(source+';return fitShelfCover')();
 const make=(width,ty,dy)=>{
  const height=width*4/3;
  const makeNode=(size,y,text)=>({textContent:text,dataset:{coverSize:String(size),coverX:'50%',coverY:y+'%',coverWidth:'84%'},classList:{contains:()=>true},style:{},getBoundingClientRect(){
   const f=parseFloat(this.style.fontSize),lines=Math.ceil(text.length*f*.52/(width*.84)),h=f*lines*1.13;
   let top=this.style.position==='absolute'?height*parseFloat(this.style.top)/100-h/2:(this===title?10:title.getBoundingClientRect().bottom+4);
   return {top,bottom:top+h,left:width*.08,right:width*.92};
  }});
  const title=makeNode(28,ty,'Lettere ad Isabel'),ded=makeNode(20,dy,'La nostra vita insieme');
  const el={isConnected:true,clientWidth:width,clientHeight:height,style:{},querySelector(sel){return sel==='.cover-title'?title:ded},getBoundingClientRect(){return {top:0,bottom:height,left:0,right:width}}};
  return {el,title,ded};
 };
 for(const width of [110,145,174,220])for(const positions of [[14,24],[14,14]]){
  const {el,title,ded}=make(width,...positions);fit(el);
  assert.ok(title.getBoundingClientRect().bottom+1<=ded.getBoundingClientRect().top||ded.getBoundingClientRect().bottom+1<=title.getBoundingClientRect().top);
  assert.ok(parseFloat(title.style.fontSize)<=28*width/270+.1);
  assert.equal(title.dataset.coverY,positions[0]+'%');assert.equal(ded.dataset.coverY,positions[1]+'%');
 }
});
