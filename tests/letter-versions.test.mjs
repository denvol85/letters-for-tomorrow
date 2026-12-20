import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
const files=['www/index.html',...(existsSync('webapp/index.html')?['webapp/index.html']:[])];
for(const file of files){
 const source=readFileSync(file,'utf8');
 const core=source.slice(source.indexOf('function syncHash('),source.indexOf('let letterVersionsDialog='));
 const trash=readFileSync(file.replace('index.html','trash-guide.js'),'utf8');
 const env=vm.createContext({crypto:webcrypto,window:{},Date,console});
 vm.runInContext(core+'\n'+trash,env);
 const api=vm.runInContext('({currentLetters,activeLetterVersions,chooseLetterRevision,combineLetterRevisions,assignLetterRevision,deletePreviousRevision,mergeSnapshot,applyRevisionDeletions,trash:window.LFTTrash})',env);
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
 test(file+' dated edits converge to latest without creating extra versions, even for page deletion',()=>{
  const t=Date.parse('2026-12-20T21:00:00+01:00'),old=make('old',5,{updatedAt:t}),latest=make('latest',4,{updatedAt:t+5*60*1000});
  const middle=make('middle',6,{updatedAt:t+2*60*1000,pages:['different','2','3','4','5','6']});
  const wrap=letters=>({books:[{sid:'diary',name:'Isabel',letters}]});
  for(const order of [[old,latest,middle],[latest,middle,old],[middle,old,latest],[old,middle,latest]]){
   let result=wrap([order[0]]);for(const l of [...order.slice(1),old,middle])result=api.mergeSnapshot(result,wrap([l])).result;
   const letters=result.books[0].letters;assert.equal(letters.length,1);assert.equal(letters[0].rev,'latest');assert.equal(letters[0].pages.length,4);assert.ok(!letters[0].revisionHistory);assert.equal(letters[0].updatedAt,latest.updatedAt);
  }
  const longer=make('longer',6,{updatedAt:t+10*60*1000,pages:['new','2','3','4','5','6']});
  const merged=api.combineLetterRevisions([latest,longer,old]);assert.equal(merged.length,1);assert.equal(merged[0].rev,'longer');assert.ok(!merged[0].revisionHistory);
 });
 test(file+' equal or missing edit times preserve divergent content for review',()=>{
  const a=make('a',4,{updatedAt:100}),b=make('b',5,{updatedAt:100,pages:['changed','2','3','4','5']});
  assert.equal(api.combineLetterRevisions([a,b]).length,2);
  assert.equal(api.combineLetterRevisions([a,{...b,updatedAt:0}]).length,2);
  const other=make('c',4,{sid:'unrelated',updatedAt:200});assert.equal(api.combineLetterRevisions([a,other]).length,2);
 });
 test(file+' conflict control stays visible and archived copies merge across devices',()=>{
  const four=make('four',4),five=make('five',5,{pages:['different','2','3','4','5']});const picked=api.chooseLetterRevision([four,five],five,100,'picked');
  const copy={...picked};delete copy.revisionHistory;const merged=api.combineLetterRevisions([copy,picked]);
  assert.equal(merged[0].revisionHistory.length,1);
  assert.match(source,/#letters section button\.letter-versions\{display:inline-flex!important/);
  assert.match(source,/Controlla versioni/);
 });
 test(file+' deleting only a previous version preserves the current letter across both sync directions',()=>{
  const four=make('four',4),five=make('five',5,{pages:['different','2','3','4','5']});
  const picked=api.chooseLetterRevision([four,five],five,100,'picked');
  const stale={books:[{sid:'diary',name:'Isabel',letters:[four,picked]}]};
  const d=json(stale);d.books[0].letters=[json(picked)];const current=json(picked);delete current.revisionHistory;
  assert.equal(api.deletePreviousRevision(d,'diary',picked.sid,picked.rev,picked.rev),false);
  assert.equal(api.deletePreviousRevision(d,'diary',picked.sid,'four','old-current'),false);
  assert.equal(api.deletePreviousRevision(d,'diary',picked.sid,'four',picked.rev),true);
  assert.deepEqual(json(d.books[0].letters),[current]);
  assert.equal(d.revisionDeletions.length,1);
  for(const [a,b] of [[d,stale],[stale,d]]){
   const merged=api.mergeSnapshot(a,b).result;
   assert.equal(merged.books[0].letters.length,1);
   assert.deepEqual(json(merged.books[0].letters[0]),current);
   assert.equal(merged.revisionDeletions.length,1);
   const other={books:[{sid:'other-diary',name:'Other',letters:[four]}]};
   assert.equal(api.mergeSnapshot(merged,other).result.books.find(b=>b.sid==='other-diary').letters[0].rev,'four');
   const edited={...current,pages:[...current.pages,'new page']};api.assignLetterRevision(edited,current);
   const after=api.mergeSnapshot(merged,{books:[{sid:'diary',name:'Isabel',letters:[edited]}]}).result.books[0].letters;
   assert.equal(after[0].pages.length,6);assert.ok(!after[0].revisionHistory?.some(l=>l.rev==='four'));
  }
 });
 test(file+' stale trash cannot revive a deleted archived version',()=>{
  const four=make('four',4),five=make('five',5,{pages:['different','2','3','4','5']});
  const picked=api.chooseLetterRevision([four,five],five,100,'picked');
  const original={books:[{sid:'diary',name:'Isabel',letters:[picked]}]};
  const d=json(original);assert.ok(api.deletePreviousRevision(d,'diary',picked.sid,'four',picked.rev));
  for(const kind of ['book','letter']){
   const stale=json(original),b=stale.books[0],now=Date.now();
   if(kind==='book')api.trash.removeBook(stale,b,now);else api.trash.removeLetter(stale,b,b.letters[0],now);
   const merged=api.mergeSnapshot(d,stale).result;
   api.trash.restore(merged,kind,kind==='book'?b.sid:picked.sid,now+1);
   const l=merged.books[0].letters[0];assert.equal(l.rev,picked.rev);assert.equal(l.pages.length,5);assert.ok(!l.revisionHistory);
  }
  assert.match(source,/if\(versions.length===1&&l.rev!==current.rev\)/);
  assert.match(source,/Elimina questa versione/);
  assert.match(source,/#pinnedEditorTools,#editor:fullscreen #pinnedEditorTools\{position:sticky;top:0/);
  assert.match(source,/configureWithToolbar\(\.\.\.args,toolbarBottom\)/);
 });
}
