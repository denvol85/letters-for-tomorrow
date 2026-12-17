/* Owner-side QR password recovery. No recovery secret enters a public QR URL. */
(()=>{
'use strict';
const t=(a,b)=>document.documentElement.lang==='en'?b:a;
const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n};
const button=(txt,fn)=>{const b=el('button',txt);b.type='button';b.onclick=fn;return b};
const max=64*1024*1024+2048;
let pending=null,modal=null,working=false;
const supported=()=>!!window.AndroidDrive?.supportsQrRecovery?.();
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{10,150}$/.test(id);
window.lftQrRecoveryResult=(id,value,error)=>{if(!pending||pending.id!==id)return;const p=pending;pending=null;clearTimeout(p.timer);if(error)p.reject(Error(error));else{try{p.resolve(JSON.parse(value))}catch(e){p.reject(e)}}};
function request(id,invoke){return new Promise((resolve,reject)=>{
 if(pending){reject(Error('Drive operation pending'));return}
 const timer=setTimeout(()=>{if(pending?.id===id){pending=null;reject(Error(t('Google Drive non risponde.','Google Drive is not responding.')))}},300000);
 pending={id,resolve,reject,timer};try{invoke()}catch(e){clearTimeout(timer);pending=null;reject(e)}
})}
function readChunks(id,size){
 if(!Number.isSafeInteger(size)||size<=0||size>max)throw Error('Invalid QR file size');
 const parts=[];for(let off=0;off<size;off+=196608){const n=Math.min(196608,size-off),b=backupBytes(window.AndroidDrive.readQrRecoveryChunk(id,off,n));if(b.length!==n)throw Error('Incomplete encrypted file');parts.push(b)}
 return new Blob(parts,{type:'application/octet-stream'});
}
async function reset(entry,password,status){
 const id=crypto.randomUUID();let audio=null;
 try{
  status.textContent=t('Recupero della chiave privata…','Retrieving private recovery key…');
  const data=await request(id,()=>window.AndroidDrive.readRecoverableVoiceQr(id,entry.id));
  if(!validId(data.fileId)||data.fileId!==entry.fileId||!window.LFTVoiceLock.recoveryOk(data.code))throw Error('Invalid recovery response');
  const encrypted=readChunks(id,data.size);
  status.textContent=t('Cifratura con la nuova password…','Encrypting with the new password…');
  audio=await window.LFTVoiceLock.decrypt(encrypted,data.code,true);
  const replacement=await window.LFTVoiceLock.encrypt(audio,password,data.code);
  // Verify new password and recovery before uploading. The original remains until Drive accepts the update.
  const verified=await window.LFTVoiceLock.decrypt(replacement,password);
  if(verified.size!==audio.size||verified.type!==audio.type)throw Error('Verification failed');
  status.textContent=t('Aggiornamento dello stesso file su Drive…','Updating the same Drive file…');
  const result=await window.LFTAutoQR.replace(id,replacement);
  if(result!==entry.fileId)throw Error('Unexpected updated file ID');
 }finally{audio=null;window.AndroidDrive.closeQrRecoveryRead(id)}
}
async function show(){
 if(!supported()){alert(t('Disponibile nella nuova app Android.','Available in the updated Android app.'));return}
 if(!driveConnected){alert(t('Collega prima Google Drive con l’account originale.','Connect the original Google Drive account first.'));return}
 if(modal?.open||working)return;
 if(cloudOperationBusy()||diaryExportBusy||window.LFTVoiceBackup.isBusy()){alert(t('Attendi la fine dell’operazione Drive in corso.','Wait for the current Drive operation to finish.'));return}
 modal=el('dialog');modal.style.cssText='max-width:min(94vw,540px);width:100%;max-height:85dvh;overflow:auto;background:#fffcf6;color:#414b40;border:1px solid #c9c8b9;border-radius:16px;padding:18px;box-sizing:border-box';
 const heading=el('h2',t('Recupera password QR','Recover QR password')),desc=el('p',t('Scegli una copia creata con il recupero Google attivo. Il QR resta identico; la nuova password vale per quella copia. Chi ha già scaricato una vecchia copia può ancora usare la vecchia password.','Choose a copy created with Google recovery enabled. Its QR stays the same; the new password applies to that copy. Anyone who already downloaded an older copy can still use the old password.'));
 const close=button(t('Chiudi','Close'),()=>{if(!working)modal.close()}),list=el('div'),status=el('p');status.setAttribute('role','status');
 modal.append(heading,desc,list,status,close);document.body.append(modal);
 modal.addEventListener('cancel',e=>{if(working)e.preventDefault()});
 modal.addEventListener('close',()=>{modal.remove();modal=null;queueDrive()},{once:true});modal.showModal();
 working=true;close.disabled=true;
 try{
  status.textContent=t('Lettura dei QR recuperabili…','Loading recoverable QR copies…');
  const req=crypto.randomUUID(),rows=await request(req,()=>window.AndroidDrive.listRecoverableVoiceQr(req));
  if(!Array.isArray(rows))throw Error('Invalid recovery list');
  status.textContent='';
  if(!rows.length)list.append(el('p',t('Non ci sono ancora QR con recupero Google attivo. Genera un nuovo PDF protetto e abilita il recupero.','No QR copies with Google recovery yet. Export a protected PDF and enable recovery.')));
  for(const entry of rows){
   if(!validId(entry.id)||!validId(entry.fileId))continue;
   const box=el('details'),summary=el('summary',entry.title||t('Ricordo vocale','Voice memory')),meta=el('small',(Number.isFinite(Date.parse(entry.created))?new Date(entry.created).toLocaleString():'')+' · '+entry.fileId.slice(-8));
   box.style.cssText='border-top:1px solid #d5d9ce;padding:12px 0';summary.style.cursor='pointer';box.append(summary,meta);
   const p=el('input'),repeat=el('input');p.type=repeat.type='password';p.autocomplete=repeat.autocomplete='new-password';p.maxLength=repeat.maxLength=1024;p.placeholder=t('Nuova password (minimo 12 caratteri)','New password (at least 12 characters)');repeat.placeholder=t('Ripeti password','Repeat password');
   for(const input of [p,repeat]){input.style.width='100%';input.style.margin='6px 0'}
   const eye=button(t('Mostra/nascondi password','Show/hide password'),()=>{p.type=repeat.type=p.type==='password'?'text':'password'}),save=button(t('Imposta nuova password','Set new password'),async()=>{
    if(working)return;
    if(!window.LFTVoiceLock.passwordOk(p.value)||p.value!==repeat.value){alert(t('Usa almeno 12 caratteri e verifica che le password coincidano.','Use at least 12 characters and ensure the passwords match.'));return}
    if(!confirm(t('Cambiare la password di questa copia? Il QR già stampato rimarrà valido.','Change this copy’s password? The printed QR will remain valid.')))return;
    if(cloudOperationBusy()){alert(t('Google Drive è occupato. Riprova.','Google Drive is busy. Try again.'));return}
    working=true;close.disabled=true;save.disabled=true;const password=p.value;p.value=repeat.value='';
    try{await reset(entry,password,status);status.textContent=t('✓ Password aggiornata. Usa lo stesso QR con la nuova password.','✓ Password updated. Use the same QR with the new password.');box.open=false}
    catch(e){status.textContent=t('Operazione non riuscita: ','Operation failed: ')+(e.message||e);alert(status.textContent)}
    finally{working=false;close.disabled=false;save.disabled=false}
   });
   box.append(p,repeat,eye,save);list.append(box);
  }
 }catch(e){status.textContent=t('Impossibile leggere i QR: ','Cannot list QR copies: ')+(e.message||e)}finally{working=false;close.disabled=false}
}
function label(){const b=document.getElementById('qrRecovery');if(b)b.hidden=!supported()}
window.LFTQrRecovery=Object.freeze({show,label,active:()=>!!modal?.open||working,back:()=>{if(!modal?.open)return false;if(!working)modal.close();return true}});
document.getElementById('qrRecovery').onclick=show;label();
})();