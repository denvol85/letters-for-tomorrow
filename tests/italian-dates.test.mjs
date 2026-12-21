import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const dirs=['www','webapp'].filter(d=>existsSync(d+'/index.html')&&readFileSync(d+'/index.html','utf8').includes('function formatItalianDate('));
assert.ok(dirs.length,'Expected an updated Android or web app');
for(const dir of dirs){
 const html=readFileSync(dir+'/index.html','utf8');
 const start=html.indexOf('function formatItalianDate(value)'),end=html.indexOf('function refreshLetterDateDisplay()',start);
 const context=vm.createContext({Date});
 vm.runInContext(html.slice(start,end),context);
 const date=value=>vm.runInContext('formatItalianDate('+JSON.stringify(value)+')',context);
 const pdfDate=(value,english=false)=>vm.runInContext('formatPdfLetterDate('+JSON.stringify(value)+','+english+')',context);
 const dateTime=(value,withSeconds=false)=>vm.runInContext('formatItalianDateTime('+JSON.stringify(value)+','+withSeconds+')',context);
 test(dir+' Italian day/month/year irrespective of UI language or time zone',()=>{
  assert.equal(date('2026-12-20'),'20/12/2026');
  assert.equal(date('2026-01-03'),'03/01/2026');
  assert.equal(date('2024-02-29'),'29/02/2024');
  assert.equal(date(''),'');
  assert.equal(date('invalid'),'');
  assert.equal(dateTime('2026-12-20'),'20/12/2026');
  const stamp=new Date(2026,0,3,9,5).getTime();
  assert.equal(dateTime(stamp),'03/01/2026 · 09:05');
  assert.equal(dateTime(new Date(2026,0,3,20,49,52).getTime(),true),'03/01/2026 · 20.49.52');
  assert.equal(dateTime(new Date(2026,0,3,20,49,55).getTime(),true),'03/01/2026 · 20.49.55');
  assert.equal(dateTime(stamp,true),'03/01/2026 · 09.05.00');
  assert.equal(dateTime('2026-01-03',true),'03/01/2026');
  assert.equal(dateTime('invalid',true),'');
  assert.match(html,/Ultima sincronizzazione: '\)\+formatItalianDateTime\(Date.now\(\),true\)/);
  assert.match(html,/let stamp=formatItalianDateTime\(Date.now\(\),true\)/);
 });
 test(dir+' PDFs show the correct capitalized weekday next to the letter date',()=>{
  const days=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
  for(let i=0;i<7;i++)assert.equal(pdfDate('2026-12-'+(21+i)),(21+i)+'/12/2026 '+days[i]);
  assert.equal(pdfDate('2026-12-21',true),'21/12/2026 Monday');
  assert.equal(pdfDate('2024-02-29'),'29/02/2024 Giovedì');
  assert.equal(pdfDate('2026-01-03'),'03/01/2026 Sabato');
  assert.equal(pdfDate(''),'');assert.equal(pdfDate('invalid'),'');
  assert.equal(pdfDate('2026-02-30'),'30/02/2026');
  assert.equal((html.match(/formatPdfLetterDate\(l.date,en\)\+' · '\+\(j\+1\)/g)||[]).length,3);
 });
 test(dir+' displayed dates use formatters, stored journal keys and calendar filters stay ISO',()=>{
  assert.ok(html.includes('formatItalianDate(item.date)].filter(Boolean)'));
  assert.ok(html.includes("formatPdfLetterDate(l.date,en),80,155,1080)"));
  assert.ok(html.includes("formatItalianDate(entry.l.date)"));
  assert.ok(html.includes("b.setAttribute('aria-label',formatItalianDate(date)"));
  assert.ok(html.includes("date:$('date').value"));
  assert.ok(html.includes("item.date===date"));
  assert.ok(html.includes('date:localMemoryDate(Date.now())'));
  assert.ok(html.includes('id="date" type="date" lang="it-IT"'));
  for(const [file,expected] of [
   ['voice-memories.js',['formatItalianDateTime(value)','formatItalianDate(a.date)','formatItalianDate(x.date)']],
   ['diary-zip.js',['formatPdfLetterDate(l.date,en)','formatItalianDateTime(r.created)']],
   ['trash-guide.js',['formatItalianDateTime(at)']],
   ['qr-recovery.js',['formatItalianDateTime(entry.created)']]
  ]){const source=readFileSync(dir+'/'+file,'utf8');for(const code of expected)assert.ok(source.includes(code),file+' '+code)}
 });
}
