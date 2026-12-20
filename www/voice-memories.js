/* Voice Memories — isolated prototype. No cloud requests or changes to journal storage. */
(() => {
'use strict';
const t=(it,eng)=>document.documentElement.lang==='en'?eng:it;
const isPremium=()=>typeof commercialPremium!=='undefined'&&commercialPremium;
let transcriptModels=new Map(), transcriptLanguages=new Map(), transcriptionMessages=new Map(), usedTranscripts=[], transcriptWorker=null, cancelTranscription=null, records=[], allRecords=[], trashEvents=[], folders=[], allFolders=[], currentFolder='all', database, busy=false, recorder, stream, timer, started=0, stopTask, urls=[];
const max=5, limitSeconds=120;
const locale=()=>t('it-IT','en-GB');const formatDate=value=>new Date(value).toLocaleDateString(locale());const formatTime=value=>new Date(value).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});const formatDateTime=value=>formatDate(value)+' · '+formatTime(value);
function displayTitle(r){const original=r.title||'';if(r.autoTitle===true)return t('Ricordo vocale','Voice memory')+' '+formatDateTime(r.created);if(r.autoTitle===false)return original;const d=new Date(r.created);const legacyDates=new Set(['it-IT','en-GB','en-US'].map(l=>d.toLocaleDateString(l)));if([...legacyDates].some(date=>original==='Ricordo vocale '+date||original==='Voice memory '+date))return t('Ricordo vocale','Voice memory')+' '+formatDateTime(r.created);return original}
let selectionMode=false, selectedAudio=new Set(),bulkBusy=false;
let letterMode=null, editorURLs=[],editorRenderToken=0, voiceRevision=0, expandedVoiceId=null, expandedVoicePane='transcript';
function voiceChanged(){voiceRevision++;window.scheduleDrive?.();}
const premium=()=>isPremium();
const node=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;return n};
const btn=(txt,fn)=>{const b=node('button',txt);b.type='button';b.onclick=fn;return b};
const style=node('style');
style.textContent="#vmHome{background:#fffcf6;border:1px solid #d5d9ce;padding:18px;border-radius:14px;margin:18px 0;color:#414b40;box-shadow:none}#vmHome h2,#vmDialog h2{font:24px Georgia;margin:0 0 7px;color:#414b40;display:flex;align-items:center;gap:10px}#vmHome h2::before,#vmDialog h2::before{content:\"\";display:inline-block;width:25px;height:25px;flex-shrink:0;background:#68795e;mask:url(\"data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27black%27 stroke-width=%271.6%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4%27/%3E%3C/svg%3E\") center/contain no-repeat}#vmHome p{color:#68765c;font:italic 16px Georgia;line-height:1.5}body:not([data-screen=\"library\"]) #vmHome{display:none!important}#vmDialog{max-width:min(92vw,650px);width:100%;max-height:88dvh;overflow:auto;background:#f4efe7;border:1px solid #c9c8b9;border-radius:14px;color:#414b40;padding:18px}#vmDialog::backdrop{background:#414b4077}#vmDialog button,#vmHome button{background:#fffaf4;color:#414b40;border:1px solid #c9c8b9;border-radius:10px;box-shadow:none}#vmDialog article{padding:12px;background:#fffcf6;border:1px solid #d5d9ce;border-radius:12px;margin:12px 0;overflow-wrap:anywhere}#vmDialog audio{width:100%;margin:8px 0}#vmDialog small{display:block;color:#68765c}#vmDialog .vmActions{display:flex;flex-wrap:wrap;gap:4px}#vmDialog .vmNotice{padding:12px;background:#e8ebdf;border-radius:10px;font-size:14px}#vmDialog label{display:block;margin:10px 0}#vmDialog input[type=checkbox]{margin-right:8px;accent-color:#68765c}@media print{#vmHome,#vmDialog{display:none!important}}";
style.textContent+='#vmDialog .vmHeader{position:sticky;top:-18px;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#f4efe7;padding:12px 18px;margin:-18px -18px 8px;box-shadow:0 3px 0 #f4efe7}#vmDialog .vmHeader h2{margin:0;flex:1;font-size:23px}#vmDialog .vmHeader button{margin:0;flex-shrink:0;min-width:44px;min-height:44px}#vmDialog .vmActions button{flex:1;min-height:44px}';
style.textContent+='#vmDialog .vmFolders{margin:16px 0;padding:12px;background:#fffcf6;border:1px solid #d5d9ce;border-radius:12px}#vmDialog .vmFolders h3{margin:0 0 8px;font:20px Georgia}#vmDialog .vmFolderRow{display:flex;align-items:center;gap:4px;margin:4px 0}#vmDialog .vmFolderRow>button:first-child{flex:1;text-align:left;overflow-wrap:anywhere;min-width:0}#vmDialog .vmFolderRow button[aria-pressed=true]{background:#e8ebdf;border-color:#78846d}#vmDialog .vmFolderRow button{min-height:44px;margin:0}#vmDialog .vmFolderTools{display:flex;gap:4px;flex-wrap:wrap}#vmDialog select{width:100%;margin:4px 0 8px;max-width:100%;color:#414b40;background:#fffaf4;border:1px solid #c9c8b9}#vmDialog .vmMoveLabel{font-size:14px;color:#68765c}#vmDialog .vmListTitle{font:20px Georgia;margin:14px 0 8px}';
style.textContent+='#vmDialog .vmTranscript{padding:10px;border:1px solid #d5d9ce;border-radius:10px;background:#f4efe7;margin:12px 0}#vmDialog .vmTranscript textarea{width:100%;min-height:84px;resize:vertical;font:15px system-ui;margin:6px 0}#vmDialog .vmTranscript select{font-size:15px}#vmDialog .vmTranscript button{margin:4px 2px}#vmDialog .vmTranscriptStatus{font-size:14px;color:#68765c;white-space:pre-wrap}';
style.textContent+='#vmSharedAudio::backdrop{background:#414b4077}#vmSharedAudio button:disabled{opacity:.42;cursor:not-allowed}';style.textContent+='#vmDialog .vmFolderChooser{border:1px solid #d5d9ce;border-radius:12px;background:#fffcf6;margin:12px 0;padding:10px 12px}#vmDialog .vmFolderChooser>summary{cursor:pointer;color:#414b40;font-weight:600;overflow-wrap:anywhere}#vmDialog .vmFolderChooser .vmFolders{margin:8px 0;padding:4px 0;border:0;background:transparent}#vmDialog .vmCardTop{display:flex;gap:8px;align-items:flex-start}#vmDialog .vmCardTitle{flex:1;min-width:0}#vmDialog .vmCardTitle strong{display:block;overflow-wrap:anywhere}#vmDialog .vmOptionsToggle{flex-shrink:0;min-width:44px;min-height:44px;margin:0;padding:8px;font-size:19px;line-height:1}#vmDialog .vmCardFlags{font-size:12px;color:#68765c;margin-top:3px}#vmDialog .vmCompactAudio{display:block;width:100%;height:44px;margin:8px 0 0}#vmDialog .vmCardOptions{margin-top:12px;border-top:1px solid #d5d9ce;padding-top:10px}#vmDialog .vmCardOptions[hidden],#vmDialog .vmOptionPane[hidden]{display:none!important}#vmDialog .vmOptionTabs{display:flex;gap:4px;flex-wrap:wrap}#vmDialog .vmOptionTabs button{flex:1 1 80px;padding:8px 6px;font-size:13px;margin:0;min-height:44px}#vmDialog .vmOptionTabs button[aria-pressed=true],#vmDialog .vmOptionsToggle[aria-expanded=true]{background:#e8ebdf;border-color:#78846d}#vmDialog .vmManageActions{display:flex;gap:4px;flex-wrap:wrap}#vmDialog .vmManageActions button{flex:1 1 auto;margin:2px 0}#vmDialog .vmManageActions button:last-child{color:#a33b32}';style.textContent+='#vmDialog .vmBulkBar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;position:sticky;top:56px;z-index:4;padding:8px 0;background:#f4efe7}#vmDialog .vmBulkBar[hidden],#vmDialog .vmBulkBar button[hidden]{display:none!important}#vmDialog .vmBulkBar button{min-height:44px;margin:0}#vmDialog .vmBulkBar .vmTrashButton{background:#a33b32;color:white;border-color:#a33b32}#vmDialog .vmBulkBar button:disabled{opacity:.45}#vmDialog .vmSelectRow{display:flex;align-items:center;gap:12px;min-height:48px;margin:0;cursor:pointer}#vmDialog .vmSelectRow input{width:22px;height:22px;flex-shrink:0;margin:0;accent-color:#68765c}#vmDialog article.vmChosen{border-color:#68765c;background:#e8ebdf}#vmDialog .vmSelectRow span{min-width:0;flex:1;overflow-wrap:anywhere}';document.head.append(style);
const home=node('section',null);home.id='vmHome';
const h=node('h2'), homeActions=node('div',null,'vmHomeActions'), open=btn('',()=>show()), homeRecord=btn('',async()=>{if(await show())await record()});
open.className='vmHomeOpen';homeRecord.className='vmHomeRecord';homeActions.append(homeRecord,open);home.append(h,homeActions);
(document.getElementById('homeQuickActions')||document.getElementById('covers')).after(home);
const dialog=node('dialog');dialog.id='vmDialog';
const title=node('h2'), close=btn('×',()=>{if(!bulkBusy)dialog.close()}), notice=node('p',null,'vmNotice'), status=node('p'), count=node('p'), actions=node('div',null,'vmActions'), rec=btn('',record), imp=btn('',()=>{if(canAdd())file.click()}), file=node('input'), list=node('div');
const bulkBar=node('div',null,'vmBulkBar'),bulkToggle=btn('',()=>{selectionMode=!selectionMode;selectedAudio.clear();expandedVoiceId=null;draw()}),bulkAll=btn('',()=>{const visible=visibleAudio();const all=visible.every(r=>selectedAudio.has(r.id));selectedAudio=new Set(all?[]:visible.map(r=>r.id));draw()}),bulkDelete=btn('',trashSelectedAudio),bulkCount=node('small');
bulkDelete.className='vmTrashButton';bulkCount.setAttribute('role','status');bulkBar.append(bulkToggle,bulkAll,bulkDelete,bulkCount);
const voiceSearch=node('input');voiceSearch.type='search';voiceSearch.id='vmSearch';voiceSearch.autocomplete='off';voiceSearch.style.cssText='width:100%;margin:8px 0;padding:12px;border:1px solid #b6bca9;border-radius:10px;background:#fffdf6';voiceSearch.oninput=()=>{if(!busy&&!selectionMode)draw()};
function voiceSearchMatch(r,query){const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return norm(query).trim().split(/\s+/).filter(Boolean).every(term=>norm(displayTitle(r)+' '+(r.transcript||'')).includes(term))}
function visibleAudio(){return records.filter(r=>(currentFolder==='all'||folderOf(r)===currentFolder)&&voiceSearchMatch(r,voiceSearch.value))}
function resetBulk(){selectionMode=false;selectedAudio.clear()}
function updateBulkBar(visible=visibleAudio()){
 const valid=new Set(visible.map(r=>r.id));for(const id of selectedAudio)if(!valid.has(id))selectedAudio.delete(id);
 bulkBar.hidden=!!letterMode;bulkToggle.textContent=selectionMode?t('Annulla','Cancel'):t('Seleziona audio','Select recordings');
 bulkToggle.disabled=busy||(!selectionMode&&!visible.length);bulkAll.hidden=bulkDelete.hidden=bulkCount.hidden=!selectionMode;
 bulkAll.textContent=visible.length&&visible.every(r=>selectedAudio.has(r.id))?t('Deseleziona tutti','Deselect all'):t('Seleziona tutti','Select all');
 bulkAll.disabled=busy||!visible.length;bulkDelete.disabled=busy||!selectedAudio.size;bulkDelete.textContent=t('Sposta nel cestino','Move to Trash')+' ('+selectedAudio.size+')';
 bulkCount.textContent=selectedAudio.size+' / '+visible.length+' '+t('selezionati','selected');
}
async function trashSelectedAudio(){
 if(busy||!selectionMode||!selectedAudio.size)return;
 const ids=visibleAudio().filter(r=>selectedAudio.has(r.id)).map(r=>r.id),n=ids.length;
 if(!n||!confirm(t('Spostare '+n+' audio selezionati nel cestino per 30 giorni? L’operazione si sincronizzerà sugli altri dispositivi.','Move '+n+' selected recordings to Trash for 30 days? This change syncs to your other devices.')))return;
 busy=bulkBusy=true;status.textContent=t('Spostamento nel cestino…','Moving to Trash…');draw();
 try{await changeVoiceTrashBatch(ids);resetBulk();status.textContent=t('✓ Audio spostati nel cestino. Recuperali da Impostazioni → Cestino.','✓ Recordings moved to Trash. Recover them in Settings → Trash.')}
 catch(e){fail(e);console.warn('Bulk voice trash:',e);alert(t('Impossibile completare lo spostamento: ','Could not complete the move: ')+(e?.message||e?.name||String(e)))}
 finally{busy=bulkBusy=false;draw();status.scrollIntoView({block:'nearest'})}
}
const folderPanel=node('div',null,'vmFolders'),folderTitle=node('h3'),folderRows=node('div'),newFolder=btn('',createFolder),folderTools=node('div',null,'vmFolderTools'),destinationLabel=node('label'),destination=node('select'),listTitle=node('h3',null,'vmListTitle');
const folderChooser=node('details',null,'vmFolderChooser'),folderSummary=node('summary');folderTools.append(newFolder);folderPanel.append(folderTitle,folderTools,folderRows);folderChooser.append(folderSummary,folderPanel,destinationLabel,destination);destination.id='vmDestination';destinationLabel.htmlFor=destination.id;destination.onchange=()=>{selectedAudio.clear();currentFolder=destination.value;expandedVoiceId=null;folderChooser.open=false;draw()};
status.setAttribute('role','status');status.setAttribute('aria-live','polite');
file.type='file';file.accept='audio/*,.opus,.ogg,.m4a,.mp3,.wav,.aac,.webm';file.hidden=true;file.onchange=async()=>{const f=file.files[0];file.value='';if(!f||!canAdd())return;try{await add(f,f.name.replace(/\.[^.]+$/,''))}catch(e){fail(e)}};
const header=node('div',null,'vmHeader');header.append(title,close);actions.append(rec,imp);dialog.append(header,notice,count,folderChooser,actions,file,status,listTitle,voiceSearch,bulkBar,list);document.body.append(dialog);
const dbReady=new Promise((resolve,reject)=>{const req=indexedDB.open('lft-voice-test',3);req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains('audio'))d.createObjectStore('audio',{keyPath:'id'});if(!d.objectStoreNames.contains('folders'))d.createObjectStore('folders',{keyPath:'id'});if(!d.objectStoreNames.contains('prefs'))d.createObjectStore('prefs',{keyPath:'id'})};req.onsuccess=()=>{database=req.result;resolve()};req.onerror=()=>reject(req.error)});
function reqResult(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function load(){await dbReady;const tx=database.transaction(['audio','folders','prefs']);let usage,trash;[allRecords,allFolders,usage,trash]=await Promise.all([reqResult(tx.objectStore('audio').getAll()),reqResult(tx.objectStore('folders').getAll()),reqResult(tx.objectStore('prefs').get('transcription')),reqResult(tx.objectStore('prefs').get('voiceTrash'))]);trashEvents=mergeVoiceTrash(trash?.events,[]);folders=allFolders.filter(f=>!f.deleted);records=await filterActiveAudio(allRecords,trashEvents);usedTranscripts=usage?.ids||[];records.sort((a,b)=>b.created-a.created);folders.sort((a,b)=>a.name.localeCompare(b.name));if(currentFolder!=='all'&&currentFolder!==''&&!folders.some(f=>f.id===currentFolder))currentFolder=''}
function folderOf(r){return folders.some(f=>f.id===r.folderId)?r.folderId:''}
function uid(){return crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)}
async function folderWrite(action,value){await dbReady;const tx=database.transaction('folders','readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});const store=tx.objectStore('folders');if(action==='put'){const prior=await reqResult(store.get(value.id));value={...value,updatedAt:Math.max(Date.now(),folderStamp(prior)+1),deleted:false}}store[action](value);await done;voiceChanged()}
async function mutate(fn){if(busy)return;busy=true;draw();try{await fn();await load()}catch(e){fail(e)}finally{busy=false;draw()}}
function uniqueName(name,except){return !folders.some(f=>f.id!==except&&f.name.toLocaleLowerCase()===name.toLocaleLowerCase())}
async function createFolder(){if(busy)return;const name=prompt(t('Nome della nuova cartella','New folder name'))?.trim();if(!name)return;if(!uniqueName(name)){status.textContent=t('Esiste già una cartella con questo nome.','A folder with this name already exists.');return}await mutate(async()=>{const id=uid();await folderWrite('put',{id,name});currentFolder=id;status.textContent=t('Cartella creata.','Folder created.')})}
async function renameFolder(f){if(busy)return;const name=prompt(t('Rinomina cartella','Rename folder'),f.name)?.trim();if(!name||name===f.name)return;if(!uniqueName(name,f.id)){status.textContent=t('Esiste già una cartella con questo nome.','A folder with this name already exists.');return}await mutate(()=>folderWrite('put',{...f,name}))}
async function deleteFolder(f){if(busy||!confirm(t('Eliminare la cartella? Gli audio saranno conservati in Senza cartella.','Delete this folder? Audio will be kept in Unfiled.')))return;await mutate(async()=>{const tx=database.transaction(['audio','folders'],'readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});const a=tx.objectStore('audio');for(const r of records.filter(r=>r.folderId===f.id))a.put(stampVoiceEdit({...r,folderId:''},r));tx.objectStore('folders').put({...f,deleted:true,updatedAt:Math.max(Date.now(),folderStamp(f)+1)});await done;voiceChanged();if(currentFolder===f.id)currentFolder='';status.textContent=t('Cartella eliminata. Audio conservati.','Folder deleted. Audio kept.')})}
function folderOptions(select,selected,all=false){select.replaceChildren();const options=[...(all?[['all',t('Tutti i ricordi','All memories')]]:[]),['',t('Senza cartella','Unfiled')],...folders.map(f=>[f.id,f.name])];for(const [value,name] of options){const option=node('option',name);option.value=value;select.append(option)}select.value=selected}
function drawFolders(){folderTitle.textContent=t('Le mie cartelle','My folders');newFolder.textContent=t('+ Nuova cartella','+ New folder');newFolder.disabled=busy||selectionMode;folderRows.replaceChildren();const entries=[{id:'all',name:t('Tutti i ricordi','All memories')},{id:'',name:t('Senza cartella','Unfiled')},...folders];for(const f of entries){const row=node('div',null,'vmFolderRow'),n=f.id==='all'?records.length:records.filter(r=>folderOf(r)===f.id).length;const button=btn((f.id==='all'?'≡ ':'▱ ')+f.name+' ('+n+')',()=>{selectedAudio.clear();currentFolder=f.id;expandedVoiceId=null;folderChooser.open=false;draw()});button.setAttribute('aria-pressed',String(currentFolder===f.id));button.disabled=busy;row.append(button);if(f.id&&f.id!=='all'){const edit=btn('✎',()=>renameFolder(f)),del=btn('×',()=>deleteFolder(f));edit.setAttribute('aria-label',t('Rinomina cartella','Rename folder')+' '+f.name);del.setAttribute('aria-label',t('Elimina cartella','Delete folder')+' '+f.name);edit.disabled=del.disabled=busy||selectionMode;row.append(edit,del)}folderRows.append(row)}destinationLabel.textContent=t('Salva i nuovi audio in','Save new audio to');folderOptions(destination,currentFolder==='all'?'':currentFolder);destination.disabled=busy;listTitle.textContent=entries.find(f=>f.id===currentFolder)?.name||t('Tutti i ricordi','All memories');const n=currentFolder==='all'?records.length:records.filter(r=>folderOf(r)===currentFolder).length;folderSummary.textContent=t('Cartelle','Folders')+' · '+listTitle.textContent+' ('+n+')'}
async function write(action,value){if(action==='delete')return changeVoiceTrash(value,'trash');await dbReady;const tx=database.transaction('audio','readwrite');const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});const store=tx.objectStore('audio');if(action==='put'){const old=await reqResult(store.get(value.id));value=stampVoiceEdit(value,old)}store[action](value);await done;voiceChanged()}
function fail(e){status.textContent=t('Operazione non riuscita: ','Operation failed: ')+(e?.message||String(e))}
function canAdd(){if(busy)return false;if(!premium()&&records.length>=max){status.textContent=t('Hai raggiunto i 5 ricordi gratuiti. Prova Premium per aggiungerne altri.','You reached 5 free memories. Try Premium to add more.');return false}return true}
function secondsLabel(n){return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')}
function clearURLs(){for(const url of urls)URL.revokeObjectURL(url);urls=[]}
function getDuration(blob){return new Promise((resolve,reject)=>{const audio=document.createElement('audio'),url=URL.createObjectURL(blob);let finished=false;const finish=(v)=>{if(finished)return;finished=true;clearTimeout(timeout);audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);Number.isFinite(v)&&v>0?resolve(v):reject(Error(t('Durata audio non verificabile. Prova un file MP3 o M4A.','Cannot verify audio duration. Try MP3 or M4A.')))};const timeout=setTimeout(()=>finish(NaN),10000);audio.preload='metadata';audio.onloadedmetadata=()=>{if(Number.isFinite(audio.duration))finish(audio.duration);else audio.currentTime=1e10};audio.ontimeupdate=()=>{if(Number.isFinite(audio.duration))finish(audio.duration)};audio.onerror=()=>finish(NaN);audio.src=url})}
async function add(blob,name,knownDuration,autoTitle=false){if(!canAdd())return;busy=true;draw();try{const duration=knownDuration??await getDuration(blob);if(!premium()&&duration>limitSeconds+.2){status.textContent=t('Limite gratuito: 2 minuti per audio.','Free limit: 2 minutes per audio.');return}const id=crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);const entry={id,folderId:currentFolder==='all'?'':currentFolder,created:Date.now(),title:name||t('Ricordo vocale','Voice memory'),autoTitle,duration,blob,filename:blob.name||('voice-'+id+(blob.type.includes('mp4')?'.m4a':blob.type.includes('ogg')?'.ogg':'.webm'))};await write('put',entry);await load();status.textContent=t('Ricordo salvato sul dispositivo.','Memory saved on this device.')}finally{busy=false;draw()}}
async function record(){if(recorder&&recorder.state==='recording'){recorder.stop();return}if(!canAdd())return;if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){status.textContent=t('Microfono non disponibile qui. Prova con HTTPS o importa un audio.','Microphone unavailable here. Try HTTPS or import audio.');return}busy=true;draw();try{stream=await navigator.mediaDevices.getUserMedia({audio:true});if(!dialog.open){stream.getTracks().forEach(x=>x.stop());return}const parts=[];recorder=new MediaRecorder(stream);started=Date.now();recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};recorder.onstop=async()=>{const duration=(Date.now()-started)/1000;clearInterval(timer);clearTimeout(stopTask);stream?.getTracks().forEach(x=>x.stop());const mime=recorder.mimeType||parts[0]?.type||'audio/webm';recorder=null;busy=false;try{if(parts.length)await add(new Blob(parts,{type:mime}),t('Ricordo vocale','Voice memory')+' '+formatDate(Date.now()),Math.min(duration,premium()?Infinity:limitSeconds),true);}catch(e){fail(e)}draw()};recorder.onerror=e=>{clearInterval(timer);clearTimeout(stopTask);stream?.getTracks().forEach(x=>x.stop());recorder=null;busy=false;fail(e.error||Error('Recording error'));draw()};recorder.start();if(!premium())stopTask=setTimeout(()=>{if(recorder?.state==='recording')recorder.stop()},limitSeconds*1000);timer=setInterval(()=>{rec.textContent=t('Ferma','Stop')+' '+secondsLabel((Date.now()-started)/1000)},250)}catch(e){stream?.getTracks().forEach(x=>x.stop());busy=false;fail(e)}finally{if(!recorder)busy=false;draw()}}
async function saveAutomaticTranscript(r,text,model){
 const tx=database.transaction(['audio','prefs'],'readwrite');
 const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});
 tx.objectStore('audio').put(stampVoiceEdit({...r,transcript:text,autoTranscribed:true,transcriptModel:model,previousTranscript:r.transcript||r.previousTranscript||'',previousTranscriptModel:r.transcript?r.transcriptModel||'base':r.previousTranscriptModel},r));
 const ids=premium()?usedTranscripts:[...new Set([...usedTranscripts,r.id])];
 tx.objectStore('prefs').put({id:'transcription',ids});await done;voiceChanged();
}
async function pcmFor(blob){
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error(t('Decodifica audio non disponibile','Audio decoding unavailable'));
 const ctx=new AC();
 try{
  const b=await ctx.decodeAudioData(await readVoiceBytes(blob));
  if(!b.length)throw Error(t('Audio vuoto','Empty audio'));
  if(b.duration>600)throw Error(t('In questa prova trascriviamo audio fino a 10 minuti.','This preview transcribes recordings up to 10 minutes.'));
  const offline=new OfflineAudioContext(1,Math.ceil(b.duration*16000),16000);
  const src=offline.createBufferSource();src.buffer=b;src.connect(offline.destination);src.start();
  const samples=new Float32Array((await offline.startRendering()).getChannelData(0));let peak=0;for(const value of samples)peak=Math.max(peak,Math.abs(value));if(!Number.isFinite(peak)||peak<0.0001)throw Error(t('Audio silenzioso o non decodificato correttamente.','Silent or incorrectly decoded audio.'));return samples;
 }finally{await ctx.close().catch(()=>{})}
}
const lightweightWhisper=()=>{const android=Number(navigator.userAgent.match(/Android\s+(\d+)/i)?.[1]||0);return (android>0&&android<=10)||(navigator.deviceMemory>0&&navigator.deviceMemory<=4)||(navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4)};
function runTranscription(samples,language,progress,model){
 return new Promise((resolve,reject)=>{
  const lightweight=lightweightWhisper();if(transcriptWorker&&lightweight){transcriptWorker.terminate();transcriptWorker=null}
  const w=transcriptWorker||(transcriptWorker=new Worker(new URL('voice-transcribe-worker.js?v=9',document.baseURI),{type:'module'}));
  let finished=false;let timeout,clock,workStarted=0,tokens=0;
  const showWorking=()=>{if(!workStarted)return;const sec=Math.floor((Date.now()-workStarted)/1000);progress(t('Trascrizione sul dispositivo','Transcribing on device')+' · '+secondsLabel(sec)+(lightweight?t(' · modalità compatibile',' · compatibility mode'):'')+(tokens?t(' · testo in elaborazione',' · generating text'):''))};
  function end(error,result,terminate=false){if(finished)return;finished=true;clearTimeout(timeout);clearInterval(clock);cancelTranscription=null;w.onmessage=null;w.onerror=null;w.onmessageerror=null;if(terminate||lightweight){w.terminate();transcriptWorker=null}if(error)reject(error);else resolve(result)}
  cancelTranscription=()=>end(Error(t('Trascrizione annullata','Transcription cancelled')),null,true);
  timeout=setTimeout(()=>end(Error(t('Tempo esaurito. Prova Whisper Base con un audio breve, chiudi le altre app o usa un dispositivo più potente.','Timed out. Try Whisper Base with a short recording, close other apps or use a more powerful device.')),null,true),600000);
  w.onmessage=({data})=>{if(data.type==='loading')progress(t('Preparazione modello…','Preparing model…'));else if(data.type==='model')progress(t('Caricamento modello linguistico…','Loading language model…'));else if(data.type==='progress')progress(t('Download componente: ','Downloading component: ')+data.percent+'%');else if(data.type==='working'){workStarted=Date.now();showWorking();clock=setInterval(showWorking,1000)}else if(data.type==='tokens'){tokens=data.count;showWorking()}else if(data.type==='done')end(null,data.text);else if(data.type==='error')end(Error(data.message),null,true)};
  w.onerror=e=>end(Error(e.message||t('Motore non disponibile','Engine unavailable')),null,true);
  w.onmessageerror=()=>end(Error(t('Errore di comunicazione con il motore Whisper.','Whisper engine communication error.')),null,true);
  try{w.postMessage({type:'transcribe',samples,language,model,lightweight},[samples.buffer])}catch(e){end(e,null,true)}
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
  stage=t('Salvataggio','Saving');await saveAutomaticTranscript(r,text,model);await load();done=true;transcriptionMessages.set(r.id,'saved');status.textContent=t('Trascrizione salvata. Controlla il testo.','Transcript saved. Please review the text.');
 }catch(e){const message=t('Trascrizione non completata — ','Transcription not completed — ')+stage+': '+(e?.message||String(e));transcriptionMessages.set(r.id,message);status.textContent=message}
 finally{busy=false;button.onclick=old;for(const el of dialog.querySelectorAll('button,select,input,textarea'))el.disabled=false;draw()}
}
function transcriptPanel(r){
 const box=node('div',null,'vmTranscript'),heading=node('strong',t('Trascrizione','Transcript')),language=node('select'),model=node('select'),editor=node('textarea'),progress=node('p',null,'vmTranscriptStatus');
 for(const [v,label] of [['auto',t('Lingua automatica','Auto language')],['italian','Italiano'],['english','English']]){const o=node('option',label);o.value=v;language.append(o)}
 language.value=transcriptLanguages.get(r.id)||t('italian','english');language.onchange=()=>transcriptLanguages.set(r.id,language.value);progress.textContent=transcriptionMessages.get(r.id)==='saved'?t('Trascrizione salvata. Controlla il testo.','Transcript saved. Please review the text.'):(transcriptionMessages.get(r.id)||'');progress.setAttribute('role','status');progress.setAttribute('aria-live','polite');language.setAttribute('aria-label',t('Lingua audio','Audio language'));editor.placeholder=t('Testo modificabile, anche manualmente','Editable text, including manual entry');editor.value=r.transcript||'';editor.setAttribute('aria-label',t('Trascrizione','Transcript'));
 for(const [v,label] of [['base',t('Rapida — Whisper Base','Fast — Whisper Base')],['small',t('Alta precisione — Whisper Small','High accuracy — Whisper Small')]]){const o=node('option',label);o.value=v;model.append(o)}
 model.value=transcriptModels.get(r.id)||r.transcriptModel||'base';model.onchange=()=>transcriptModels.set(r.id,model.value);model.setAttribute('aria-label',t('Modalità trascrizione','Transcription mode'));
 const automatic=btn(t('Trascrivi audio','Transcribe audio'),()=>transcribe(r,language.value,progress,automatic,model.value));
 const save=btn(t('Salva modifiche','Save changes'),()=>mutate(async()=>{await write('put',{...r,transcript:editor.value.trim()});status.textContent=t('Testo salvato.','Text saved.')}));
 const copy=btn(t('Copia testo','Copy text'),async()=>{try{await navigator.clipboard.writeText(editor.value);progress.textContent=t('Testo copiato.','Text copied.')}catch(e){editor.focus();editor.select();progress.textContent=t('Seleziona e copia il testo.','Select and copy the text.')}});
 const quota=node('small',premium()?t('Trascrizioni illimitate','Unlimited transcriptions'):usedTranscripts.length+' / 2 '+t('trascrizioni gratuite utilizzate','free transcriptions used'));
 automatic.disabled=save.disabled=copy.disabled=language.disabled=model.disabled=editor.disabled=busy;
 box.append(heading,quota,language,model);if(lightweightWhisper())box.append(node('small',t('Dispositivo meno potente: modalità compatibile automatica. Consigliato Whisper Base.','Lower-powered device: automatic compatibility mode. Whisper Base recommended.')));box.append(automatic,progress,editor,save,copy);if(r.transcriptModel)box.append(node('small',t('Ultimo modello: ','Last model: ')+r.transcriptModel));if(r.previousTranscript){const prev=node('details'),summary=node('summary',t('Confronta con il testo precedente','Compare with previous text')),body=node('p',r.previousTranscript);body.style.whiteSpace='pre-wrap';prev.append(summary,node('small',r.previousTranscriptModel||''),body,btn(t('Ripristina testo precedente','Restore previous text'),()=>{editor.value=r.previousTranscript;editor.focus()}));box.append(prev)}if(Array.isArray(r.syncTranscriptHistory)&&r.syncTranscriptHistory.length){const history=node('details');history.append(node('summary',t('Altre trascrizioni conservate','Other saved transcripts')));for(const value of r.syncTranscriptHistory){if(typeof value!=='string')continue;const p=node('p',value);p.style.whiteSpace='pre-wrap';history.append(p,btn(t('Usa questo testo','Use this text'),()=>{editor.value=value;editor.focus()}))}box.append(history)}return box
}
function draw(){h.textContent=t('Ricordi vocali','Voice Memories');homeRecord.textContent=t('Registra','Record');open.textContent=t('Apri ricordi','Open memories');title.textContent=h.textContent;close.textContent='×';close.setAttribute('aria-label',t('Chiudi','Close'));imp.textContent=t('Importa audio','Import audio');notice.textContent=t('I ricordi vocali sono salvati sul dispositivo e inclusi nei backup cifrati. Free: 5 audio, fino a 2 minuti ciascuno, e 2 trascrizioni. Premium: audio e trascrizioni illimitati, QR e ZIP.','Voice memories are saved on your device and included in encrypted backups. Free: 5 recordings of up to 2 minutes each, and 2 transcriptions. Premium: unlimited recordings and transcriptions, QR and ZIP.');count.textContent=premium()?t('Premium: audio illimitati','Premium: unlimited audio'):records.length+' / '+max+' '+t('ricordi gratuiti','free voice memories');rec.disabled=(busy&&!recorder)||selectionMode;imp.disabled=busy||selectionMode;rec.textContent=recorder?t('Ferma registrazione','Stop recording'):t('● Registra','● Record');clearURLs();list.replaceChildren();if(!dialog.open)return;voiceSearch.placeholder=t('Cerca titolo o trascrizione','Search title or transcript');voiceSearch.setAttribute('aria-label',voiceSearch.placeholder);voiceSearch.disabled=busy||selectionMode;drawFolders();const visible=visibleAudio();updateBulkBar(visible);if(letterMode){visible.sort((a,b)=>Number(linksOf(b).some(k=>linkMatches(k,letterMode)))-Number(linksOf(a).some(k=>linkMatches(k,letterMode))));const p=node('p',t('Stai scegliendo audio per: ','Choosing audio for: ')+letterMode.title);list.append(p)}if(!visible.length)list.append(node('p',t('Nessun ricordo in questa cartella.','No memories in this folder.')));if(!visible.some(r=>r.id===expandedVoiceId))expandedVoiceId=null;for(const r of visible){
 if(selectionMode){
  const card=node('article'),row=node('label',null,'vmSelectRow'),check=node('input'),info=node('span'),name=node('strong',displayTitle(r)),meta=node('small',formatDateTime(r.created)+' · '+secondsLabel(r.duration));
  check.type='checkbox';check.checked=selectedAudio.has(r.id);check.disabled=busy;check.setAttribute('aria-label',displayTitle(r));
  card.classList.toggle('vmChosen',check.checked);check.onchange=()=>{if(check.checked)selectedAudio.add(r.id);else selectedAudio.delete(r.id);card.classList.toggle('vmChosen',check.checked);updateBulkBar(visible)};
  info.append(name,meta);row.append(check,info);card.append(row);list.append(card);continue;
 }
 const a=node('article'),label=node('strong',displayTitle(r)),meta=node('small',formatDateTime(r.created)+' · '+secondsLabel(r.duration)),audio=node('audio',null,'vmCompactAudio');a.dataset.voiceId=r.id;audio.controls=true;audio.preload='none';const url=URL.createObjectURL(r.blob);urls.push(url);audio.src=url;const rename=btn(t('Rinomina','Rename'),async()=>{const n=prompt(t('Titolo','Title'),displayTitle(r));if(n?.trim()){try{await write('put',{...r,title:n.trim(),autoTitle:false});await load();draw()}catch(e){fail(e)}}});const download=btn(t('Esporta audio','Export audio'),()=>{const link=node('a');link.href=url;link.download=r.filename;document.body.append(link);link.click();link.remove()});const del=btn(t('Sposta nel cestino','Move to Trash'),async()=>{
 if(busy||!confirm(t('Spostare questo ricordo nel cestino per 30 giorni? L’operazione si sincronizzerà anche sugli altri dispositivi.','Move this memory to Trash for 30 days? This change also syncs to your other devices.')))return;
 busy=true;status.textContent=t('Spostamento nel cestino…','Moving to Trash…');
 try{draw();await changeVoiceTrash(r.id,'trash');status.textContent=t('✓ Ricordo nel cestino. Puoi recuperarlo da Impostazioni → Cestino.','✓ Memory moved to Trash. Recover it in Settings → Trash.')}
 catch(e){fail(e);console.warn('Voice trash:',e);alert(t('Impossibile spostare nel cestino: ','Could not move to Trash: ')+(e?.message||e?.name||String(e)))}
 finally{busy=false;draw();status.scrollIntoView({block:'nearest'})}
 });const moveLabel=node('label',t('Sposta in cartella','Move to folder'),'vmMoveLabel'),move=node('select');folderOptions(move,folderOf(r));move.disabled=busy;move.onchange=()=>{const folderId=move.value;mutate(async()=>{await write('put',{...r,folderId});status.textContent=t('Ricordo spostato.','Memory moved.')})};moveLabel.append(move);rename.disabled=del.disabled=busy;const top=node('div',null,'vmCardTop'),info=node('div',null,'vmCardTitle'),options=btn('⋯',toggleOptions),panel=node('div',null,'vmCardOptions');options.className='vmOptionsToggle';options.disabled=busy;const flags=[];if(r.transcript)flags.push(t('Trascritto','Transcribed'));info.append(label,meta);if(flags.length)info.append(node('div',flags.join(' · '),'vmCardFlags'));const linkedLetters=linksOf(r);if(linkedLetters.length){const linkedInfo=node('div',null,'vmCardFlags');linkedInfo.style.cssText='overflow-wrap:anywhere;line-height:1.4';for(const k of linkedLetters){const target=getTarget(k),line=node('div','↗ '+(target?target.bookName+' · '+target.title:t('Lettera non presente su questo dispositivo','Letter not present on this device')));linkedInfo.append(line)}info.append(linkedInfo)}top.append(info,options);a.append(top);if(letterMode){const linked=linksOf(r).some(k=>linkMatches(k,letterMode));const quick=btn(linked?t('✓ Collegato a questa lettera','✓ Linked to this letter'):t('Collega a questa lettera','Link to this letter'),()=>mutate(async()=>{await setLink(r.id,letterMode,'add');status.textContent=t('Ricordo collegato.','Memory linked.');refreshEditorLinks();refreshDiaryLinks()}));quick.className='vmQuickLink';quick.disabled=busy||linked;a.append(quick)}a.append(audio,panel);list.append(a);
 audio.addEventListener('play',()=>{for(const other of list.querySelectorAll('audio'))if(other!==audio)other.pause()});
 let built=false;const panes=new Map(),tabs=new Map();
 function switchPane(key){expandedVoicePane=key;for(const [k,p] of panes)p.hidden=k!==key;for(const [k,b] of tabs)b.setAttribute('aria-pressed',String(k===key))}
 function buildOptions(){if(built)return;built=true;const tabRow=node('div',null,'vmOptionTabs');panel.append(tabRow);
  for(const [key,name] of [['transcript',t('Trascrizione','Transcript')],['letters',t('Lettere','Letters')],['manage',t('Gestisci','Manage')]]){const b=btn(name,()=>switchPane(key)),p=node('div',null,'vmOptionPane');b.disabled=busy;tabs.set(key,b);panes.set(key,p);tabRow.append(b);panel.append(p)}
  panes.get('transcript').append(transcriptPanel(r));panes.get('letters').append(letterLinkPanel(r));
  const manageActions=node('div',null,'vmManageActions');manageActions.append(rename,download,del);panes.get('manage').append(moveLabel,manageActions);
 }
 function mark(open){panel.hidden=!open;options.setAttribute('aria-expanded',String(open));options.setAttribute('aria-label',open?t('Chiudi opzioni','Close options'):t('Apri opzioni del ricordo','Open memory options'));options.title=options.getAttribute('aria-label');options.textContent=open?'⌃':'⋯'}
 function toggleOptions(){if(busy)return;const next=panel.hidden;for(const p of list.querySelectorAll('.vmCardOptions'))p.hidden=true;for(const b of list.querySelectorAll('.vmOptionsToggle')){b.setAttribute('aria-expanded','false');b.setAttribute('aria-label',t('Apri opzioni del ricordo','Open memory options'));b.title=b.getAttribute('aria-label');b.textContent='⋯'}expandedVoiceId=next?r.id:null;if(next){expandedVoicePane='transcript';buildOptions();switchPane(expandedVoicePane)}mark(next)}
 const opened=expandedVoiceId===r.id;mark(opened);if(opened){buildOptions();switchPane(expandedVoicePane)}
 }}
// One recording may be linked to many saved letters; the original Blob is never duplicated.
const keyFor=(bookId,letterId)=>JSON.stringify([bookId,letterId]);
const rawLinks=r=>Array.isArray(r.letterLinks)?r.letterLinks:[];
// Only unlink confirmed deletions. A letter absent from an incomplete device/backup is not proof of deletion.
function permanentlyDeletedLink(k,journal=db){return window.LFTTrash.permanentLink(journal,k)}
function deletedLink(k,journal=db){return permanentlyDeletedLink(k,journal)||window.LFTTrash.hidden(journal,'book',k.bookId)||window.LFTTrash.hidden(journal,'letter',k.letterId)}
const linksOf=(r,journal=db)=>rawLinks(r).filter(k=>!deletedLink(k,journal));
async function pruneDeletedLinks(){
 await dbReady;
 const tx=database.transaction('audio','readwrite'),store=tx.objectStore('audio');
 const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});
 let count=0;
 try{const all=await reqResult(store.getAll());for(const r of all){const remaining=rawLinks(r).filter(k=>!permanentlyDeletedLink(k));if(remaining.length!==rawLinks(r).length){store.put({...r,letterLinks:remaining});count++}}}catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
 await done;if(count){voiceChanged();await load()}return count;
}
const linkMatches=(a,b)=>a.bookId===b.bookId&&a.letterId===b.letterId;
function listLetterTargets(){
 normalizeSync(db);
 const targets=db.books.flatMap(b=>currentLetters(b).map(l=>({bookId:b.sid,letterId:l.sid,bookName:b.name,title:l.title||t('Senza titolo','Untitled'),date:l.date})));
 return [...new Map(targets.map(x=>[keyFor(x.bookId,x.letterId),x])).values()];
}
function getTarget(link){return listLetterTargets().find(x=>linkMatches(x,link))}
function currentTarget(){if(document.getElementById('editor').hidden)return null;const b=db.books[book],l=b?.letters[edit];if(!l)return null;normalizeSync(db);return {bookId:b.sid,letterId:l.sid,bookName:b.name,title:l.title||t('Senza titolo','Untitled'),date:l.date}}
async function setLink(recordId,target,action,includeTranscript=false,qrUrl=undefined,qrProtected=undefined){
 if(action!=='remove'){
  if(!getTarget(target))throw Error(t('Lettera non più disponibile.','Letter no longer available.'));
  if(!await persist())throw Error(t('Salvataggio della lettera non riuscito.','Could not save letter.'));
  if(!(await activeAudio()).some(r=>r.id===recordId))throw Error(t('Questo audio non è attivo. Se è nel cestino, ripristinalo prima di collegarlo.','This recording is not active. If it is in Trash, restore it before linking.'));
 }
 await dbReady;
 const tx=database.transaction('audio','readwrite'),store=tx.objectStore('audio');
 const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});
 try{
  const fresh=await reqResult(store.get(recordId));if(!fresh)throw Error(t('Audio non disponibile.','Recording unavailable.'));
  const previous=linksOf(fresh).find(k=>linkMatches(k,target));let links=rawLinks(fresh).filter(k=>!permanentlyDeletedLink(k)&&!linkMatches(k,target));
  if(action!=='remove'){const next={bookId:target.bookId,letterId:target.letterId,includeTranscript:!!includeTranscript};const url=qrUrl===undefined?previous?.qrUrl:qrUrl;if(url){const clean=window.LFTVoiceQR?.clean(url);if(!clean)throw Error(t('Link cloud non valido.','Invalid cloud link.'));next.qrUrl=clean;next.qrProtected=qrProtected===undefined?!!previous?.qrProtected:!!qrProtected}links.push(next)}
  store.put(stampVoiceEdit({...fresh,letterLinks:links},fresh));
 }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
 await done;voiceChanged();
 if(action!=='remove'){
  const saved=(await activeAudio()).find(r=>r.id===recordId);
  if(!saved||!linksOf(saved).some(k=>linkMatches(k,target)))throw Error(t('Collegamento non visibile nella lettera. Verifica che il ricordo sia attivo.','Link not visible in the letter. Check that the recording is active.'));
 }
}
function targetText(k){const a=getTarget(k);return a?a.bookName+' · '+a.title+' · '+a.date:t('Lettera non presente su questo dispositivo','Letter not present on this device')}
function qrPanel(r,k){
 const box=node('div',null,'vmQRPanel'),eligible=!window.AndroidPrint||premium(),cloud=window.LFTVoiceQR?.clean(k.qrUrl)||'',protectedLink=!!k.qrProtected,url=protectedLink?window.LFTVoiceQR?.protectedURL(cloud):cloud;box.append(node('strong',t('QR nel PDF · Premium','QR in PDF · Premium')));
 if(!eligible){box.append(node('small',t('Disponibile con Premium.','Available with Premium.')));return box}
 if(window.AndroidDrive?.supportsVoiceQr?.()){box.append(node('small',t('I QR di tutti gli audio collegati vengono creati durante l’esportazione del diario. Collega Google Drive e scegli se proteggerli con password.','QR codes for all linked audio are created during diary export. Connect Google Drive and choose whether to password-protect them.')));return box}
 box.append(node('small',cloud?(protectedLink?t('QR protetto configurato.','Protected QR configured.'):t('Attenzione: QR senza password.','Warning: QR without password.')):t('Anteprima: esporta i file protetti del diario, carica il singolo file .lftaudio sul tuo cloud e incolla il suo link.','Preview: export the diary’s protected files, upload the individual .lftaudio file to your cloud and paste its link.')));
 function configure(protect){const input=prompt(protect?t('Incolla il link del file CIFRATO .lftaudio, non dell’audio originale.','Paste the ENCRYPTED .lftaudio file link, not the original audio.'):t('Incolla il link dell’audio originale.','Paste the original audio link.'),cloud&&protect===protectedLink?cloud:'');if(input===null)return;const next=window.LFTVoiceQR?.clean(input);if(!next){alert(t('Link cloud non valido.','Invalid cloud link.'));return}if(!confirm(protect?t('Confermi che hai caricato esclusivamente il file cifrato .lftaudio? La protezione dipende dal file cifrato, non dai permessi del link. Non condividere l’audio originale.','Confirm that you uploaded only the encrypted .lftaudio file. Protection depends on the encrypted file, not link permissions. Do not share the original audio.'):t('Senza password: chiunque abbia accesso al link potrebbe ascoltare l’audio. Continuare?','Without password: anyone with link access could listen. Continue?')))return;mutate(()=>setLink(r.id,k,'add',k.includeTranscript,next,protect))}
 const setup=btn(t('Configura QR protetto','Set up protected QR'),()=>configure(true)),plain=btn(t('QR senza password','QR without password'),()=>configure(false));setup.disabled=plain.disabled=busy||!getTarget(k);box.append(setup,plain);
 if(url){const qr=btn(t('Anteprima QR','Preview QR'),()=>{const old=box.querySelector('canvas');if(old){old.remove();return}const canvas=node('canvas');canvas.width=360;canvas.height=360;canvas.style.width='min(100%, 240px)';canvas.style.height='auto';try{window.LFTVoiceQR.render(canvas.getContext('2d'),url,0,0,360);box.append(canvas)}catch(e){fail(e)}}),remove=btn(t('Rimuovi QR','Remove QR'),()=>{if(confirm(t('Rimuovere il QR dai prossimi PDF? I codici già stampati restano validi finché il file cloud è accessibile.','Remove the QR from future PDFs? Already printed codes remain valid while the cloud file is accessible.')))mutate(()=>setLink(r.id,k,'add',k.includeTranscript,''))});qr.disabled=remove.disabled=busy;box.append(qr,remove)}return box
}
function letterLinkPanel(r){
 const box=node('div',null,'vmLinks');box.append(node('strong',t('Collegamenti alle lettere','Letter links')));
 const links=linksOf(r),targets=listLetterTargets();
 for(const k of links){
  const row=node('div',null,'vmLinkRow');row.append(node('small',targetText(k)));
  const opt=node('label'),check=node('input');check.type='checkbox';check.checked=k.includeTranscript;check.disabled=busy||!getTarget(k);opt.append(check,document.createTextNode(t('Includi trascrizione nel PDF','Include transcript in PDF')));check.onchange=()=>mutate(()=>setLink(r.id,k,'add',check.checked));
  const remove=btn(t('Scollega','Unlink'),()=>mutate(()=>setLink(r.id,k,'remove')));remove.disabled=busy;row.append(opt,qrPanel(r,k),remove);box.append(row)
 }
 if(letterMode){
  if(!links.length)return document.createDocumentFragment();
 }else{
  const options=targets.filter(x=>!links.some(k=>linkMatches(k,x)));
  if(options.length){
   const diary=node('select'),letter=node('select');diary.setAttribute('aria-label',t('Seleziona diario','Select diary'));letter.setAttribute('aria-label',t('Seleziona lettera','Select letter'));
   const unique=new Map(options.map(x=>[x.bookId,x.bookName]));diary.add(new Option(t('Seleziona diario','Select diary'),''));for(const [id,name] of unique)diary.add(new Option(name,id));
   const attach=btn(t('Collega ricordo vocale','Link voice memory'),()=>{const target=options.find(x=>keyFor(x.bookId,x.letterId)===letter.value);if(target)mutate(async()=>{await setLink(r.id,target,'add');status.textContent=t('Ricordo collegato.','Memory linked.')})});
   function fill(){letter.replaceChildren(new Option(t('Seleziona lettera','Select letter'),''));for(const x of options.filter(x=>x.bookId===diary.value))letter.add(new Option(x.date+' · '+x.title,keyFor(x.bookId,x.letterId)));attach.disabled=true;letter.disabled=busy||!diary.value}
   diary.disabled=busy;diary.onchange=fill;letter.onchange=()=>attach.disabled=busy||!letter.value;fill();box.append(diary,letter,attach)
  }else if(!targets.length)box.append(node('small',t('Crea e salva una lettera prima di collegarla.','Create and save a letter before linking.')));
 }
 return box;
}
style.textContent+='#vmDialog .vmQRPanel{background:#fffcf6;border:1px solid #d5d9ce;border-radius:9px;padding:10px;margin:8px 0}#vmDialog .vmQRPanel small{margin:6px 0;line-height:1.45}';
style.textContent+='#vmDialog .vmQuickLink{display:block;width:100%;margin:8px 0;background:#68765c;color:white}#vmDialog .vmQuickLink:disabled{background:#e8ebdf;color:#414b40}';
style.textContent+='#vmDialog .vmLinks,#vmLetterAudio{background:#e8ebdf;border:1px solid #d5d9ce;border-radius:12px;padding:12px;margin:12px 0;color:#414b40}#vmDialog .vmLinkRow,#vmLetterAudio article{border-top:1px solid #c9c8b9;padding:10px 0}#vmLetterAudio audio{width:100%;margin:8px 0}#vmLetterAudio button,.vmDiaryAudioButton{color:#414b40;background:#fffaf4;border:1px solid #c9c8b9;border-radius:10px}#vmLetterAudio small{display:block;color:#68765c}#vmLetterAudio p{white-space:pre-wrap;overflow-wrap:anywhere}#vmAudioTool{min-width:0}#compactTools #vmAudioTool:before{content:"♫";display:block;font-size:23px;line-height:24px;background:none;mask:none;width:auto;height:auto}@media print{#vmLetterAudio,.vmDiaryAudioButton,#vmAudioTool{display:none!important}}';
const audioTool=btn(t('Audio','Audio'),()=>chooseCurrentLetter());audioTool.id='vmAudioTool';document.getElementById('addPhotoTool').after(audioTool);
const editorPanel=node('section');editorPanel.id='vmLetterAudio';document.getElementById('photos').after(editorPanel);
async function chooseCurrentLetter(){
 try{
  if(document.getElementById('editor').hidden)return;
  if(document.activeElement?.isContentEditable)document.activeElement.blur();
  if(edit<0){if(!confirm(t('Salvare questa lettera prima di collegare un audio?','Save this letter before linking audio?')))return;autoSave()}
  if(!await flushSave())return;
  const target=currentTarget();if(!target)return;
  if(!await persist())return;await show(target);
 }catch(e){alert(e.message)}
}
function clearEditorURLs(){for(const url of editorURLs)URL.revokeObjectURL(url);editorURLs=[]}
async function refreshEditorLinks(){
 const token=++editorRenderToken;clearEditorURLs();editorPanel.replaceChildren();if(document.getElementById('editor').hidden)return;
 try{
  const target=currentTarget();if(!target){editorPanel.append(node('strong',t('Ricordi vocali','Voice memories')),btn(t('+ Collega audio','+ Link audio'),chooseCurrentLetter));return}
  await dbReady;const a=await activeAudio();if(token!==editorRenderToken||document.getElementById('editor').hidden)return;
  const linked=a.filter(r=>linksOf(r).some(k=>linkMatches(k,target)));editorPanel.append(node('strong',t('Ricordi vocali','Voice memories')+' ('+linked.length+')'),btn(t('+ Collega audio','+ Link audio'),chooseCurrentLetter));
  for(const r of linked){const card=node('article'),audio=node('audio');audio.controls=true;audio.preload='none';const url=URL.createObjectURL(r.blob);editorURLs.push(url);audio.src=url;card.append(node('strong',displayTitle(r)),node('small',formatDateTime(r.created)+' · '+secondsLabel(r.duration)),audio);
   if(r.transcript){const details=node('details');details.append(node('summary',t('Visualizza trascrizione','View transcript')),node('p',r.transcript));card.append(details)}
   const unlink=btn(t('Scollega dalla lettera','Unlink from letter'),async()=>{if(!confirm(t('Scollegare il ricordo? L’audio originale resterà nell’archivio.','Unlink this memory? The original audio will remain in the archive.')))return;unlink.disabled=true;try{await setLink(r.id,target,'remove');await refreshEditorLinks();refreshDiaryLinks()}catch(e){alert(e.message);unlink.disabled=false}});card.append(unlink);editorPanel.append(card)
  }
 }catch(e){if(token===editorRenderToken)editorPanel.append(node('small',t('Audio non disponibile: ','Audio unavailable: ')+e.message))}
}
let diaryRenderToken=0;
async function refreshDiaryLinks(){
 const token=++diaryRenderToken,container=document.getElementById('letters');for(const n of container.querySelectorAll('.vmDiaryAudioButton'))n.remove();const b=db.books[book];if(!b)return;
 try{normalizeSync(db);await dbReady;const a=await activeAudio();if(token!==diaryRenderToken||db.books[book]!==b)return;const sections=[...container.children];currentLetters(b).forEach((l,i)=>{const target={bookId:b.sid,letterId:l.sid,bookName:b.name,title:l.title||t('Senza titolo','Untitled'),date:l.date},count=a.filter(r=>linksOf(r).some(k=>linkMatches(k,target))).length;if(!count||!sections[i])return;const button=btn('♫ '+t('Ricordi vocali','Voice memories')+' ('+count+')',async()=>{await show(target)});button.className='vmDiaryAudioButton';button.addEventListener('click',e=>e.stopPropagation());sections[i].append(button)})}catch(e){console.warn('Voice links:',e)}
}
window.LFTVoiceLinks=Object.freeze({canExportQR:()=>premium(),pruneDeletedLinks,refreshEditor:refreshEditorLinks,refreshDiary:refreshDiaryLinks,async forLetter(bookId,letterId){await dbReady;const all=await activeAudio();return all.flatMap(r=>{const link=linksOf(r).find(k=>k.bookId===bookId&&k.letterId===letterId);return link?[{id:r.id,title:displayTitle(r),created:r.created,duration:r.duration,transcript:link.includeTranscript?r.transcript||'':'',qrProtected:!!link.qrProtected,qrUrl:isPremium()?(link.qrProtected?window.LFTVoiceQR?.protectedURL(link.qrUrl)||'':window.LFTVoiceQR?.clean(link.qrUrl)||''):'',filename:r.filename,blob:r.blob}]:[]})}});
new MutationObserver(()=>refreshEditorLinks()).observe(document.getElementById('editor'),{attributes:true,attributeFilter:['hidden']});
new MutationObserver(()=>refreshDiaryLinks()).observe(document.getElementById('letters'),{childList:true});

// Encrypted backup interface: binary audio is encoded only inside the encrypted payload.
function bytes64(bytes){let chunks=[];for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));return chunks.join('')}
function from64(text){if(typeof text!=='string'||text.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(text))throw Error('Invalid audio encoding');const raw=atob(text),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes}
async function voiceSnapshot(){
 if(busy)throw Error(t('Completa prima l’operazione audio in corso.','Finish the current audio operation first.'));
 await pruneDeletedLinks();await load();if(allRecords.some(r=>originalVoiceId(r.id)!==r.id)||trashEvents.some(e=>voiceTrashExpired(e)))await restoreVoiceSnapshot({folders:[],audio:[],usedTranscripts:[],trashEvents:[]});const tx=database.transaction(['audio','folders','prefs']);const [a,f,p,trash]=await Promise.all([reqResult(tx.objectStore('audio').getAll()),reqResult(tx.objectStore('folders').getAll()),reqResult(tx.objectStore('prefs').get('transcription')),reqResult(tx.objectStore('prefs').get('voiceTrash'))]);
 const audio=[];for(const entry of a){const {blob,...meta}=entry;if(!(blob instanceof Blob)||!blob.size)throw Error('Invalid stored audio');audio.push({...meta,mime:blob.type,base64:bytes64(new Uint8Array(await readVoiceBytes(blob)))})}
 return {version:1,folders:f.sort((a,b)=>a.id.localeCompare(b.id)),audio:audio.sort((a,b)=>a.id.localeCompare(b.id)),usedTranscripts:[...new Set(p?.ids||[])].sort(),trashEvents:mergeVoiceTrash(trash?.events,[])};
}
function validId(x){return typeof x==='string'&&x.length>0&&x.length<=512}
function validateVoiceSnapshot(x){
 if(!x||x.version!==1||!Array.isArray(x.folders)||!Array.isArray(x.audio)||!Array.isArray(x.usedTranscripts)||!x.usedTranscripts.every(validId))throw Error('Invalid voice backup');
 const folderIds=new Set(),audioIds=new Set();
 const f=x.folders.map(a=>{if(!a||!validId(a.id)||typeof a.name!=='string'||!a.name.trim()||folderIds.has(a.id)||a.id==='all')throw Error('Invalid voice folder');folderIds.add(a.id);if(a.updatedAt!==undefined&&(!Number.isSafeInteger(a.updatedAt)||a.updatedAt<0)||a.deleted!==undefined&&typeof a.deleted!=='boolean')throw Error('Invalid folder sync metadata');return {id:a.id,name:a.name,...(a.updatedAt!==undefined?{updatedAt:a.updatedAt}:{}),...(a.deleted!==undefined?{deleted:a.deleted}:{})}});
 const a=x.audio.map(a=>{if(!a||!validId(a.id)||audioIds.has(a.id)||typeof a.title!=='string'||typeof a.filename!=='string'||!Number.isFinite(a.created)||!Number.isFinite(a.duration)||a.duration<0||typeof a.mime!=='string'||(a.folderId!==undefined&&typeof a.folderId!=='string'))throw Error('Invalid voice recording');audioIds.add(a.id);for(const field of ['transcript','previousTranscript','transcriptModel','previousTranscriptModel'])if(a[field]!==undefined&&typeof a[field]!=='string')throw Error('Invalid transcript metadata');if(a.letterLinks!==undefined&&(!Array.isArray(a.letterLinks)||!a.letterLinks.every(k=>k&&validId(k.bookId)&&validId(k.letterId)&&typeof k.includeTranscript==='boolean'&&(k.qrProtected===undefined||typeof k.qrProtected==='boolean')&&(k.qrUrl===undefined||(typeof k.qrUrl==='string'&&!!window.LFTVoiceQR?.clean(k.qrUrl))))))throw Error('Invalid letter links');const {base64,mime, ...meta}=a;const bytes=from64(base64);if(!bytes.length)throw Error('Empty voice recording');return {...meta,folderId:folderIds.has(a.folderId)?a.folderId:'',blob:new Blob([bytes],{type:mime})}});
 return {folders:f,audio:a,usedTranscripts:x.usedTranscripts,trashEvents:validateVoiceTrash(x.trashEvents)};
}
// Older Android WebViews may lack Blob.arrayBuffer or close IndexedDB
// transactions between promise callbacks. Keep the file identity identical.
function readVoiceBytes(blob){
 if(typeof blob.arrayBuffer==='function')return Promise.resolve().then(()=>blob.arrayBuffer()).catch(()=>readWithFileReader(blob));
 return readWithFileReader(blob);
}
function readWithFileReader(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||Error('Cannot read audio'));reader.onabort=()=>reject(Error('Audio read cancelled'));reader.readAsArrayBuffer(blob)})}
const digestCache=new WeakMap();
async function digest(blob){
 if(digestCache.has(blob))return digestCache.get(blob);
 const work=(async()=>{const hash=await crypto.subtle.digest('SHA-256',await readVoiceBytes(blob));return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')})();
 digestCache.set(blob,work);try{return await work}catch(e){digestCache.delete(blob);throw e}
}
// An import-suffix ID is a legacy conflict copy, not a new recording.
const originalVoiceId=id=>{let root=id,prior;do{prior=root;root=root.replace(/-import-[a-f0-9]{24}(?:-\d+)?$/i,'')}while(root!==prior);return root||id};
const voiceTrashKey=(id,hash)=>JSON.stringify([id,hash]);
function validateVoiceTrash(events){
 if(events===undefined)return [];
 if(!Array.isArray(events))throw Error('Invalid voice trash metadata');
 return events.map(e=>{
  if(!e||!validId(e.id)||typeof e.hash!=='string'||!/^[a-f0-9]{64}$/.test(e.hash)||!Number.isSafeInteger(e.at)||e.at<1||!['trash','active'].includes(e.state))throw Error('Invalid voice trash event');
  return {id:e.id,hash:e.hash,at:e.at,state:e.state};
 });
}
function mergeVoiceTrash(a,b){
 const map=new Map();for(const e of [...validateVoiceTrash(a),...validateVoiceTrash(b)]){const k=voiceTrashKey(e.id,e.hash),old=map.get(k);if(!old||e.at>old.at||e.at===old.at&&e.state==='trash')map.set(k,e)}
 return [...map.values()].sort((a,b)=>voiceTrashKey(a.id,a.hash).localeCompare(voiceTrashKey(b.id,b.hash)));
}
const voiceTrashExpired=(e,now=Date.now())=>e.state==='trash'&&now>=e.at+window.LFTTrash.RETENTION;
async function voiceLife(a,events){
 const root=originalVoiceId(a.id),matches=events.filter(e=>e.id===root);
 if(!matches.length)return null;
 const hash=await digest(a.blob);return matches.find(e=>e.hash===hash)||null;
}
async function filterActiveAudio(audio,events){const out=[];for(const a of audio){const e=await voiceLife(a,events);if(e?.state!=='trash')out.push(a)}return out}
async function activeAudio(){await dbReady;const tx=database.transaction(['audio','prefs']);const [audio,trash]=await Promise.all([reqResult(tx.objectStore('audio').getAll()),reqResult(tx.objectStore('prefs').get('voiceTrash'))]);return filterActiveAudio(audio,mergeVoiceTrash(trash?.events,[]))}
async function changeVoiceTrash(recordId,state,expectedHash){
 await load();const r=allRecords.find(a=>a.id===recordId);
 if(!r)throw Error(t('Ricordo non disponibile.','Memory unavailable.'));
 const id=originalVoiceId(r.id),hash=await digest(r.blob);
 if(expectedHash&&expectedHash!==hash)throw Error('Recording changed');
 await commitVoiceTrash(id,hash,state);
 voiceChanged();await load();
 const verified=trashEvents.find(e=>e.id===id&&e.hash===hash);
 if(verified?.state!==state||records.some(a=>a.id===recordId)!==(state==='active'))throw Error(t('Stato del cestino non confermato.','Trash state could not be verified.'));
 refreshEditorLinks();refreshDiaryLinks();
}
async function changeVoiceTrashBatch(ids){
 await load();const active=new Map(records.map(a=>[a.id,a])),targets=[];
 for(const id of new Set(ids)){const r=active.get(id);if(!r)throw Error(t('Un audio selezionato non è più disponibile.','A selected recording is no longer available.'));targets.push({id:originalVoiceId(r.id),hash:await digest(r.blob),state:'trash'})}
 if(!targets.length)return;await commitVoiceTrashEvents(targets);voiceChanged();await load();
 if(targets.some(({id,hash})=>!trashEvents.some(e=>e.id===id&&e.hash===hash&&e.state==='trash'))||ids.some(id=>records.some(a=>a.id===id)))throw Error(t('Non tutti gli audio risultano nel cestino.','Not all recordings are confirmed in Trash.'));
 refreshEditorLinks();refreshDiaryLinks();
}
function commitVoiceTrash(id,hash,state){return commitVoiceTrashEvents([{id,hash,state}])}
function commitVoiceTrashEvents(targets){
 return new Promise((resolve,reject)=>{
  const tx=database.transaction(['prefs'],'readwrite'),prefs=tx.objectStore('prefs');
  let failure=null;
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(failure||tx.error||Error('Transaction aborted'));
  tx.onerror=()=>{failure=failure||tx.error||Error('Trash storage failed')};
  const request=prefs.get('voiceTrash');
  // Issue the write directly in the IndexedDB success callback, without an
  // await between reading and writing the same transaction.
  request.onsuccess=()=>{
   try{
    let events=mergeVoiceTrash(request.result?.events,[]);
    const unique=new Map(targets.map(e=>[voiceTrashKey(e.id,e.hash),e]));
    const changes=[];for(const {id,hash,state} of unique.values()){
     const prior=events.find(e=>e.id===id&&e.hash===hash);
     if(state==='active'&&(!prior||prior.state!=='trash'||voiceTrashExpired(prior)))throw Error(t('Ricordo non più recuperabile dal cestino.','Memory is no longer recoverable from Trash.'));
     changes.push({id,hash,state,at:Math.max(Date.now(),(prior?.at||0)+1)});
    }
    prefs.put({id:'voiceTrash',events:mergeVoiceTrash(events,changes)});
   }catch(e){failure=e;try{tx.abort()}catch{reject(e)}}
  };
  request.onerror=()=>{failure=request.error||Error('Cannot read trash metadata')};
 });
}
async function listVoiceTrash(){
 await load();
 if(trashEvents.some(e=>voiceTrashExpired(e))){await restoreVoiceSnapshot({folders:[],audio:[],usedTranscripts:[],trashEvents:[]});await load()}
 const result=[],seen=new Set();for(const a of allRecords){const e=await voiceLife(a,trashEvents);if(e?.state!=='trash'||voiceTrashExpired(e))continue;const k=voiceTrashKey(e.id,e.hash);if(seen.has(k))continue;seen.add(k);result.push({id:a.id,hash:e.hash,title:displayTitle(a),at:e.at})}return result;
}
window.LFTVoiceTrash=Object.freeze({list:listVoiceTrash,restore:(id,hash)=>changeVoiceTrash(id,'active',hash)});
const folderStamp=f=>Number.isSafeInteger(f?.updatedAt)&&f.updatedAt>=0?f.updatedAt:0;
function mergeFolder(a,b){
 if(!a)return b;if(!b)return a;
 const diff=folderStamp(b)-folderStamp(a);if(diff)return diff>0?b:a;
 if(!!a.deleted!==!!b.deleted)return b.deleted?b:a;
 return JSON.stringify(a)<JSON.stringify(b)?b:a;
}
const groupsOfFields={title:['title','autoTitle'],folder:['folderId'],transcript:['transcript','autoTranscribed','transcriptModel','previousTranscript','previousTranscriptModel']};
const valueOf=(a,fields)=>JSON.stringify(fields.map(k=>a[k]??null));
const stamp=(a,k)=>Number.isSafeInteger(a.syncFields?.[k])&&a.syncFields[k]>=0?a.syncFields[k]:0;
const linkKey=k=>JSON.stringify([k.bookId,k.letterId]);
const safeLinkClock=a=>Array.isArray(a.syncLinkChanges)?a.syncLinkChanges.filter(k=>k&&typeof k.key==='string'&&Number.isSafeInteger(k.at)&&k.at>0&&typeof k.removed==='boolean'):[];
function stampVoiceEdit(next,old){
 if(!old)return next;
 const out={...next,syncFields:{...old.syncFields}},now=Date.now();
 for(const [k,fields] of Object.entries(groupsOfFields))if(valueOf(next,fields)!==valueOf(old,fields))out.syncFields[k]=Math.max(now,stamp(old,k)+1);
 const before=new Map(rawLinks(old).map(k=>[linkKey(k),k])),after=new Map(rawLinks(next).map(k=>[linkKey(k),k])),changes=new Map(safeLinkClock(old).map(k=>[k.key,k]));
 for(const k of new Set([...before.keys(),...after.keys()]))if(JSON.stringify(before.get(k))!==JSON.stringify(after.get(k)))changes.set(k,{key:k,at:Math.max(now,(changes.get(k)?.at||0)+1),removed:!after.has(k)});
 out.syncLinkChanges=[...changes.values()].sort((a,b)=>a.key.localeCompare(b.key));
 return out;
}
function stableMeta(a){const {blob,...meta}=a;return JSON.stringify(Object.fromEntries(Object.keys(meta).sort().map(k=>[k,meta[k]])))}
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function mergeSameVoice(items,id,journal){
 // Choose one file and combine metadata. Explicit newer edits win; legacy metadata
 // favors user-supplied values. Keep all distinct transcript texts for comparison.
 const ordered=[...items].sort((a,b)=>cmp(stableMeta(a),stableMeta(b))||cmp(a.blob.type,b.blob.type));
 const out={...ordered[ordered.length-1],id},clocks={};
 const legacy={title:a=>a.autoTitle===false?2:a.title?1:0,folder:a=>a.folderId?1:0,transcript:a=>a.transcript?1:0};
 for(const [k,fields] of Object.entries(groupsOfFields)){
  const winner=[...ordered].sort((a,b)=>stamp(a,k)-stamp(b,k)||legacy[k](a)-legacy[k](b)||cmp(valueOf(a,fields),valueOf(b,fields))).pop();
  for(const field of fields){if(winner[field]===undefined)delete out[field];else out[field]=winner[field]}
  if(stamp(winner,k))clocks[k]=stamp(winner,k);
 }
 if(Object.keys(clocks).length)out.syncFields=clocks;else delete out.syncFields;
 const versions=new Map(),linkClocks=new Map();
 function consider(key,link,at,removed){
  const old=versions.get(key),v={link,at,removed};
  // Removal wins a tie, explicit link edits beat legacy values.
  if(!old||at>old.at||at===old.at&&(Number(removed)>Number(old.removed)||removed===old.removed&&cmp(JSON.stringify(link||null),JSON.stringify(old.link||null))>0))versions.set(key,v);
 }
 for(const a of ordered){
  const links=new Map(rawLinks(a).filter(k=>!permanentlyDeletedLink(k,journal)).map(k=>[linkKey(k),k]));
  for(const [key,link] of links)consider(key,link,0,false);
  for(const clock of safeLinkClock(a)){
   if(clock.removed||links.has(clock.key))consider(clock.key,links.get(clock.key),clock.at,clock.removed);
  }
 }
 out.letterLinks=[];
 for(const [key,v] of [...versions].sort((a,b)=>cmp(a[0],b[0]))){
  if(v.at)linkClocks.set(key,{key,at:v.at,removed:v.removed});
  if(!v.removed&&v.link&&!permanentlyDeletedLink(v.link,journal))out.letterLinks.push(v.link);
 }
 if(linkClocks.size)out.syncLinkChanges=[...linkClocks.values()];else delete out.syncLinkChanges;
 const history=new Set();
 for(const a of ordered){for(const x of [a.transcript,a.previousTranscript,...(Array.isArray(a.syncTranscriptHistory)?a.syncTranscriptHistory:[])])if(typeof x==='string'&&x.trim()&&x!==out.transcript&&x!==out.previousTranscript)history.add(x)}
 if(history.size)out.syncTranscriptHistory=[...history].sort();else delete out.syncTranscriptHistory;
 return out;
}
async function combineVoiceRecords(local,incoming,journal){
 const roots=new Map(),aliases=new Map(),result=new Map();
 for(const a of [...local,...incoming]){const root=originalVoiceId(a.id);if(!roots.has(root))roots.set(root,[]);roots.get(root).push(a)}
 for(const [root,items] of roots){
  if(items.length===1&&items[0].id===root){const a=items[0];result.set(root,a);aliases.set(a.id,root);continue}
  const files=new Map(),hashCache=new Map();
  for(const a of items){let hash=hashCache.get(a.blob);if(!hash){hash=await digest(a.blob);hashCache.set(a.blob,hash)}if(!files.has(hash))files.set(hash,[]);files.get(hash).push(a)}
  const hashes=[...files.keys()].sort();
  // Same original identity + identical bytes are required. Different bytes survive.
  for(let i=0;i<hashes.length;i++){
   const hash=hashes[i],group=files.get(hash),id=i===0?root:root+'-import-'+hash.slice(0,24);
   const merged=mergeSameVoice(group,id,journal);result.set(id,merged);
   for(const a of group)aliases.set(a.id,id);
  }
 }
 return {result,aliases};
}
async function restoreVoiceSnapshot(prepared,comparisonJournal=db){
 if(busy)throw Error(t('Completa prima l’operazione audio in corso.','Finish the current audio operation first.'));
 busy=true;
 try{
  await load();
  const existingFolders=new Map(allFolders.map(f=>[f.id,f])),folderMap=new Map(),addFolders=[];
  for(const f of prepared.folders){
   const prior=existingFolders.get(f.id),winner=mergeFolder(prior,f);folderMap.set(f.id,f.id);
   if(!prior||JSON.stringify(prior)!==JSON.stringify(winner)){existingFolders.set(f.id,winner);addFolders.push(winner)}
  }
  const existingAudio=new Map(allRecords.map(a=>[a.id,a]));
  const mergedTrash=mergeVoiceTrash(trashEvents,prepared.trashEvents);
  const trashChanged=JSON.stringify(mergedTrash)!==JSON.stringify(trashEvents);
  const incomingAudio=prepared.audio.map(a=>({...a,folderId:folderMap.get(a.folderId)||''}));
  const {result:merged,aliases}=await combineVoiceRecords(allRecords,incomingAudio,comparisonJournal);
  for(const [id,a] of merged){const life=await voiceLife(a,mergedTrash);if(life&&voiceTrashExpired(life))merged.delete(id)}
  const removeIds=[...existingAudio.keys()].filter(id=>!merged.has(id));
  const updates=[];let addedAudio=0;
  for(const [id,a] of merged){const old=existingAudio.get(id);if(!old){addedAudio++;updates.push(a)}else if(stableMeta(old)!==stableMeta(a)||old.blob.type!==a.blob.type||old.blob.size!==a.blob.size||await digest(old.blob)!==await digest(a.blob))updates.push(a)}
  const ids=[...new Set([...usedTranscripts,...prepared.usedTranscripts].map(id=>aliases.get(id)||id))].sort();
  const usageChanged=JSON.stringify(ids)!==JSON.stringify([...new Set(usedTranscripts)].sort());
  const tx=database.transaction(['audio','folders','prefs'],'readwrite');
  const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transaction aborted'));tx.onerror=()=>reject(tx.error)});
  try{for(const f of addFolders)tx.objectStore('folders').put(f);for(const id of removeIds)tx.objectStore('audio').delete(id);for(const a of updates)tx.objectStore('audio').put(a);tx.objectStore('prefs').put({id:'transcription',ids});tx.objectStore('prefs').put({id:'voiceTrash',events:mergedTrash})}catch(e){tx.abort();await done.catch(()=>{});throw e}
  await done;const changed=updates.length>0||removeIds.length>0||addFolders.length>0||usageChanged||trashChanged;if(changed)voiceChanged();return {audio:prepared.audio.length,addedAudio,addedFolders:addFolders.length,mergedDuplicates:removeIds.length,changed};
 }finally{busy=false}
}
window.LFTVoiceBackup=Object.freeze({snapshot:voiceSnapshot,validate:validateVoiceSnapshot,restore:restoreVoiceSnapshot,revision:()=>voiceRevision,isBusy:()=>busy||dialog.open||!!sharedDialog?.open});
// Android Sharesheet import. The source file is never sent over the network by this workflow.
let sharedDialog=null,sharedOpening=false;
if(window.AndroidSharedAudio){
 const bridge=window.AndroidSharedAudio;
 const sd=sharedDialog=node('dialog');sd.id='vmSharedAudio';sd.style.cssText='max-width:min(92vw,460px);width:100%;max-height:85dvh;overflow:auto;background:#fffcf6;color:#414b40;border:1px solid #c9c8b9;border-radius:16px;padding:20px;box-sizing:border-box';
 const heading=node('h2'),description=node('p'),nameLabel=node('label'),nameText=node('span'),name=node('input'),folderLabel=node('label'),folderText=node('span'),folder=node('select'),newFolderButton=btn('',createSharedFolder),player=node('audio'),hint=node('p'),save=btn('',saveShared),cancel=btn('',()=>sd.close());
 name.type='text';name.maxLength=180;name.style.width='100%';folder.style.width='100%';player.controls=true;player.preload='metadata';player.style.width='100%';hint.setAttribute('role','status');nameLabel.append(nameText,name);folderLabel.append(folderText,folder);sd.append(heading,description,player,nameLabel,folderLabel,newFolderButton,hint,save,cancel);document.body.append(sd);
 let item=null,blob=null,url='',duration=0,working=false;
 function labels(){heading.textContent=t('Salva ricordo vocale','Save voice memory');description.textContent=t('Scegli dove conservare l’audio condiviso.','Choose where to keep the shared audio.');nameText.textContent=t('Titolo','Title');folderText.textContent=t('Cartella','Folder');newFolderButton.textContent=t('+ Nuova cartella','+ New folder');save.textContent=t('Salva ricordo','Save memory');cancel.textContent=t('Annulla','Cancel')}
 function controls(){const limit=!premium()&&(records.length>=max||duration>limitSeconds+.2);save.disabled=working||!blob||!duration||limit;cancel.disabled=working;name.disabled=folder.disabled=newFolderButton.disabled=working||!blob;if(!working&&blob){hint.textContent=records.length>=max&&!premium()?t('Hai raggiunto il limite di 5 ricordi gratuiti.','You reached the limit of 5 free memories.'):limit?t('Limite gratuito: 2 minuti per audio.','Free limit: 2 minutes per audio.'):t('Durata: ','Duration: ')+secondsLabel(duration)}}
 function cleanup(){if(url)URL.revokeObjectURL(url);url='';player.pause();player.removeAttribute('src');player.load();if(item)bridge.discard(item.id);item=null;blob=null;duration=0;working=false;sharedOpening=false}
 sd.addEventListener('cancel',e=>{if(working)e.preventDefault()});sd.addEventListener('close',()=>{cleanup();if(dialog.open&&!busy){drawFolders();}});
 async function createSharedFolder(){if(working)return;const value=prompt(t('Nome della nuova cartella','New folder name'))?.trim();if(!value)return;if(!uniqueName(value)){hint.textContent=t('Esiste già una cartella con questo nome.','A folder with this name already exists.');return}working=true;controls();try{const id=uid();await folderWrite('put',{id,name:value});await load();folderOptions(folder,id)}catch(e){hint.textContent=e.message}finally{working=false;controls()}}
 async function readShared(meta){const parts=[];for(let off=0;off<meta.size;){const n=Math.min(196608,meta.size-off),raw=bridge.read(meta.id,off,n);if(!raw)throw Error(t('Impossibile leggere l’audio condiviso.','Cannot read the shared audio.'));const decoded=atob(raw);if(decoded.length!==n)throw Error('Incomplete audio');const bytes=new Uint8Array(n);for(let i=0;i<n;i++)bytes[i]=decoded.charCodeAt(i);parts.push(bytes);off+=n;if(parts.length%8===0)await new Promise(resolve=>setTimeout(resolve,0))}return new Blob(parts,{type:meta.mime})}
 async function checkShare(){
  if(sharedOpening||sd.open||busy||document.hidden||[...document.querySelectorAll('dialog[open]')].some(d=>d!==dialog)||window.LFTDictation?.active()||typeof syncBusy!=='undefined'&&syncBusy||typeof mergeBusy!=='undefined'&&mergeBusy||typeof driveSending!=='undefined'&&driveSending)return;
  let meta;try{const raw=bridge.pending();if(!raw)return;meta=JSON.parse(raw);if(!meta.id||!Number.isInteger(meta.size)||meta.size<1||meta.size>64*1024*1024||!/^audio\/[a-z0-9.+-]+$/i.test(meta.mime))return}catch{return}
  sharedOpening=true;item=meta;working=true;labels();hint.textContent=t('Preparazione audio…','Preparing audio…');controls();
  try{if(dialog.open)for(const audio of dialog.querySelectorAll('audio'))audio.pause();sd.showModal();await load();folderOptions(folder,currentFolder==='all'?'':currentFolder);name.value=String(meta.name||t('Ricordo vocale','Voice memory')).replace(/\.[^.]+$/,'').slice(0,180);blob=await readShared(meta);duration=await getDuration(blob);url=URL.createObjectURL(blob);player.src=url}
  catch(e){blob=null;duration=0;hint.textContent=t('Importazione non riuscita: ','Import failed: ')+e.message;if(!sd.open)cleanup()}
  finally{working=false;controls()}
 }
 async function saveShared(){if(working||!item||!blob||!duration)return;working=true;controls();hint.textContent=t('Salvataggio…','Saving…');let done=false;try{
  await load();if(!premium()&&(records.length>=max||duration>limitSeconds+.2))throw Error(t('Limite gratuito raggiunto.','Free limit reached.'));
  const folderId=folders.some(f=>f.id===folder.value)?folder.value:'',title=name.value.trim()||t('Ricordo vocale','Voice memory')+' '+formatDateTime(Date.now()),id=item.id;
  const entry={id,folderId,created:Date.now(),title,autoTitle:!name.value.trim(),duration,blob,filename:item.name||('voice-'+id)};
  await write('put',entry);done=true;await load();currentFolder=folderId;status.textContent=t('Ricordo salvato sul dispositivo.','Memory saved on this device.');sd.close();if(dialog.open){draw();listTitle.scrollIntoView({block:'nearest'});}else await show();
 }catch(e){if(done){sd.close();alert(t('Audio salvato. Riapri i ricordi vocali per ascoltarlo.','Audio saved. Reopen voice memories to listen.'))}else hint.textContent=t('Salvataggio non riuscito: ','Save failed: ')+e.message}finally{working=false;if(sd.open){const message=hint.textContent;controls();hint.textContent=message}}}
 window.LFTSharedAudioReady=()=>{checkShare().catch(console.warn)};
 window.LFTSharedAudioBack=()=>{if(!sd.open)return false;if(!working)sd.close();return true};
 // Cold start and return from device authentication, without storing the original URI in JS.
 setInterval(()=>{checkShare().catch(console.warn)},1500);checkShare().catch(console.warn);
}
async function show(target=null){if(dialog.open||busy)return false;resetBulk();expandedVoiceId=null;folderChooser.open=false;voiceSearch.value='';letterMode=target;if(target)currentFolder='all';dialog.showModal();dialog.scrollTop=0;busy=true;draw();let loaded=false;try{await pruneDeletedLinks();await load();loaded=true}catch(e){fail(e)}finally{busy=false;draw()}return loaded&&dialog.open}
window.LFTMemoryIndex=Object.freeze({
 async list(){const all=await activeAudio();return all.map(r=>({id:r.id,title:displayTitle(r),created:r.created,transcript:r.transcript||''}))},
 async open(id){if(busy)return false;currentFolder='all';if(!await show())return false;const card=[...list.querySelectorAll('article')].find(el=>el.dataset.voiceId===id);if(!card){dialog.close();return false}card.style.outline='2px solid #697c57';card.scrollIntoView({block:'center',behavior:'smooth'});return true},
 back(){if(!dialog.open)return false;if(!bulkBusy)dialog.close();return true}
});
dialog.addEventListener('cancel',e=>{if(bulkBusy)e.preventDefault()});
dialog.addEventListener('close',()=>{resetBulk();expandedVoiceId=null;letterMode=null;if(recorder?.state==='recording')recorder.stop();clearURLs();refreshEditorLinks();refreshDiaryLinks()});
let lastUILanguage=document.documentElement.lang;new MutationObserver(()=>{if(lastUILanguage===document.documentElement.lang)return;lastUILanguage=document.documentElement.lang;status.textContent='';for(const [id,message] of transcriptionMessages)if(message!=='saved')transcriptionMessages.delete(id);if(!busy)draw();refreshEditorLinks();refreshDiaryLinks()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
draw();
})();