/* Optional account-recoverable CLOUD backup v3. Local exports remain password-only v2.
   Recovery secret is a random key in the authenticated Google appDataFolder, never the password. */
(()=>{
'use strict';
const t=(it,eng)=>en?eng:it,flag='lft-google-recovery-opt-in',e=new TextEncoder(),d=new TextDecoder();
let pending=null,mode='',managing=false;
const supported=()=>!!window.AndroidDrive?.supportsRecovery?.(),enabled=()=>supported()&&localStorage.getItem(flag)==='1';
const active=()=>!!(pending||mode||managing);
const random=n=>crypto.getRandomValues(new Uint8Array(n)),b64=backup64,bytes=backupBytes;
const rawKey=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{10,150}$/.test(id);
function field(x,n){const v=bytes(x);if(v.length!==n)throw Error('Invalid recovery envelope');return v}
window.lftRecoveryResult=(id,value,error)=>{if(!pending||pending.id!==id)return;const p=pending;pending=null;clearTimeout(p.timer);if(error)p.reject(Error(error));else{try{const obj=JSON.parse(value);if(!validId(obj.id))throw Error('Invalid key ID');p.resolve({id:obj.id,raw:field(obj.key,32)})}catch(err){p.reject(err)}}};
async function getKey(id,create=false){
 if(!supported()||!driveConnected||pending)throw Error(t('Collega Google Drive.','Connect Google Drive.'));
 const request=crypto.randomUUID();
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{if(pending?.id===request){pending=null;reject(Error(t('Google Drive non disponibile.','Google Drive unavailable.')))}},120000);
  pending={id:request,resolve,reject,timer};
  try{window.AndroidDrive.recoveryKey(request,id,create)}catch(err){clearTimeout(timer);pending=null;reject(err)}
 });
}
const aad=(id,kind)=>e.encode('LFT-cloud-v3:'+id+':'+kind);
async function seal(k,iv,plain,extra){return new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:extra},k,plain))}
async function open(k,iv,cipher,extra){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:extra},k,cipher))}
async function encrypt(raw,password){
 const vault=await getKey(syncDevice,true),dek=random(32),salt=random(16),dataIV=random(12),pwIV=random(12),recIV=random(12);
 try{
  const dataKey=await rawKey(dek),recoveryKey=await rawKey(vault.raw),passwordKey=await key(password,salt);
  const wrapped=await seal(passwordKey,pwIV,dek,aad(vault.id,'password')),recovery=await seal(recoveryKey,recIV,dek,aad(vault.id,'recovery')),data=await seal(dataKey,dataIV,e.encode(raw),aad(vault.id,'data'));
  return JSON.stringify({v:3,kid:vault.id,s:b64(salt),iv:b64(dataIV),piv:b64(pwIV),riv:b64(recIV),pw:b64(wrapped),rec:b64(recovery),data:b64(data)});
 }finally{vault.raw.fill(0);dek.fill(0)}
}
async function decrypt(x,password,method='password'){
 if(x?.v!==3||!validId(x.kid))throw Error('Invalid recovery backup');
 const salt=field(x.s,16),iv=field(x.iv,12),piv=field(x.piv,12),riv=field(x.riv,12),pw=field(x.pw,48),rec=field(x.rec,48);
 let dek,vault,plain;
 try{
  if(method==='google'){
   vault=await getKey(x.kid);if(vault.id!==x.kid)throw Error('Invalid recovery key');
   dek=await open(await rawKey(vault.raw),riv,rec,aad(x.kid,'recovery'));
  }else{
   if(typeof password!=='string'||!password)throw Error(t('Password necessaria.','Password required.'));
   dek=await open(await key(password,salt),piv,pw,aad(x.kid,'password'));
  }
  plain=await open(await rawKey(dek),iv,bytes(x.data),aad(x.kid,'data'));
  const parsed=JSON.parse(d.decode(plain));
  if(parsed?.format!=='lft-complete')throw Error('Invalid complete backup');
  validateJournal(parsed.journal);
  return {journal:parsed.journal,voice:window.LFTVoiceBackup.validate(parsed.voice)};
 }finally{vault?.raw.fill(0);dek?.fill(0);plain?.fill(0)}
}
function label(){
 const b=document.getElementById('driveRecovery'),c=document.getElementById('driveChangePassword'),u=document.getElementById('driveUpdatePassword');
 if(!b||!c||!u)return;b.hidden=c.hidden=u.hidden=!supported();
 b.textContent=t('Recupero tramite Google','Google account recovery')+(enabled()?' ✓':'');
 c.textContent=t('Cambia password backup e sincronizzazione','Change backup and sync password');u.textContent=t('Aggiorna password su questo dispositivo','Update password on this device');
}
function dialog({title,description='',allowGoogle=false,repeat=false,initial=''}){return new Promise(resolve=>{
 const make=(tag,txt='')=>{const n=document.createElement(tag);n.textContent=txt;return n},box=make('dialog');
 box.style.cssText='max-width:min(92vw,460px);width:100%;max-height:85dvh;overflow:auto;background:#fffcf6;color:#414b40;border:1px solid #c9c8b9;border-radius:16px;padding:20px;box-sizing:border-box';
 const form=make('form'),p=make('input'),p2=make('input'),hint=make('small'),submit=make('button',t('Continua','Continue')),cancel=make('button',t('Annulla','Cancel'));
 box.append(make('h2',title));if(description)box.append(make('p',description));
 const advice=make('p',repeat?t('Importante: usa la stessa password di backup su tutti i tuoi dispositivi collegati allo stesso account Google. Se la cambi, aggiornala anche sugli altri dispositivi.','Important: use the same backup password on every device connected to the same Google account. If you change it, update it on your other devices too.'):t('Usa la password con cui è stato creato questo backup. Per sincronizzare i dispositivi, mantieni la stessa password e lo stesso account Google.','Use the password that was used to create this backup. For device sync, keep the same password and Google account.'));advice.style.cssText='font-size:.92em;line-height:1.5;border-left:3px solid #68765c;padding:8px 10px;background:#eef0e7;border-radius:4px';box.append(advice);
 function password(input,txt){const l=make('label',txt),row=make('div'),eye=make('button','◉');input.type='password';input.maxLength=1024;input.autocomplete='off';input.style.cssText='width:100%;min-width:0';row.style.cssText='display:flex;align-items:center;gap:6px';eye.type='button';eye.setAttribute('aria-label',t('Mostra o nascondi password','Show or hide password'));eye.onclick=()=>{input.type=input.type==='password'?'text':'password'};row.append(input,eye);l.append(row);form.append(l)}
 password(p,repeat?t('Nuova password','New password'):t('Password backup','Backup password'));p.value=initial;
 if(repeat){password(p2,t('Ripeti password','Repeat password'));form.append(hint)}
 function update(){const n=Array.from(p.value).length;submit.disabled=repeat?(n<12||p.value!==p2.value):!p.value;if(repeat){hint.textContent=n<12?t(n+'/12 caratteri',n+'/12 characters'):p.value===p2.value?t('✓ Le password coincidono','✓ Passwords match'):t('Le password non coincidono','Passwords do not match');hint.style.color=submit.disabled?'#a33b32':'#38704b'}}
 p.oninput=p2.oninput=update;submit.type='submit';cancel.type='button';form.append(submit);
 let result=null;
 if(allowGoogle){const g=make('button',t('Recupera tramite Google','Recover with Google'));g.type='button';g.onclick=()=>{if(confirm(t('Usare la chiave privata custodita nell’account Google Drive collegato?','Use the private recovery key stored in the connected Google Drive account?'))){result={method:'google'};box.close()}};form.append(g)}
 form.append(cancel);cancel.onclick=()=>box.close();form.onsubmit=event=>{event.preventDefault();if(!submit.disabled){result={method:'password',password:p.value};box.close()}};
 box.append(form);document.body.append(box);box.addEventListener('close',()=>{p.value=p2.value='';box.remove();resolve(result)},{once:true});update();box.showModal();
})}
function available(){if(!supported()||!driveConnected){alert(t('Collega Google Drive nelle impostazioni. Se necessario, scollega e ricollega per autorizzare il recupero.','Connect Google Drive in settings. If necessary, disconnect and reconnect to authorize recovery.'));return false}if(active()||driveSending||syncBusy||mergeBusy||diaryExportBusy||window.LFTVoiceBackup.isBusy()){alert(t('Attendi il completamento dell’operazione in corso.','Wait for the current operation to finish.'));return false}return true}
async function toggle(){
 if(!available())return;
 if(enabled()){
  if(confirm(t('Disattivare il recupero per i prossimi backup su questo dispositivo? Le chiavi dei backup già creati non saranno cancellate.','Disable recovery for future backups on this device? Keys for existing backups will not be deleted.'))){localStorage.removeItem(flag);syncLast='';markDriveDirty(true);driveProgress();label()}
  return
 }
 if(!confirm(t('Attivare il recupero gratuito tramite Google per i prossimi backup? Una chiave separata sarà custodita nello spazio privato dell’app in Google Drive. Chi ottiene accesso al tuo account Google e a tale chiave potrebbe recuperare i backup anche senza password. I vecchi backup senza recupero restano protetti dalla password originale.','Enable free Google account recovery for future backups? A separate key will be stored in the app’s private Google Drive space. Anyone who obtains access to your Google account and that key may recover backups without your password. Older backups still require their original password.')))return;
 managing=true;
 try{const vault=await getKey(syncDevice,true);vault.raw.fill(0);localStorage.setItem(flag,'1');syncLast='';markDriveDirty(true);driveProgress();label();alert(t('Recupero attivato. Sarà incluso nei prossimi backup su Google Drive. I backup già creati non sono stati modificati.','Recovery enabled for future Google Drive backups. Existing backups have not been changed.'))}
 catch(err){alert(err.message)}finally{managing=false;queueDrive()}
}
async function updateDevice(){
 if(!available()||!cloudConsent())return;
 if(passwordPublication){alert(t('Completa prima il salvataggio con la nuova password.','Complete the pending new-password publication first.'));return}
 managing=true;
 try{
  const next=await dialog({title:t('Aggiorna password su questo dispositivo','Update password on this device'),description:t('Inserisci la stessa nuova password che hai scelto sull’altro dispositivo. Nessun diario o audio verrà sostituito.','Enter the same new password you chose on your other device. No diary or audio will be replaced.'),repeat:true});
  if(!next)return;
  // Verify against the latest complete backup before saving the entered password.
  mode='update';pendingDevicePassword=next.password;clearTimeout(driveTimer);driveTimer=null;
  driveStatus('Verifica nuova password…','Checking new password…');window.AndroidDrive.readComplete(false);
 }finally{managing=false;queueDrive()}
}
let pendingDevicePassword='';
function begin(which){
 if(!available()||!cloudConsent())return;
 if(passwordPublication){alert(t('Completa prima il salvataggio con la nuova password.','Complete the pending new-password publication first.'));return}
 mode=which;clearTimeout(driveTimer);driveTimer=null;
 driveStatus('Lettura backup remoto…','Reading remote backup…');
 window.AndroidDrive.readComplete(false);
}
async function read(payload){
 const which=mode||'restore';mode='';managing=true;
 try{
  const envelope=JSON.parse(payload),recoverable=envelope.v===3&&supported();
  if(which==='update'){
   const next=pendingDevicePassword;pendingDevicePassword='';await decodeComplete(payload,next);
   if(!window.AndroidDrive.rememberPassword(next))throw Error(t('Impossibile salvare la password.','Unable to save password.'));
   drivePassword=next;syncLast='';syncKnown={};markDriveDirty(true);driveProgress();setPasswordPublication('sync');
   alert(t('Password verificata e aggiornata. I ricordi locali rimangono intatti. Verrà pubblicata una nuova copia di sincronizzazione.','Password verified and updated. Local memories remain intact. A new synchronization copy will be published.'));return;
  }
  const choice=await dialog({title:t('Sblocca il backup','Unlock backup'),description:recoverable?t('Usa la password originale oppure recupera tramite l’account Google collegato.','Use the original password or recover using the connected Google account.'):t('Questo backup precedente richiede la password originale.','This older backup requires its original password.'),allowGoogle:recoverable});
  if(!choice)return;
  const remote=choice.method==='google'?await decrypt(envelope,'','google'):await decodeComplete(payload,choice.password);
  if(which==='change'){
   const next=await dialog({title:t('Cambia password backup','Change backup password'),description:t('La nuova password verrà usata per pubblicare un backup completo e una nuova copia di sincronizzazione dei ricordi presenti qui. Le copie precedenti restano conservate.','The new password will be used to publish a complete backup and a new synchronization snapshot of the memories on this device. Earlier copies are retained.'),repeat:true});
   if(!next)return;
   if(!window.AndroidDrive.rememberPassword(next.password))throw Error(t('Impossibile salvare la password.','Unable to save password.'));
   drivePassword=next.password;syncLast='';syncKnown={};markDriveDirty(true);driveProgress();setPasswordPublication('backup');
   alert(t('Password modificata. Verranno salvati un nuovo backup e una nuova copia di sincronizzazione. Quando il nuovo backup è completato, usa Aggiorna password su questo dispositivo sugli altri dispositivi. Le vecchie copie richiedono la password originale o il recupero Google, se disponibile.','Password changed. A new backup and synchronization copy will be saved. Once the new backup is complete, use Update password on this device on your other devices. Earlier copies require the original password or Google recovery, where available.'));
   return;
  }
  if(!confirm(t('Sostituire i diari locali con questo backup? Gli audio esistenti saranno conservati e uniti.','Replace local diaries with this backup? Existing voice recordings will be preserved and merged.')))return;
  if(!await flushSave())return;if(remote.voice)await window.LFTVoiceBackup.restore(remote.voice);
  const old=db;db=window.LFTTrash.project(normalizeSync(remote.journal));book=0;
  if(!await persist()){db=old;throw Error('Local save failed')}
  render();screen('library');
  if(choice.method==='google'){
   const next=await dialog({title:t('Imposta una nuova password','Set a new password'),description:t('Il ripristino è riuscito. Scegli una password per i prossimi backup su questo dispositivo, oppure annulla e impostala più tardi.','Restore succeeded. Choose a password for future backups on this device, or cancel and set it later.'),repeat:true});
   if(next){
    if(!window.AndroidDrive.rememberPassword(next.password))throw Error(t('Impossibile salvare la password.','Unable to save password.'));
    drivePassword=next.password;syncLast='';syncKnown={};markDriveDirty(true);
    if(!enabled()&&confirm(t('Attivare il recupero tramite Google anche per i prossimi backup? L’account Google potrà consentire di recuperarli senza password.','Enable Google account recovery for future backups too? The Google account can allow recovery without the password.'))){
     try{const vault=await getKey(syncDevice,true);vault.raw.fill(0);localStorage.setItem(flag,'1');label()}catch(err){alert(err.message)}
    }
   }else{
    driveAutomatic=false;syncEnabled=false;localStorage.setItem('lft-drive-auto','0');localStorage.setItem('lft-sync-v2-enabled','0');driveLabel();syncLabel();
   }
  }
  alert(t('Ripristino completato.','Restore completed.'));
 }catch(err){driveStatus('Ripristino o modifica password non riusciti: '+err.message,'Restore or password change failed: '+err.message);alert(t('Non è stato possibile completare l’operazione. Verifica password e account Google.','Unable to complete operation. Check your password and Google account.'))}
 finally{pendingDevicePassword='';managing=false;resumePasswordPublication();queueDrive()}
}
function error(){if(!mode)return false;mode='';pendingDevicePassword='';managing=false;return true}
document.getElementById('driveRecovery').onclick=toggle;
document.getElementById('driveChangePassword').onclick=()=>begin('change');document.getElementById('driveUpdatePassword').onclick=updateDevice;
window.LFTRecovery=Object.freeze({supported,enabled,active,label,encrypt,decrypt,begin,read,error});
label();
})();