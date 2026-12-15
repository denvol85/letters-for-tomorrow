// Take screenshots of the shipping web UI. The test data and photos are fictional.
// No changes to the UI, styles, Android code, or any device data.
const {chromium}=require('playwright-core');
const fs=require('node:fs'), assert=require('node:assert/strict');
const out='qa/out/';
fs.mkdirSync(out,{recursive:true});
const images=[0,1,2,3].map(i=>'data:image/jpeg;base64,'+fs.readFileSync('qa/fixtures/diary-'+i+'.jpg','base64'));
const block=(text,y,size=5.1,color='#33473c',x=6,width=88)=>({text,x,y,width,size,color,page:0,font:'Georgia'});
function letter(title,date,text,photo,extra={}){
  return {title,date,body:'',ink:'',pages:[''],paper:1,photos:[images[photo]],
    photoLayout:[{page:0,x:22,y:49,width:56,rotation:-3,frame:1}],
    textBlocks:[block(text,3)], ...extra};
}
function diary(name,dedication,i,letters){
  return {name,dedication,color:'#a3b18a',cover:images[i],letters,
    coverStyle:{font:'Georgia',titleSize:23,dedSize:15,titleColor:'#ffffff',dedColor:'#ffffff',position:'center'}};
}
const books=[
  diary('Per te, Mia','Mentre cresci',1,[
    letter('I primi passi','2024-04-03','',1,{textBlocks:[block('Mia cara,',3,6.6,'#99574e'),block('oggi hai fatto tre passi. Al quarto ti sei seduta sul tappeto e hai applaudito. Ti abbiamo seguita tutti, perfino il nonno.',13),block('La tua mamma',87,5.3,'#99574e',51,47)],photoLayout:[{page:0,x:20,y:41,width:59,rotation:-4,frame:1}]}),
    letter('Una barca di carta','2025-07-14','Oggi mi hai chiesto se il mare finisce. Abbiamo affidato la domanda a una barchetta di carta e siamo rimaste a guardare.',0),
    letter('La torta della nonna','2026-03-08','Ogni volta che sento il profumo dei limoni, torno in quella cucina. Tu eri in piedi sulla sedia, col naso bianco di farina.',3),
    letter('Sotto gli ulivi','2026-05-01','Ti sei tolta i sandali per correre sotto gli ulivi. Hai raccolto cinque margherite, una per ogni dito della mia mano.',2)
  ]),
  diary('Noi due','Le nostre estati',0,[
    letter('La barchetta','2025-07-18','',0,{textBlocks:[block('Ti ricordi?',3,6.6,'#934b43'),block('Avevamo solo lo scontrino del gelato. Lo hai piegato in quattro e mi hai regalato una barca.',13),block('Luglio, al tramonto',88,4.8,'#934b43',29,68)],photoLayout:[{page:0,x:17,y:37,width:66,rotation:3,frame:1}]}),
    letter('Una domenica lenta','2026-06-07','Siamo partiti presto e ci siamo persi fra gli ulivi. La strada sbagliata ci ha portati alla vista più bella del viaggio.',2)
  ]),
  diary('Radici','I luoghi di casa',2,[
    letter('Il mio paese','2025-05-11','Alla terza curva comparivano i tetti bianchi. Il nonno abbassava il finestrino per farci sentire il profumo della campagna.',2),
    letter('Di ritorno','2025-09-06','Ho riconosciuto il portone da lontano. Fuori, sul gradino, c’era ancora il vaso di basilico.',2)
  ]),
  diary('A tavola','Ricordi di famiglia',3,[
    letter('La domenica','2024-10-13','La nonna misurava la farina a cucchiai e il latte a occhio. Io contavo i minuti che mancavano alla prima fetta.',3),
    letter('Piccoli segreti','2025-02-02','La buccia del limone, solo la parte gialla. La grattugiavi direttamente nello zucchero, per non perdere il profumo.',3),
    letter('Le briciole','2025-09-28','Avevamo tenuto da parte una fetta per il nonno. Poi lo abbiamo trovato in cucina, con una scia di briciole sul maglione.',3)
  ])
];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const page=await browser.newPage({viewport:{width:504,height:896},deviceScaleFactor:2.5,locale:'it-IT',isMobile:true,hasTouch:true,serviceWorkers:'block',acceptDownloads:true});
  page.setDefaultTimeout(7500);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('dialog',d=>{if(d.type()==='alert') console.log('Alert:',d.message());return d.type()==='prompt'?d.accept('fictional-test-only-827'):d.accept()});
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    const f=u.pathname==='/'?'index.html':u.pathname.slice(1);
    if(u.origin==='https://localhost' && ['index.html','icon.svg','manifest.webmanifest','sw.js'].includes(f))
      return route.fulfill({path:'www/'+f});
    return route.abort();
  });
  const ready=()=>page.waitForFunction(()=>document.querySelector('main') && !document.querySelector('main').inert && typeof storage!=='undefined' && !!storage);
  const tap=sel=>page.locator(sel).first().click();
  async function shot(name,anchor,top=9){
    if(anchor) await page.evaluate(([sel,pad])=>window.scrollTo(0,document.querySelector(sel).getBoundingClientRect().top+scrollY-pad),[anchor,top]);
    await page.evaluate(async()=>{await document.fonts.ready; await Promise.all([...document.images].filter(el=>el.src).map(el=>el.decode().catch(()=>{})))});
    await page.waitForTimeout(300);
    await page.screenshot({path:out+name+'.png'});
    console.log('Captured',name,await page.evaluate(()=>[document.body.dataset.screen,document.documentElement.scrollWidth,scrollY]));
  }
  await page.goto('https://localhost/');
  await ready();
  assert.equal(await page.evaluate(()=>db.books.length),0);
  assert(await page.evaluate(async data=>{db.books=data;normalizeSync(db);return await persist()},books));
  await page.reload();await ready();
  await page.waitForSelector('#covers button');
  assert.equal(await page.locator('#covers button').count(),4);
  console.log('PASS saved diaries after reload');
  await shot('library');
  await page.setViewportSize({width:540,height:960});
  await shot('shelf');
  await page.setViewportSize({width:504,height:896});
  await tap('#covers button');
  await shot('diary');
  await tap('#browseDiary');await page.waitForTimeout(700);
  await shot('reader','#letters section',83);
  await tap('#browseDiary');
  await tap('#letters section');
  await page.waitForSelector('#compactTools');
  await shot('editor','#compactTools');
  await page.fill('#title','Che applausi!');
  await tap('#editorSave');
  await page.waitForSelector('#diaryHeader');
  await page.reload();await ready();
  await page.waitForFunction(()=>db.books[0]?.letters?.[0]?.title==='Che applausi!');
  console.log('PASS manual letter save, reload');
  await page.locator('#covers button').nth(1).click();
  await tap('#letters section');
  await shot('sea','#compactTools');
  await page.setViewportSize({width:576,height:1024});
  await shot('tools','#compactTools');
  await tap('#penTool');
  await page.evaluate(()=>{
    const input=document.getElementById('color');
    input.value='#b55f54';input.dispatchEvent(new Event('input',{bubbles:true}));
    document.getElementById('ink').scrollIntoView({block:'center'});
  });
  await page.waitForTimeout(300);
  const box=await page.locator('#ink').boundingBox();
  for(let n=0;n<=80;n++){
    const a=2*Math.PI*n/80;
    const dx=Math.sin(a)**3;
    const dy=(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/16;
    await page.mouse.move(box.x+box.width*(.78+.054*dx-.009*dy),box.y+box.height*(.091-.037*dy-.006*dx));
    if(n===0)await page.mouse.down();
  }
  await page.mouse.up();
  await tap('#scrollTool');
  await shot('drawn','#compactTools');
  await page.setViewportSize({width:504,height:896});
  await page.fill('#title','La nostra barchetta');
  await page.waitForFunction(()=>document.getElementById('saveStatus').textContent==='Salvato');
  await page.reload();await ready();
  await page.waitForFunction(()=>db.books[1]?.letters?.[0]?.title==='La nostra barchetta');
  console.log('PASS autosave and reload');
  assert(await page.evaluate(()=>db.books[1].letters[0].pages[0].startsWith('data:image/png')));
  console.log('PASS pen stroke persisted after reload');
  await page.locator('#covers button').nth(1).click();
  await tap('#browseDiary');await page.waitForTimeout(700);
  await shot('seareader','#letters section',83);
  await tap('#browseDiary');
  const getFile=async id=>{const [dl]=await Promise.all([page.waitForEvent('download',{timeout:15000}),page.evaluate(id=>document.getElementById(id).click(),id)]);return dl.path()};
  const pdf=fs.readFileSync(await getFile('diaryPdf'));
  assert.equal(pdf.toString('ascii',0,5),'%PDF-');
  assert(pdf.includes(Buffer.from('%%EOF')));
  fs.writeFileSync(out+'diary.pdf',pdf);
  console.log('PASS PDF download',pdf.length);
  const backup=await getFile('backup'), raw=fs.readFileSync(backup,'utf8');
  assert(!raw.includes('Che applausi!'));assert(JSON.parse(raw).data.length>10000);
  const snapshot=await page.evaluate(()=>JSON.stringify(db));
  await page.evaluate(async()=>{db={books:[]};await persist();render()});
  await page.locator('#import').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from(raw)});
  await page.waitForFunction(()=>db.books.length===4 && document.body.dataset.screen==='library');
  await page.reload();await ready();
  assert(await page.evaluate(orig=>JSON.stringify(db)===orig,snapshot));
  console.log('PASS encrypted local backup, restore and exact comparison after reload');
  // Test only the local limit checks using simulated Billing events, no purchases.
  const limits=await page.evaluate(()=>{
    const saved=db;
    try {
      db={books:Array.from({length:5},()=>({letters:Array(10).fill({})}))};
      window.commerceEvent('ready','true');
      window.commerceEvent('entitlement','false');
      const full=[freeLimit('diary'),freeLimit('letter')];
      window.commerceEvent('entitlement','true');
      const premium=[freeLimit('diary'),freeLimit('letter')];
      window.commerceEvent('entitlement','false');
      db.books.pop();db.books[0].letters.pop();
      return {full,premium,below:[freeLimit('diary'),freeLimit('letter')]};
    }finally{db=saved}
  });
  assert.deepEqual(limits,{full:[true,true],premium:[false,false],below:[false,false]});
  console.log('PASS client limit thresholds with simulated commerce state only');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(err=>{console.error(err.message,err.stack?.slice(-500));process.exitCode=1});
