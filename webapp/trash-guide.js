/* Journal lifecycle and in-app guide. No network or storage outside the existing encrypted journal. */
(()=>{
'use strict';
const DAY=86400000, RETENTION=30*DAY;
const clone=x=>JSON.parse(JSON.stringify(x));
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const key=(kind,id)=>JSON.stringify([kind,id]);
const validId=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const isLetter=l=>l&&validId(l.sid)&&typeof l.date==='string'&&Array.isArray(l.photos)&&typeof l.rev==='string'&&Array.isArray(l.parents);
const isBook=b=>b&&validId(b.sid)&&typeof b.name==='string'&&Array.isArray(b.letters)&&b.letters.every(isLetter);
function validEvents(events){
 if(events===undefined)return [];
 if(!Array.isArray(events))throw Error('Invalid trash metadata');
 return events.map(e=>{
  if(!e||!['book','letter'].includes(e.kind)||!validId(e.id)||!Number.isSafeInteger(e.at)||e.at<1||!['trash','active'].includes(e.state)||(e.kind==='letter'&&!validId(e.bookId)))throw Error('Invalid trash entry');
  if(e.data!==undefined&&e.state==='trash'&&(e.kind==='book'?(!isBook(e.data)||e.data.sid!==e.id):(!Array.isArray(e.data)||!e.data.every(l=>isLetter(l)&&l.sid===e.id))))throw Error('Invalid trash contents');
  const v={kind:e.kind,id:e.id,at:e.at,state:e.state};if(e.kind==='letter')v.bookId=e.bookId;if(e.state==='trash'&&e.data!==undefined)v.data=e.data;return v;
 });
}
function mergeLetters(a,b){
 if(typeof combineLetterRevisions==='function')return combineLetterRevisions([...a,...b]).sort((a,b)=>cmp(a.sid,b.sid)||cmp(a.rev,b.rev));
 const map=new Map();for(const l of [...a,...b]){const k=l.sid+':'+l.rev;const old=map.get(k);if(!old||cmp(JSON.stringify(old),JSON.stringify(l))<0)map.set(k,l)}
 const all=[...map.values()];return all.filter(l=>!all.some(x=>x.sid===l.sid&&x.rev!==l.rev&&x.parents.includes(l.rev))).sort((a,b)=>cmp(a.sid,b.sid)||cmp(a.rev,b.rev));
}
function mergeBooks(a,b){
 if(!a)return clone(b);if(!b)return clone(a);
 const choose=(b.coverUpdated||0)>(a.coverUpdated||0)||((b.coverUpdated||0)===(a.coverUpdated||0)&&cmp(JSON.stringify({...a,letters:[]}),JSON.stringify({...b,letters:[]}))<0)?b:a;
 return {...clone(choose),letters:mergeLetters(a.letters,b.letters)};
}
function mergeData(a,b,kind){
 if(a===undefined)return b===undefined?undefined:clone(b);
 if(b===undefined)return clone(a);
 return kind==='book'?mergeBooks(a,b):mergeLetters(a,b);
}
function mergeEvents(a,b){
 const m=new Map();for(const e of [...validEvents(a),...validEvents(b)]){
  const k=key(e.kind,e.id),old=m.get(k);
  if(!old||e.at>old.at||(e.at===old.at&&e.state==='trash'&&old.state!=='trash')){const next=clone(e);if(old?.state==='trash'&&e.state==='trash'){const data=mergeData(old.data,e.data,e.kind);if(data!==undefined)next.data=data}m.set(k,next)}
  else if(old.state==='trash'&&e.state==='trash'){const data=mergeData(old.data,e.data,e.kind);if(data!==undefined)old.data=data}
 }
 return [...m.values()].sort((a,b)=>cmp(key(a.kind,a.id),key(b.kind,b.id)));
}
function eventFor(d,kind,id){return (d.trashEvents||[]).find(e=>e.kind===kind&&e.id===id)}
function hidden(d,kind,id){return eventFor(d,kind,id)?.state==='trash'}
function expired(e,now=Date.now()){return e.state==='trash'&&now>=e.at+RETENTION}
function normalize(d){d.trashEvents=mergeEvents(d.trashEvents,[]);return d}
function project(d,now=Date.now()){
 if(typeof applyRevisionDeletions==='function')applyRevisionDeletions(d);
 normalize(d);
 // A deletion is an explicit lifecycle operation, not the absence of an item.
 // Preserve concurrently edited versions in the trash instead of resurrecting them.
 for(const e of d.trashEvents.filter(e=>e.kind==='book'&&e.state==='trash')){
  const index=d.books.findIndex(b=>b.sid===e.id),b=index>=0?d.books[index]:null;
  if(expired(e,now))delete e.data;else if(b)e.data=mergeData(e.data,b,'book');
  if(index>=0)d.books.splice(index,1);
 }
 for(const e of d.trashEvents.filter(e=>e.kind==='letter'&&e.state==='trash')){
  const b=d.books.find(b=>b.sid===e.bookId)||eventFor(d,'book',e.bookId)?.data;
  const found=b?.letters.filter(l=>l.sid===e.id)||[];
  if(expired(e,now))delete e.data;else if(found.length)e.data=mergeData(e.data,found,'letter');
  if(b)b.letters=b.letters.filter(l=>l.sid!==e.id);
 }
 if(typeof applyRevisionDeletions==='function')applyRevisionDeletions(d);
 return d;
}
function change(d,kind,id,bookId,state,data,now=Date.now()){
 normalize(d);const old=eventFor(d,kind,id),at=Math.max(now,(old?.at||0)+1);
 const e={kind,id,at,state};if(kind==='letter')e.bookId=bookId;if(state==='trash'&&data!==undefined)e.data=clone(data);
 d.trashEvents=mergeEvents(d.trashEvents,[e]);return e;
}
function removeBook(d,b,now=Date.now()){change(d,'book',b.sid,null,'trash',b,now);return project(d,now)}
function removeLetter(d,b,l,now=Date.now()){const all=b.letters.filter(x=>x.sid===l.sid);change(d,'letter',l.sid,b.sid,'trash',all,now);return project(d,now)}
function restore(d,kind,id,now=Date.now()){
 const e=eventFor(d,kind,id);if(!e||e.state!=='trash'||expired(e,now)||!e.data)throw Error('Trash entry no longer available');
 if(kind==='book'){const i=d.books.findIndex(b=>b.sid===id);if(i<0)d.books.push(clone(e.data));else d.books[i]=mergeBooks(d.books[i],e.data)}
 else{const b=d.books.find(b=>b.sid===e.bookId);if(!b)throw Error(en?'Restore the original diary first.':'Ripristina prima il diario originale.');b.letters=mergeLetters(b.letters,clone(e.data))}
 change(d,kind,id,e.bookId,'active',undefined,now);return project(d,now);
}
function permanentLink(d,k,now=Date.now()){
 const bookEvent=eventFor(d,'book',k.bookId),letterEvent=eventFor(d,'letter',k.letterId);
 if((bookEvent&&expired(bookEvent,now))||(letterEvent&&expired(letterEvent,now)))return true;
 if(d.deletedBooks?.includes(k.bookId))return true;
 if(bookEvent?.state==='trash'||letterEvent?.state==='trash')return false;
 const old=d.deletedLetters?.[k.letterId];
 return Array.isArray(old)&&old.length>0&&!d.books.some(b=>b.sid===k.bookId&&b.letters.some(l=>l.sid===k.letterId));
}
const it=[
 ['Inizia da un diario','Tocca Nuovo diario, scegli titolo, dedica, copertina e colore. Apri il diario e crea una lettera. Tocca la copertina o il pulsante Modifica copertina per cambiarla. Tieni premuto un diario o una lettera per spostarlo nel cestino.'],
 ['Scrivi e personalizza','Usa Penna per scrivere a mano, Gomma per cancellare e Testo per digitare. Le due righe degli strumenti restano in alto mentre scorri la lettera. Seleziona un tratto o trascina per selezionare un gruppo; puoi anche selezionare tutta la scrittura a mano. Per spostare o modificare un blocco digitato usa Testo. In modalità Scorri testo e immagini non si spostano. Durante la digitazione usa la maniglia con le quattro frecce per spostare il riquadro senza uscire dalla tastiera. Aggiungi pagine, cambia carta, inserisci foto con Foto. Attiva Modifica foto per spostarle, ridimensionarle o ruotarle con due dita. Usa Emoji per inserire simboli nel testo.'],
 ['Salvataggio e protezione','Le modifiche vengono salvate automaticamente: attendi la conferma Salvato prima di uscire. In Impostazioni → Protezione puoi usare il blocco schermo sicuro del dispositivo su Android. Conserva comunque un backup separato.'],
 ['Dettatura e trascrizione','Dettatura trasforma la voce in testo nella lettera (il servizio di riconoscimento del dispositivo può usare Internet). Ricordi vocali → Trascrizione usa Whisper sul dispositivo; Base è più leggero, Small è più preciso ma richiede più memoria. Il primo utilizzo scarica il modello. Rivedi sempre il testo.'],
 ['Ricordi vocali','Registra o importa un audio, anche condividendolo da WhatsApp su Android. Crea cartelle, rinomina e sposta i ricordi. Tocca Seleziona audio, scegli più ricordi oppure Seleziona tutti nella cartella corrente, poi Sposta nel cestino. Per selezionare tutti gli audio dell’archivio, apri Tutti i ricordi. Nella scheda Lettere scegli il diario e la lettera da collegare; lo stesso audio può appartenere a più lettere. Scollegare non cancella la registrazione.'],
 ['PDF, QR e ZIP','Nel diario scegli PDF del diario. Con Premium e Google Drive collegato puoi aggiungere QR agli audio collegati, con o senza password. Un QR senza password è accessibile a chiunque abbia il link; la copia protetta richiede la password. Conserva gli originali: un QR dipende dal file cloud e dal servizio. Lo ZIP contiene il PDF e gli audio originali, non è cifrato.'],
 ['Backup e recupero','Nelle impostazioni puoi esportare un backup locale cifrato o salvare un backup completo su Google Drive. Conserva una copia separata. Usa almeno 12 caratteri per la password. Il recupero facoltativo tramite Google vale per le copie create dopo l’attivazione; i backup più vecchi senza recupero richiedono la password originale. Il recupero del backup è separato dal recupero QR: se l’hai attivato durante l’esportazione, scegli Impostazioni → Recupera password QR, seleziona la copia e imposta una nuova password. Lo stesso QR rimane valido. Le copie già scaricate possono ancora essere aperte con la vecchia password. Il ripristino sostituisce i diari locali: salva prima eventuali ricordi non sincronizzati.'],
 ['Sincronizzazione e password','Collega lo stesso account Google e usa la stessa password su ogni dispositivo. La sincronizzazione automatica avviene circa ogni 2 minuti con l’app aperta; puoi premere Sincronizza adesso. Dopo un salvataggio riuscito su Drive si conservano le ultime 5 copie di sincronizzazione completa per dispositivo; quelle eccedenti vanno nel cestino di Drive. Backup, vecchie copie del sistema precedente, PDF e QR non vengono eliminati da questa pulizia. Le modifiche a lettere diverse vengono integrate. Per la stessa lettera prevale l’ultima modifica salvata se entrambi gli orari sono noti e diversi, anche se ha meno pagine. Usa data e ora automatiche su tutti i dispositivi; evita di modificare contemporaneamente la stessa lettera offline. Se gli orari non sono disponibili o coincidono, possono restare versioni da controllare. In Controlla versioni puoi confrontare le copie e scegliere quale visualizzare nel diario e nel PDF. Le altre restano recuperabili in Versioni precedenti; puoi eliminare solo una copia archiviata con Elimina questa versione, senza cancellare quella attuale. Le eliminazioni si sincronizzano sui dispositivi aggiornati. Per cambiare password usa Cambia password backup e sincronizzazione; dopo il nuovo backup, sugli altri dispositivi usa Aggiorna password su questo dispositivo. Le copie precedenti restano cifrate con la protezione originale.'],
 ['Cestino','Diari, lettere e audio eliminati vengono spostati nel cestino per 30 giorni. Le eliminazioni e i ripristini si propagano tra dispositivi aggiornati. Ripristina prima il diario originale se vuoi recuperare una sua lettera. Le cancellazioni precedenti a questa funzione non sono recuperabili dal cestino. Le copie già esportate e i vecchi backup restano indipendenti.'],
 ['Gratis e Premium','Gratis: fino a 5 diari, lettere illimitate per diario, 5 audio da 2 minuti e 2 audio da trascrivere. Premium: rimuove questi limiti e abilita le esportazioni QR e ZIP; restano i limiti tecnici del dispositivo e dei file. Premium è un acquisto unico gestito da Google Play, senza abbonamento. In Impostazioni puoi ripristinare l’acquisto. I ricordi già salvati non vengono eliminati al raggiungimento dei limiti. Nelle versioni con pubblicità, il piano gratuito mostra un banner solo nella schermata principale dei diari. Premium è senza annunci. Quando disponibili, le Preferenze privacy pubblicitaria nelle impostazioni permettono di rivedere le scelte.']
];
const eng=[
 ['Start a diary','Tap New diary, choose a title, dedication, cover and color. Open it and create a letter. Tap the cover or the Edit cover button to change it. Long-press a diary or letter to move it to Trash.'],
 ['Write and personalize','Use Pen to write, Eraser to erase and Text to type. The toolbar stays at the top as you scroll. Select a stroke, drag to select a group, or select all handwriting. Use Text to move or edit a typed block. Scroll mode never moves text or images. While typing, drag the four-arrow handle to move the text block without leaving keyboard editing. Add pages, change paper, and insert pictures with Photo. Enable Edit photo to move them, or use two fingers to resize or rotate them. Use Emoji to insert symbols in text.'],
 ['Saving and protection','Changes save automatically: check for Saved before leaving. In Settings → Device lock you can use your secure Android screen lock. Keep a separate backup as well.'],
 ['Dictation and transcription','Dictation converts speech to letter text (your device’s speech service may use the Internet). Voice memories → Transcription runs Whisper on your device. Base is lighter; Small is more accurate but uses more memory. First use downloads the model. Always review the text.'],
 ['Voice memories','Record or import audio, including sharing from WhatsApp on Android. Create folders, rename and move recordings. Tap Select recordings, choose several or Select all in the current folder, then Move to Trash. Open All memories to select across the entire archive. In Letters, choose a diary and letter to link; one recording can belong to several letters. Unlinking does not delete the recording.'],
 ['PDF, QR and ZIP','Choose Diary PDF. With Premium and Google Drive connected, add QR codes to linked audio, with or without a password. Anyone with an unprotected link can listen. Protected copies require a password. Keep originals: QR codes depend on the cloud file and service. ZIP includes the PDF and original audio and is not encrypted.'],
 ['Backup and recovery','Export a local encrypted backup or save a complete Google Drive backup in settings. Keep a separate copy. Use at least 12 password characters. Optional Google recovery only applies to copies created after enabling it. Older copies without recovery need their original password. Backup recovery is separate from QR recovery: if enabled during export, open Settings → Recover QR password, select the copy and set a new password. The same QR remains valid. Previously downloaded copies can still be opened with the old password. Restore replaces local diaries: first save any unsynchronized memories.'],
 ['Sync and passwords','Use the same Google account and password on every device. Automatic sync runs about every 2 minutes while the app is open; Sync now is also available. After a successful Drive upload, only the five latest complete sync snapshots per device are kept; older ones go to Drive Trash. Backups, legacy sync copies, PDFs and QR exports are not removed by this cleanup. Edits to different letters merge. For the same letter, the most recent saved edit wins when both edit times are known and different, even if it has fewer pages. Use automatic date and time on all devices; avoid editing the same letter offline on two devices. If edit times are missing or equal, versions may remain for review. Review versions lets you compare copies and choose the version shown in the diary and PDF. Other copies remain recoverable in Version history; Delete this version removes only an archived copy, not the current letter. Deletions sync across updated devices. Change backup and sync password, then after the new backup completes use Update password on this device on your other devices. Earlier copies retain their original protection.'],
 ['Trash','Deleted diaries, letters and recordings stay in Trash for 30 days. Deletions and restores propagate among updated devices. Restore the original diary before restoring its letter. Deletions made before this feature cannot be recovered from Trash. Existing exported files and older backups are independent.'],
 ['Free and Premium','Free: up to 5 diaries, unlimited letters per diary, 5 recordings of 2 minutes and 2 recordings for transcription. Premium removes these plan limits and enables QR and ZIP export; device and file limits still apply. Premium is a one-time purchase managed by Google Play, not a subscription. You can restore the purchase in Settings. Existing memories are not deleted when limits are reached. In versions with advertising, the free plan shows a banner only on the main diary-library screen. Premium has no ads. When available, Advertising privacy choices in Settings lets you review your choices.']
];
const t=(a,b)=>en?b:a;
let modal=null,trashOpen=false,trashWorking=false;
function el(tag,txt){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n}
function showModal(title){
 if(modal?.open)return null;
 modal=el('dialog');modal.style.cssText='max-width:min(94vw,540px);width:100%;max-height:85dvh;overflow:auto;background:#fffcf6;color:#414b40;border:1px solid #c9c8b9;border-radius:16px;padding:18px;box-sizing:border-box';
 const head=el('div');head.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;position:sticky;top:0;background:#fffcf6;z-index:2';const h=el('h2',title),close=el('button',t('Chiudi','Close'));close.type='button';close.onclick=()=>{if(!trashWorking)modal.close()};modal.addEventListener('cancel',e=>{if(trashWorking)e.preventDefault()});head.append(h,close);const body=el('div');modal.append(head,body);document.body.append(modal);modal.addEventListener('close',()=>{trashOpen=false;modal.remove();modal=null},{once:true});modal.showModal();return body;
}
function guide(){const body=showModal(t('Guida all’utilizzo','User guide'));if(!body)return;body.append(el('p',t('Un piccolo aiuto per custodire i tuoi ricordi.','A little help keeping your memories safe.')));for(const [title,copy] of en?eng:it){const d=el('details'),s=el('summary',title),p=el('p',copy);d.style.cssText='border-top:1px solid #d5d9ce;padding:12px 0';s.style.cssText='font-weight:600;cursor:pointer';p.style.lineHeight='1.55';d.append(s,p);body.append(d)}}
async function showTrash(){
 if(syncBusy||driveSending||mergeBusy||diaryExportBusy||window.LFTRecovery?.active()){alert(t('Attendi la fine dell’operazione in corso.','Wait for the current operation to finish.'));return}
 if(!await flushSave())return;
 const body=showModal(t('Cestino','Trash'));if(!body)return;trashOpen=true;
 async function renderTrash(){
  if(!modal?.open)return;
  body.replaceChildren(el('p',t('I ricordi restano recuperabili per 30 giorni. I backup e le copie QR già salvate non vengono cancellati.','Memories can be recovered for 30 days. Existing backups and QR copies are not deleted.')));
  normalizeSync(db);const before=JSON.stringify(db);project(db);
  if(before!==JSON.stringify(db)&&!await persist()){db=JSON.parse(before);throw Error('Local save failed')}
  const entries=db.trashEvents.filter(e=>e.state==='trash'&&!expired(e)&&e.data);
  const audio=await window.LFTVoiceTrash.list();
  if(!entries.length&&!audio.length){body.append(el('p',t('Il cestino è vuoto.','Trash is empty.')));return}
  function row(title,description,fn){const box=el('section');box.style.cssText='border-top:1px solid #d5d9ce;padding:12px 0';const h=el('strong',title),p=el('p',description),b=el('button',t('Ripristina','Restore'));b.type='button';b.onclick=async()=>{if(trashWorking)return;trashWorking=true;b.disabled=true;try{await fn();await renderTrash()}catch(e){alert(e.message||String(e));b.disabled=false}finally{trashWorking=false}};box.append(h,p,b);body.append(box)}
  const remaining=at=>Math.max(1,Math.ceil((at+RETENTION-Date.now())/DAY));
  const deletedInfo=at=>t('Eliminato il: ','Deleted on: ')+formatItalianDateTime(at)+' · '+t('Giorni rimanenti: ','Days remaining: ')+remaining(at);
  const items=entries.map(e=>({at:e.at,kind:e.kind,id:e.id,title:(e.kind==='book'?t('Diario · ','Diary · '):t('Lettera · ','Letter · '))+(e.kind==='book'?e.data.name:e.data[0]?.title||t('Senza titolo','Untitled')),restore:async()=>{const old=clone(db);try{restore(db,e.kind,e.id);if(!await persist())throw Error('Local save failed')}catch(err){db=old;throw err}book=Math.max(0,Math.min(book,db.books.length-1));render();window.LFTVoiceLinks?.refreshDiary()}}));
  for(const a of audio)items.push({at:a.at,kind:'audio',id:a.id,title:t('Audio · ','Audio · ')+a.title,restore:()=>window.LFTVoiceTrash.restore(a.id,a.hash)});
  items.sort((a,b)=>b.at-a.at||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
  for(const item of items)row(item.title,deletedInfo(item.at),item.restore);
 }
 try{await renderTrash()}catch(e){body.append(el('p',e.message||String(e)))}
}
function init(){document.getElementById('guide').onclick=guide;document.getElementById('trashOpen').onclick=showTrash}
window.LFTTrash=Object.freeze({RETENTION,validEvents,normalize,mergeEvents,project,removeBook,removeLetter,restore,hidden,permanentLink,eventFor,expired,init,active:()=>trashOpen||trashWorking,back:()=>{if(!modal?.open)return false;if(!trashWorking)modal.close();return true}});
})();