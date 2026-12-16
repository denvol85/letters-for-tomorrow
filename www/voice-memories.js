/* Voice Memories — isolated prototype. No cloud requests or changes to journal storage. */
(() => {
'use strict';
const t=(it,eng)=>document.documentElement.lang==='en'?eng:it;
const isPremium=()=>typeof commercialPremium!=='undefined'&&commercialPremium;
let transcriptModels=new Map(), transcriptLanguages=new Map(), transcriptionMessages=new Map(), usedTranscripts=[], transcriptWorker=null, cancelTranscription=null, testPremium=false, records=[], folders=[], currentFolder='all', database, busy=false, recorder, stream, timer, started=0, stopTask, urls=[];
const max=5, limitSeconds=120;
const premium=()=>isPremium()||testPremium;
const node=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;return n};
const btn=(txt,fn)=>{const b=node('button',txt);b.type='button';b.onclick=fn;return b};
const style=node('style');
style.textContent="#vmHome{background:#fffcf6;border:1px solid #d5d9ce;padding:18px;border-radius:14px;margin:18px 0;color:#414b40;box-shadow:none}#vmHome h2,#vmDialog h2{font:24px Georgia;margin:0 0 7px;color:#414b40;display:flex;align-items:center;gap:10px}#vmHome h2::before,#vmDialog h2::before{content:\"\";display:inline-block;width:25px;height:25px;flex-shrink:0;background:#68795e;mask:url(\"data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27black%27 stroke-width=%271.6%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4%27/%3E%3C/svg%3E\") center/contain no-repeat}#vmHome p{color:#68765c;font:italic 16px Georgia;line-height:1.5}body:not([data-screen=\"library\"]) #vmHome{display:none!important}#vmDialog{max-width:min(92vw,650px);width:100%;max-height:88dvh;overflow:auto;background:#f4efe7;border:1px solid #c9c8b9;border-radius:14px;color:#414b40;padding:18px}#vmDialog::backdrop{background:#414b4077}#vmDialog button,#vmHome button{background:#fffaf4;color:#414b40;border:1px solid #c9c8b9;border-radius:10px;box-shadow:none}#vmDialog article{padding:12px;background:#fffcf6;border:1px solid #d5d9ce;border-radius:12px;margin:12px 0;overflow-wrap:anywhere}#vmDialog audio{width:100%;margin:8px 0}#vmDialog small{display:block;color:#68765c}#vmDialog .vmActions{display:flex;flex-wrap:wrap;gap:4px}#vmDialog .vmNotice{padding:12px;background:#e8ebdf;border-radius:10px;font-size:14px}#vmDialog label{display:block;margin:10px 0}#vmDialog input[type=checkbox]{margin-right:8px;accent-color:#68765c}@media print{#vmHome,#vmDialog{display:none!important}}";
style.textContent+='#vmDialog .vmHeader{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#f4efe7;padding:8px 0;margin-bottom:8px}#vmDialog .vmHeader h2{margin:0;flex:1;font-size:23px}#vmDialog .vmHeader button{margin:0;flex-shrink:0;min-width:44px;min-height:44px}#vmDialog .vmActions button{flex:1;min-height:44px}';
style.textContent+='#vmDialog .vmFolders{margin:16px 0;padding:12px;background:#fffcf6;border:1px solid #d5d9ce;border-radius:12px}#vmDialog .vmFolders h3{margin:0 0 8px;font:20px Georgia}#vmDialog .vmFolderRow{display:flex;align-items:center;gap:4px;margin:4px 0}#vmDialog .vmFolderRow>button:first-child{flex:1;text-align:left;overflow-wrap:anywhere;min-width:0}#vmDialog .vmFolderRow button[aria-pressed=true]{background:#e8ebdf;border-color:#78846d}#vmDialog .vmFolderRow button{min-height:44px;margin:0}#vmDialog .vmFolderTools{display:flex;gap:4px;flex-wrap:wrap}#vmDialog select{width:100%;margin:4px 0 8px;max-width:100%;color:#414b40;background:#fffaf4;border:1px solid #c9c8b9}#vmDialog .vmMoveLabel{font-size:14px;color:#68765c}#vmDialog .vmListTitle{font:20px Georgia;margin:14px 0 8px}';
style.textContent+='#vmDialog .vmTranscript{padding:10px;border:1px solid #d5d9ce;border-radius:10px;background:#f4efe7;margin:12px 0}#vmDialog .vmTranscript textarea{width:100%;min-height:84px;resize:vertical;font:15px system-ui;margin:6px 0}#vmDialog .vmTranscript select{font-size:15px}#vmDialog .vmTranscript button{margin:4px 2px}#vmDialog .vmTranscriptStatus{font-size:14px;color:#68765c;white-space:pre-wrap}';
document.head.append(style);
const home=node('section',null);home.id='vmHome';
const h=node('h2'), sub=node('p'), open=btn('',()=>show());home.append(h,sub,open);
document.getElementById('covers').after(home);
const dialog=node('dialog');dialog.id='vmDialog';
const title=node('h2'), close=btn('×',()=>dialog.close()), notice=node('p',null,'vmNotice'), status=node('p'), count=node('p'), actions=node('div',null,'vmActions'), rec=btn('',record), imp=btn('',()=>{if(canAdd())file.click()}), file=node('input'), list=node('div'), testLabel=node('label'), test=node('input');
const folderPanel=node('div',null,'vmFolders'),folderTitle=node('h3'),folderRows=node('div'),newFolder=btn('',createFolder),folderTools=node('div',null,'vmFolderTools'),destinationLabel=node('label'),destination=node('select'),listTitle=node('h3',null,'vmListTitle');
folderTools.append(newFolder);folderPanel.append(folderTitle,folderTools,folderRows);destination.id='vmDestination';destinationLabel.htmlFor=destination.id;destination.onchange=()=>{currentFolder=destination.value;draw()};
file.type='file';file.accept='audio/*,.opus,.ogg,.m4a,.mp3,.wav,.aac,.webm';file.hidden=true;file.onchange=async()=>{const f=file.files[0];file.value='';if(!f||!canAdd())return;try{await add(f,f.name.replace(/\.[^.]+$/,''))}catch(e){fail(e)}};
test.type='checkbox';test.onchange=()=>{testPremium=test.checked;draw()};testLabel.append(test,document.createTextNode(''));
const header=node('div',null,'vmHeader');header.append(title,close);actions.append(rec,imp);dialog.append(header,notice,testLabel,count,folderPanel,destinationLabel,destination,actions,file,status,listTitle,list);document.body.append(dialog);
const dbReady=new Promise((resolve,reject)=>{const req=indexedDB.open('lft-voice-test',3);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains('audio'))d.createObjectStore('audio',{keyPath:'id'});if(!d.objectStoreNames.contains('folders'))d.createObjectStore('folders',{keyPath:'id'});if(!d.objectStoreNames.contains('prefs'))d.createObjectStore('prefs',{keyPath:'id'})};req.onsuccess=()=>{database=req.result;resolve()};req.onerror=()=>reject(req.error)});
function reqResult(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function load(){await dbReady;const tx=database.transaction(['audio','folders','prefs']);let usage;[records,folders,usage]=await Promise.all([reqResult(tx.objectStore('audio').getAll()),reqResult(tx.objectStore('folders').getAll()),reqResult(tx.objectStore('prefs').get('transcription'))]);usedTranscripts=usage?.ids||[];records.sort((a,b)=>b.created-a.created);folders.sort((a,b)=>a.name.localeCompare(b.name));if(currentFolder!=='all'&&currentFolder!==''&&!folders.some(f=>f.id===currentFolder))currentFolder=''}
function folderOf(r){return folders.some(f=>f.id===r.folderId)?r.folderId:''}
function uid(){return crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)}
async function folderWrite(action,value){await dbReady;const tx=database.transaction('folders','readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});tx.objectStore('folders')[action](value);await done}
async function mutate(fn){if(busy)return;busy=true;draw();try{await fn();await load()}catch(e){fail(e)}finally{busy=false;draw()}}
function uniqueName(name,except){return !folders.some(f=>f.id!==except&&f.name.toLocaleLowerCase()===name.toLocaleLowerCase())}
async function createFolder(){if(busy)return;const name=prompt(t('Nome della nuova cartella','New folder name'))?.trim();if(!name)return;if(!uniqueName(name)){status.textContent=t('Esiste già una cartella con questo nome.','A folder with this name already exists.');return}await mutate(async()=>{const id=uid();await folderWrite('put',{id,name});currentFolder=id;status.textContent=t('Cartella creata.','Folder created.')})}
async function renameFolder(f){if(busy)return;const name=prompt(t('Rinomina cartella','Rename folder'),f.name)?.trim();if(!name||name===f.name)return;if(!uniqueName(name,f.id)){status.textContent=t('Esiste già una cartella con questo nome.','A folder with this name already exists.');return}await mutate(()=>folderWrite('put',{...f,name}))}
async function deleteFolder(f){if(busy||!confirm(t('Eliminare la cartella? Gli audio saranno conservati in Senza cartella.','Delete this folder? Audio will be kept in Unfiled.')))return;await mutate(async()=>{const tx=database.transaction(['audio','folders'],'readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});const a=tx.objectStore('audio');for(const r of records.filter(r=>r.folderId===f.id))a.put({...r,folderId:''});tx.objectStore('folders').delete(f.id);await done;if(currentFolder===f.id)currentFolder='';status.textContent=t('Cartella eliminata. Audio conservati.','Folder deleted. Audio kept.')})}
function folderOptions(select,selected,all=false){select.replaceChildren();const options=[...(all?[['all',t('Tutti i ricordi','All memories')]]:[]),['',t('Senza cartella','Unfiled')],...folders.map(f=>[f.id,f.name])];for(const [value,name] of options){const option=node('option',name);option.value=value;select.append(option)}select.value=selected}
function drawFolders(){folderTitle.textContent=t('Le mie cartelle','My folders');newFolder.textContent=t('+ Nuova cartella','+ New folder');newFolder.disabled=busy;folderRows.replaceChildren();const entries=[{id:'all',name:t('Tutti i ricordi','All memories')},{id:'',name:t('Senza cartella','Unfiled')},...folders];for(const f of entries){const row=node('div',null,'vmFolderRow'),n=f.id==='all'?records.length:records.filter(r=>folderOf(r)===f.id).length;const button=btn((f.id==='all'?'≡ ':'▱ ')+f.name+' ('+n+')',()=>{currentFolder=f.id;draw()});button.setAttribute('aria-pressed',String(currentFolder===f.id));button.disabled=busy;row.append(button);if(f.id&&f.id!=='all'){const edit=btn('✎',()=>renameFolder(f)),del=btn('×',()=>deleteFolder(f));edit.setAttribute('aria-label',t('Rinomina cartella','Rename folder')+' '+f.name);del.setAttribute('aria-label',t('Elimina cartella','Delete folder')+' '+f.name);edit.disabled=del.disabled=busy;row.append(edit,del)}folderRows.append(row)}destinationLabel.textContent=t('Salva i nuovi audio in','Save new audio to');folderOptions(destination,currentFolder==='all'?'':currentFolder);destination.disabled=busy;listTitle.textContent=entries.find(f=>f.id===currentFolder)?.name||t('Tutti i ricordi','All memories')}
async function write(action,value){await dbReady;const tx=database.transaction('audio','readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});tx.objectStore('audio')[action](value);await done}
function fail(e){status.textContent=t('Operazione non riuscita: ','Operation failed: ')+(e?.message||String(e))}
function canAdd(){if(busy)return false;if(!premium()&&records.length>=max){status.textContent=t('Hai raggiunto i 5 ricordi gratuiti. Prova Premium per aggiungerne altri.','You reached 5 free memories. Try Premium to add more.');return false}return true}
function secondsLabel(n){return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')}
function clearURLs(){for(const url of urls)URL.revokeObjectURL(url);urls=[]}
function getDuration(blob){return new Promise((resolve,reject)=>{const audio=document.createElement('audio'),url=URL.createObjectURL(blob);let finished=false;const finish=(v)=>{if(finished)return;finished=true;clearTimeout(timeout);audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);Number.isFinite(v)&&v>0?resolve(v):reject(Error(t('Durata audio non verificabile. Prova un file MP3 o M4A.','Cannot verify audio duration. Try MP3 or M4A.')))};const timeout=setTimeout(()=>finish(NaN),10000);audio.preload='metadata';audio.onloadedmetadata=()=>{if(Number.isFinite(audio.duration))finish(audio.duration);else audio.currentTime=1e10};audio.ontimeupdate=()=>{if(Number.isFinite(audio.duration))finish(audio.duration)};audio.onerror=()=>finish(NaN);audio.src=url})}
async function add(blob,name,knownDuration){if(!canAdd())return;busy=true;draw();try{const duration=knownDuration??await getDuration(blob);if(!premium()&&duration>limitSeconds+.2){status.textContent=t('Limite gratuito: 2 minuti per audio.','Free limit: 2 minutes per audio.');return}const id=crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);const entry={id,folderId:currentFolder==='all'?'':currentFolder,created:Date.now(),title:name||t('Ricordo vocale','Voice memory'),duration,blob,filename:blob.name||('voice-'+id+(blob.type.includes('mp4')?'.m4a':blob.type.includes('ogg')?'.ogg':'.webm'))};await write('put',entry);await load();status.textContent=t('Ricordo salvato sul dispositivo.','Memory saved on this device.')}finally{busy=false;draw()}}
async function record(){if(recorder&&recorder.state==='recording'){recorder.stop();return}if(!canAdd())return;if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){status.textContent=t('Microfono non disponibile qui. Prova con HTTPS o importa un audio.','Microphone unavailable here. Try HTTPS or import audio.');return}busy=true;draw();try{stream=await navigator.mediaDevices.getUserMedia({audio:true});if(!dialog.open){stream.getTracks().forEach(x=>x.stop());return}const parts=[];recorder=new MediaRecorder(stream);started=Date.now();recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};recorder.onstop=async()=>{const duration=(Date.now()-started)/1000;clearInterval(timer);clearTimeout(stopTask);stream?.getTracks().forEach(x=>x.stop());const mime=recorder.mimeType||parts[0]?.type||'audio/webm';recorder=null;busy=false;try{if(parts.length)await add(new Blob(parts,{type:mime}),t('Ricordo vocale','Voice memory')+' '+new Date().toLocaleDateString(),Math.min(duration,premium()?Infinity:limitSeconds));}catch(e){fail(e)}draw()};recorder.onerror=e=>{clearInterval(timer);clearTimeout(stopTask);stream?.getTracks().forEach(x=>x.stop());recorder=null;busy=false;fail(e.error||Error('Recording error'));draw()};recorder.start();if(!premium())stopTask=setTimeout(()=>{if(recorder?.state==='recording')recorder.stop()},limitSeconds*1000);timer=setInterval(()=>{rec.textContent=t('Ferma','Stop')+' '+secondsLabel((Date.now()-started)/1000)},250)}catch(e){stream?.getTracks().forEach(x=>x.stop());busy=false;fail(e)}finally{if(!recorder)busy=false;draw()}}
async function saveAutomaticTranscript(r,text,model){
 const tx=database.transaction(['audio','prefs'],'readwrite');
 const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});
 tx.objectStore('audio').put({...r,transcript:text,autoTranscribed:true,transcriptModel:model,previousTranscript:r.transcript||r.previousTranscript||'',previousTranscriptModel:r.transcript?r.transcriptModel||'base':r.previousTranscriptModel});
 const ids=premium()?usedTranscripts:[...new Set([...usedTranscripts,r.id])];
 tx.objectStore('prefs').put({id:'transcription',ids});await done;
}
async function pcmFor(blob){
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error(t('Decodifica audio non disponibile','Audio decoding unavailable'));
 const ctx=new AC();
 try{
  const b=await ctx.decodeAudioData(await blob.arrayBuffer());
  if(!b.length)throw Error(t('Audio vuoto','Empty audio'));
  if(b.duration>600)throw Error(t('In questa prova trascriviamo audio fino a 10 minuti.','This preview transcribes recordings up to 10 minutes.'));
  const offline=new OfflineAudioContext(1,Math.ceil(b.duration*16000),16000);
  const src=offline.createBufferSource();src.buffer=b;src.connect(offline.destination);src.start();
  const samples=new Float32Array((await offline.startRendering()).getChannelData(0));let peak=0;for(const value of samples)peak=Math.max(peak,Math.abs(value));if(!Number.isFinite(peak)||peak<0.0001)throw Error(t('Audio silenzioso o non decodificato correttamente.','Silent or incorrectly decoded audio.'));return samples;
 }finally{await ctx.close().catch(()=>{})}
}
function runTranscription(samples,language,progress,model){
 return new Promise((resolve,reject)=>{
  const w=transcriptWorker||(transcriptWorker=new Worker(new URL('voice-transcribe-worker.js?v=7',document.baseURI),{type:'module'}));
  let finished=false;let timeout;
  function end(error,result,terminate=false){if(finished)return;finished=true;clearTimeout(timeout);cancelTranscription=null;w.onmessage=null;w.onerror=null;if(terminate){w.terminate();transcriptWorker=null}if(error)reject(error);else resolve(result)}
  cancelTranscription=()=>end(Error(t('Trascrizione annullata','Transcription cancelled')),null,true);
  timeout=setTimeout(()=>end(Error(t('Tempo esaurito. Riprova con un audio breve.','Timed out. Try a short recording.')),null,true),600000);
  w.onmessage=({data})=>{if(data.type==='loading')progress(t('Preparazione modello…','Preparing model…'));else if(data.type==='model')progress(t('Caricamento modello linguistico…','Loading language model…'));else if(data.type==='progress')progress(t('Download componente: ','Downloading component: ')+data.percent+'%');else if(data.type==='working')progress(t('Trascrizione in corso sul dispositivo…','Transcribing on device…'));else if(data.type==='done')end(null,data.text);else if(data.type==='error')end(Error(data.message),null,true)};
  w.onerror=e=>end(Error(e.message||t('Motore non disponibile','Engine unavailable')),null,true);
  try{w.postMessage({type:'transcribe',samples,language,model},[samples.buffer])}catch(e){end(e,null,true)}
 })
}
async function transcribe(r,language,progress,button,model){
 if(busy)return;
 if(!premium()&&!usedTranscripts.includes(r.id)&&usedTranscripts.length>=2){progress.textContent=t('Hai usato le 2 trascrizioni gratuite.','You used the 2 free transcriptions.');return}
 if(r.transcript&&!confirm(t('Generare una nuova trascrizione? Il testo precedente verrà conservato per il confronto.','Generate a new transcript? The previous text will be kept for comparison.')))return;
 if(!confirm(model==='small'?t('Alta precisione: il primo utilizzo può scaricare circa 250 MB e richiedere più memoria. Usa Wi-Fi e audio di prova. Continuare?','High accuracy: first use may download about 250 MB and need more memory. Use Wi-Fi and test audio. Continue?'):t('Modalità rapida: il primo utilizzo scarica il modello Base. La voce viene elaborata sul dispositivo. Continuare?','Fast mode: first use downloads the Base model. Speech is processed on device. Continue?')))return;
 busy=true;transcriptionMessages.delete(r.id);let done=false;let pendingCancel=false;let stage=t('Decodifica audio','Audio decoding');
 // Keep this card visible and prevent other mutations while processing.
 for(const el of dialog.querySelectorAll('button,select,input,textarea'))el.disabled=true;
 button.disabled=false;button.textContent=t('Annulla','Cancel');const old=button.onclick;
 button.onclick=()=>{pendingCancel=true;cancelTranscription?.()};
 try{
  progress.textContent=t('Preparazione audio…','Preparing audio…');
  const samples=await pcmFor(r.blob);if(pendingCancel)throw Error(t('Trascrizione annullata','Transcription cancelled'));
  stage=t('Motore Whisper','Whisper engine');const text=await runTranscription(samples,language,msg=>progress.textContent=msg,model);
  if(!text.trim())throw Error(t('Nessun testo riconosciuto.','No speech recognized.'));
  stage=t('Salvataggio','Saving');await saveAutomaticTranscript(r,text,model);await load();done=true;transcriptionMessages.set(r.id,t('Trascrizione salvata. Controlla il testo.','Transcript saved. Please review the text.'));status.textContent=t('Trascrizione salvata. Controlla il testo.','Transcript saved. Please review the text.');
 }catch(e){const message=t('Trascrizione non completata — ','Transcription not completed — ')+stage+': '+(e?.message||String(e));transcriptionMessages.set(r.id,message);status.textContent=message}
 finally{busy=false;button.onclick=old;for(const el of dialog.querySelectorAll('button,select,input,textarea'))el.disabled=false;draw()}
}
function transcriptPanel(r){
 const box=node('div',null,'vmTranscript'),heading=node('strong',t('Trascrizione','Transcript')),language=node('select'),model=node('select'),editor=node('textarea'),progress=node('p',null,'vmTranscriptStatus');
 for(const [v,label] of [['auto',t('Lingua automatica','Auto language')],['italian','Italiano'],['english','English']]){const o=node('option',label);o.value=v;language.append(o)}
 language.value=transcriptLanguages.get(r.id)||t('italian','english');language.onchange=()=>transcriptLanguages.set(r.id,language.value);progress.textContent=transcriptionMessages.get(r.id)||'';progress.setAttribute('role','status');progress.setAttribute('aria-live','polite');language.setAttribute('aria-label',t('Lingua audio','Audio language'));editor.placeholder=t('Testo modificabile, anche manualmente','Editable text, including manual entry');editor.value=r.transcript||'';editor.setAttribute('aria-label',t('Trascrizione','Transcript'));
 for(const [v,label] of [['base',t('Rapida — Whisper Base','Fast — Whisper Base')],['small',t('Alta precisione — Whisper Small','High accuracy — Whisper Small')]]){const o=node('option',label);o.value=v;model.append(o)}
 model.value=transcriptModels.get(r.id)||r.transcriptModel||'base';model.onchange=()=>transcriptModels.set(r.id,model.value);model.setAttribute('aria-label',t('Modalità trascrizione','Transcription mode'));
 const automatic=btn(t('Trascrivi audio','Transcribe audio'),()=>transcribe(r,language.value,progress,automatic,model.value));
 const save=btn(t('Salva testo','Save text'),()=>mutate(async()=>{await write('put',{...r,transcript:editor.value.trim()});status.textContent=t('Testo salvato.','Text saved.')}));
 const copy=btn(t('Copia testo','Copy text'),async()=>{try{await navigator.clipboard.writeText(editor.value);progress.textContent=t('Testo copiato.','Text copied.')}catch(e){editor.focus();editor.select();progress.textContent=t('Seleziona e copia il testo.','Select and copy the text.')}});
 const quota=node('small',premium()?t('Trascrizioni illimitate','Unlimited transcriptions'):usedTranscripts.length+' / 2 '+t('trascrizioni gratuite utilizzate','free transcriptions used'));
 automatic.disabled=save.disabled=copy.disabled=language.disabled=model.disabled=editor.disabled=busy;
 box.append(heading,quota,language,model,automatic,progress,editor,save,copy);if(r.transcriptModel)box.append(node('small',t('Ultimo modello: ','Last model: ')+r.transcriptModel));if(r.previousTranscript){const prev=node('details'),summary=node('summary',t('Confronta con il testo precedente','Compare with previous text')),body=node('p',r.previousTranscript);body.style.whiteSpace='pre-wrap';prev.append(summary,node('small',r.previousTranscriptModel||''),body,btn(t('Ripristina testo precedente','Restore previous text'),()=>{editor.value=r.previousTranscript;editor.focus()}));box.append(prev)}return box
}
function draw(){h.textContent=t('Ricordi vocali','Voice Memories');sub.textContent=t('Alcuni ricordi meritano di essere ascoltati.','Some memories are meant to be heard.');open.textContent=t('Apri ricordi vocali','Open voice memories');title.textContent=h.textContent;close.textContent='×';close.setAttribute('aria-label',t('Chiudi','Close'));imp.textContent=t('Importa audio','Import audio');notice.textContent=t('PROTOTIPO: usa solo audio di prova. Salvataggio locale separato; non incluso ancora nel backup cifrato. QR, allegati alle lettere e cloud non sono ancora attivi.','PROTOTYPE: use test recordings only. Separate local storage; not yet in encrypted backup. QR, letter attachments and cloud are not active yet.');testLabel.lastChild.textContent=t('Simula Premium (solo prova, nessun acquisto)','Simulate Premium (test only, no purchase)');test.disabled=busy;count.textContent=premium()?t('Premium: audio illimitati','Premium: unlimited audio'):records.length+' / '+max+' '+t('ricordi gratuiti','free voice memories');rec.disabled=busy&&!recorder;imp.disabled=busy;rec.textContent=recorder?t('Ferma registrazione','Stop recording'):t('● Registra','● Record');clearURLs();list.replaceChildren();if(!dialog.open)return;drawFolders();const visible=records.filter(r=>currentFolder==='all'||folderOf(r)===currentFolder);if(!visible.length)list.append(node('p',t('Nessun ricordo in questa cartella.','No memories in this folder.')));for(const r of visible){const a=node('article'),label=node('strong',r.title),meta=node('small',new Date(r.created).toLocaleDateString()+' · '+secondsLabel(r.duration)),audio=node('audio');audio.controls=true;audio.preload='none';const url=URL.createObjectURL(r.blob);urls.push(url);audio.src=url;const rename=btn(t('Rinomina','Rename'),async()=>{const n=prompt(t('Titolo','Title'),r.title);if(n?.trim()){try{await write('put',{...r,title:n.trim()});await load();draw()}catch(e){fail(e)}}});const download=btn(t('Esporta audio','Export audio'),()=>{const link=node('a');link.href=url;link.download=r.filename;document.body.append(link);link.click();link.remove()});const del=btn(t('Elimina','Delete'),async()=>{if(confirm(t('Eliminare questo audio di prova?','Delete this test audio?'))){try{await write('delete',r.id);await load();draw()}catch(e){fail(e)}}});const moveLabel=node('label',t('Sposta in cartella','Move to folder'),'vmMoveLabel'),move=node('select');folderOptions(move,folderOf(r));move.disabled=busy;move.onchange=()=>{const folderId=move.value;mutate(async()=>{await write('put',{...r,folderId});status.textContent=t('Ricordo spostato.','Memory moved.')})};moveLabel.append(move);rename.disabled=del.disabled=busy;a.append(label,meta,audio,transcriptPanel(r),moveLabel,rename,download,del);list.append(a)}}
// Encrypted backup interface: binary audio is encoded only inside the encrypted payload.
function bytes64(bytes){let chunks=[];for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));return chunks.join('')}
function from64(text){if(typeof text!=='string'||text.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(text))throw Error('Invalid audio encoding');const raw=atob(text),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes}
async function voiceSnapshot(){
 if(busy)throw Error(t('Completa prima l’operazione audio in corso.','Finish the current audio operation first.'));
 await dbReady;const tx=database.transaction(['audio','folders','prefs']);const [a,f,p]=await Promise.all([reqResult(tx.objectStore('audio').getAll()),reqResult(tx.objectStore('folders').getAll()),reqResult(tx.objectStore('prefs').get('transcription'))]);
 const audio=[];for(const entry of a){const {blob,...meta}=entry;if(!(blob instanceof Blob)||!blob.size)throw Error('Invalid stored audio');audio.push({...meta,mime:blob.type,base64:bytes64(new Uint8Array(await blob.arrayBuffer()))})}
 return {version:1,folders:f,audio,usedTranscripts:p?.ids||[]};
}
function validId(x){return typeof x==='string'&&x.length>0&&x.length<=512}
function validateVoiceSnapshot(x){
 if(!x||x.version!==1||!Array.isArray(x.folders)||!Array.isArray(x.audio)||!Array.isArray(x.usedTranscripts)||!x.usedTranscripts.every(validId))throw Error('Invalid voice backup');
 const folderIds=new Set(),audioIds=new Set();
 const f=x.folders.map(a=>{if(!a||!validId(a.id)||typeof a.name!=='string'||!a.name.trim()||folderIds.has(a.id)||a.id==='all')throw Error('Invalid voice folder');folderIds.add(a.id);return {id:a.id,name:a.name}});
 const a=x.audio.map(a=>{if(!a||!validId(a.id)||audioIds.has(a.id)||typeof a.title!=='string'||typeof a.filename!=='string'||!Number.isFinite(a.created)||!Number.isFinite(a.duration)||a.duration<0||typeof a.mime!=='string'||(a.folderId!==undefined&&typeof a.folderId!=='string'))throw Error('Invalid voice recording');audioIds.add(a.id);for(const field of ['transcript','previousTranscript','transcriptModel','previousTranscriptModel'])if(a[field]!==undefined&&typeof a[field]!=='string')throw Error('Invalid transcript metadata');const {base64,mime, ...meta}=a;const bytes=from64(base64);if(!bytes.length)throw Error('Empty voice recording');return {...meta,folderId:folderIds.has(a.folderId)?a.folderId:'',blob:new Blob([bytes],{type:mime})}});
 return {folders:f,audio:a,usedTranscripts:x.usedTranscripts};
}
async function digest(blob){const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')}
function stableMeta(a){const {blob,...meta}=a;return JSON.stringify(Object.fromEntries(Object.keys(meta).sort().map(k=>[k,meta[k]])))}
async function restoreVoiceSnapshot(prepared){
 if(busy)throw Error(t('Completa prima l’operazione audio in corso.','Finish the current audio operation first.'));
 busy=true;
 try{
  await load();
  const existingFolders=new Map(folders.map(f=>[f.id,f])),folderMap=new Map(),addFolders=[];
  for(const f of prepared.folders){
   let id=f.id;const local=existingFolders.get(id);
   if(local&&local.name!==f.name){const suffix=(await digest(new Blob([f.name]))).slice(0,20);id=f.id+'-import-'+suffix;let n=1;while(existingFolders.has(id)&&existingFolders.get(id).name!==f.name)id=f.id+'-import-'+suffix+'-'+n++}
   folderMap.set(f.id,id);
   if(!existingFolders.has(id)){const value={...f,id};existingFolders.set(id,value);addFolders.push(value)}
  }
  const existingAudio=new Map(records.map(a=>[a.id,a])),addAudio=[],audioMap=new Map();
  for(const incoming of prepared.audio){
   let a={...incoming,folderId:folderMap.get(incoming.folderId)||''},id=a.id;
   const local=existingAudio.get(id);
   if(local){
    const same=stableMeta({...local,folderId:local.folderId||''})===stableMeta(a)&&local.blob.type===a.blob.type&&local.blob.size===a.blob.size&&await digest(local.blob)===await digest(a.blob);
    if(!same){const suffix=(await digest(new Blob([stableMeta(a),a.blob.type,await digest(a.blob)]))).slice(0,24);id=a.id+'-import-'+suffix;let n=1;while(existingAudio.has(id)){const other=existingAudio.get(id);if(stableMeta(other)===stableMeta({...a,id})&&other.blob.type===a.blob.type&&other.blob.size===a.blob.size&&await digest(other.blob)===await digest(a.blob))break;id=a.id+'-import-'+suffix+'-'+n++}a={...a,id}}
   }
   audioMap.set(incoming.id,id);
   if(!existingAudio.has(id)){existingAudio.set(id,a);addAudio.push(a)}
  }
  const ids=[...new Set([...usedTranscripts,...prepared.usedTranscripts,...prepared.usedTranscripts.map(id=>audioMap.get(id)||id)])];
  const tx=database.transaction(['audio','folders','prefs'],'readwrite');
  const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});
  try{for(const f of addFolders)tx.objectStore('folders').add(f);for(const a of addAudio)tx.objectStore('audio').add(a);tx.objectStore('prefs').put({id:'transcription',ids})}catch(e){tx.abort();await done.catch(()=>{});throw e}
  await done;return {audio:prepared.audio.length,addedAudio:addAudio.length,addedFolders:addFolders.length};
 }finally{busy=false}
}
window.LFTVoiceBackup=Object.freeze({snapshot:voiceSnapshot,validate:validateVoiceSnapshot,restore:restoreVoiceSnapshot});
async function show(){if(dialog.open||busy)return;dialog.showModal();dialog.scrollTop=0;busy=true;draw();try{await load()}catch(e){fail(e)}finally{busy=false;draw()}}
dialog.addEventListener('close',()=>{if(recorder?.state==='recording')recorder.stop();clearURLs()});
new MutationObserver(()=>{if(!dialog.open)draw()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
draw();
})();