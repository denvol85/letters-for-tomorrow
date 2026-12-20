import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const file of ['www/index.html','webapp/index.html']){
 const source=readFileSync(file,'utf8');
 const chunk=source.slice(source.indexOf('function insertLetterPagesAfter'),source.indexOf('function showContinuationPage'));
 const {insertLetterPagesAfter,reorderLetterPage}=new Function(chunk+';return {insertLetterPagesAfter,reorderLetterPage}')();
 test(file+' inserts after page 5 of 7 and shifts text and photos without changing their content',()=>{
  const pages=['p1','p2','p3','p4','p5','p6','p7'],blocks=pages.map((text,page)=>({text,page})),photos=pages.map((_,page)=>({page,x:page,y:10,rotation:12}));
  insertLetterPagesAfter(4,1,pages,blocks,photos);
  assert.deepEqual(pages,['p1','p2','p3','p4','p5','','p6','p7']);
  assert.deepEqual(blocks.map(x=>x.page),[0,1,2,3,4,6,7]);
  assert.deepEqual(photos.map(x=>x.page),[0,1,2,3,4,6,7]);
  assert.equal(photos[5].rotation,12);
 });
 test(file+' moves complete pages both directions, keeps ink and all layered objects together',()=>{
  const pages=['ink0','ink1','ink2','ink3'],blocks=pages.map((v,page)=>({page,text:v})),photos=[{x:1},{page:1,x:2},{page:2,x:3},{page:3,x:4}];
  assert.ok(reorderLetterPage(0,2,pages,blocks,photos));
  assert.deepEqual(pages,['ink1','ink2','ink0','ink3']);
  assert.deepEqual(blocks.map(x=>x.page),[2,0,1,3]);
  assert.deepEqual(photos.map(x=>x.page),[2,0,1,3]);
  assert.ok(reorderLetterPage(2,0,pages,blocks,photos));
  assert.deepEqual(pages,['ink0','ink1','ink2','ink3']);
  assert.deepEqual(blocks.map(x=>x.page),[0,1,2,3]);
  assert.deepEqual(photos.map(x=>x.page),[0,1,2,3]);
  assert.deepEqual(photos.map(x=>x.x),[1,2,3,4]);
  for(const [a,b] of [[-1,2],[0,4],[0,0],[1.5,2]])assert.equal(reorderLetterPage(a,b,pages,blocks,photos),false);
  assert.deepEqual(pages,['ink0','ink1','ink2','ink3']);
 });
 test(file+' pins navigation with tools and protects native ink from the full toolbar',()=>{
  assert.match(source,/<div id="pinnedEditorTools"><div id="compactTools"[\s\S]*?<div id="pageControls"[\s\S]*?<\/div><\/div><p id="photoImportStatus"/);
  assert.match(source,/#pinnedEditorTools,#editor:fullscreen #pinnedEditorTools\{position:sticky/);
  assert.match(source,/let toolbarBottom=\$\('pinnedEditorTools'\)/);
  assert.match(source,/\$\('addPage'\)\.onclick=async\(\)=>\{[^}]*insertLetterPagesAfter\(page,1,pages,blocks,photoLayout\)/);
  assert.match(source,/reorderLetterPage\(page,to,pages,blocks,photoLayout\)/);
 });
}
