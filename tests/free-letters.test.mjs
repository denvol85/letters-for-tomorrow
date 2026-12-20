import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const dirs=['www','webapp'].filter(d=>existsSync(d+'/index.html')&&readFileSync(d+'/index.html','utf8').includes('const FREE_MAX_DIARIES=5;'));
assert.ok(dirs.length,'Expected an app with the new Free-plan policy');
for(const dir of dirs){
 const html=readFileSync(dir+'/index.html','utf8'),guide=readFileSync(dir+'/trash-guide.js','utf8');
 const start=html.indexOf('const FREE_MAX_DIARIES='),end=html.indexOf('let restoreBusy=',start);
 assert.ok(start>=0&&end>start);
 const limit=new Function('commercialPremium','db','en','alert','kind',html.slice(start,end)+';return freeLimit(kind)');
 const makeBook=length=>({letters:Array.from({length},(_,i)=>({sid:'letter-'+i}))});
 test(dir+' Free plan never limits letters, even with 5 diaries and 101 letters each',()=>{
  let alerts=[];
  const book=makeBook(101),full={books:Array.from({length:5},()=>makeBook(101))},one={books:[book]};
  assert.equal(limit(false,one,false,msg=>alerts.push(msg),'letter'),false);
  assert.equal(limit(false,full,false,msg=>alerts.push(msg),'letter'),false);
  assert.equal(alerts.length,0);
  assert.equal(limit(false,full,false,msg=>alerts.push(msg),'diary'),true);
  assert.match(alerts[0],/5 diari/);
  assert.equal(limit(false,one,false,msg=>alerts.push(msg),'diary'),false);
  assert.equal(limit(true,full,true,msg=>alerts.push(msg),'diary'),false);
 });
 test(dir+' entry, manual save and automatic save have no letter paywall',()=>{
  assert.doesNotMatch(html,/freeLimit\(['"]letter['"]\)|FREE_MAX_LETTERS|10 (?:letters|lettere) per/);
  assert.match(html,/\$\('newletter'\)\.onclick=\(\)=>\{open\(-1\)\}/);
  assert.match(html,/\$\('save'\)\.onclick=async\(\)=>/);
  assert.match(html,/async function flushSave\(\)/);
  assert.match(html,/freeLimit\('diary'\)/);
  assert.match(html,/lettere illimitate/);
  assert.match(html,/unlimited letters/);
  assert.match(guide,/lettere illimitate per diario/);
  assert.match(guide,/unlimited letters per diary/);
 });
}
