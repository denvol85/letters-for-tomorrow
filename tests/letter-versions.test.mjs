import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const files=['www/index.html',...(existsSync('webapp/index.html')?['webapp/index.html']:[])];
for(const file of files){
 const source=readFileSync(file,'utf8');
 const core=source.slice(source.indexOf('function syncHash('),source.indexOf('function mergePersonalizations('));
 const trash=readFileSync(file.replace('index.html','trash-guide.js'),'utf8');
 const env=vm.createContext({crypto:webcrypto,window:{},Date,console});
 vm.runInContext(core+'\n'+trash,env);
 const api=vm.runInContext('({currentLetters,activeLetterVersions,chooseLetterRevision,combineLetterRevisions,assignLetterRevision,trash:window.LFTTrash})',env);
 const json=x=>JSON.parse(JSON.stringify(x));
 const make=(rev,count,overrides={})=>({sid:'letter-isabel',rev,parents:[],title:"L'inizio, la casa di babbo Natale",date:'2026-12-20',paper:0,ink:'',body:'',pages:Array.from({length:count},(_,i)=>'data:image/png;base64,page'+i),photos:[],photoLayout:[],textBlocks:[],...overrides});
 test(file+' legacy conflict produces one entry and keeps five pages by default',()=>{
  const four=make('four',4),five=make('five',5,{pages:['changed','page2','page3','page4','page5']});
  const combined=api.combineLetterRevisions([four,five]);
  assert.equal(combined.length,2);
  assert.equal(api.currentLetters({letters:combined}).length,1);
  assert.equal(api.currentLetters({letters:combined})[0].rev,'five');
  assert.equal(api.currentLetters({letters:[five,four]})[0].rev,'five');
  assert.equal(api.currentLetters({letters:[four,five,{...four,sid:'unrelated',rev:'other'}]}).length,2);
  assert.match(source,/b\.letters=currentLetters\(b\);await loadDiaryFonts/);
  assert.match(source,/function diaryReaderPages\(b\)\{return currentLetters\(b\)/);
  assert.match(source,/currentLetters\(db.books\[book\]\).forEach/);
 });
 test(file+' choosing five pages archives four; older snapshots cannot resurrect a duplicate; restoration works',()=>{
  const four=make('four',4),five=make('five',5,{pages:['changed','page2','page3','page4','page5']});
  const chosen=api.chooseLetterRevision([four,five],five,100,'chosen');
  assert.equal(chosen.pages.length,5);assert.equal(chosen.revisionHistory.length,1);assert.equal(chosen.revisionHistory[0].rev,'four');
  const res=api.combineLetterRevisions([four,chosen,five]);assert.equal(res.length,1);
  assert.equal(res[0].revisionHistory[0].pages.length,4);
  const updated={...res[0],pages:[...res[0].pages,'new']};api.assignLetterRevision(updated,res[0]);
  assert.equal(updated.revisionHistory.length,1);assert.ok(updated.parents.includes('chosen'));
  const recovered=api.chooseLetterRevision([updated],updated.revisionHistory[0],200,'recover-four');
  assert.equal(recovered.pages.length,4);assert.equal(recovered.revisionHistory[0].pages.length,6);
  assert.equal(api.combineLetterRevisions([five,four,chosen,updated,recovered]).length,1);
 });
 test(file+' trash recovers both variants of previously deleted letter and preserves archived copy',()=>{
  const four=make('four',4),five=make('five',5,{pages:['different','2','3','4','5']});
  const b={sid:'diary',name:'Isabel',letters:[four,five]},d={books:[b]};
  api.trash.removeLetter(d,b,four,1000);assert.equal(d.books[0].letters.length,0);
  assert.equal(d.trashEvents[0].data.length,2);
  api.trash.restore(d,'letter',four.sid,2000);assert.equal(api.currentLetters(d.books[0])[0].pages.length,5);
  const picked=api.chooseLetterRevision(d.books[0].letters,five,3000,'chosen');d.books[0].letters=[picked];
  api.trash.removeLetter(d,d.books[0],picked,4000);api.trash.restore(d,'letter',picked.sid,5000);
  assert.equal(d.books[0].letters[0].revisionHistory[0].pages.length,4);
  assert.match(source,/!whole&&activeLetterVersions\(diary,l.sid\).length>1\)\{showLetterVersions/);
  assert.match(source,/if\(activeLetterVersions\(b,l.sid\).length>1\)\{\$\('editor'\).hidden=true;render\(\);screen\('diary'\);showLetterVersions/);
 });
 test(file+' exact extension and known ancestry consolidate without deleting a genuine conflict',()=>{
  const four=make('four',4),five=make('five',5);
  assert.equal(api.combineLetterRevisions([four,five]).length,1);
  const newer=make('newer',3,{parents:['four','five'],updatedAt:222});
  assert.equal(api.combineLetterRevisions([four,five,newer])[0].rev,'newer');
  assert.equal(api.currentLetters({letters:[make('old',5,{updatedAt:1}),make('new',4,{updatedAt:2})]})[0].rev,'new');
  const versions=[make('old',5,{updatedAt:1}),make('new',4,{updatedAt:2}),make('legacy',4)];
  assert.equal(api.currentLetters({letters:versions})[0].rev,api.currentLetters({letters:[...versions].reverse()})[0].rev);
 });
 test(file+' conflict control stays visible and archived copies merge across devices',()=>{
  const four=make('four',4),five=make('five',5,{pages:['different','2','3','4','5']});const picked=api.chooseLetterRevision([four,five],five,100,'picked');
  const copy={...picked};delete copy.revisionHistory;const merged=api.combineLetterRevisions([copy,picked]);
  assert.equal(merged[0].revisionHistory.length,1);
  assert.match(source,/#letters section button\.letter-versions\{display:inline-flex!important/);
  assert.match(source,/Controlla versioni/);
 });
}
