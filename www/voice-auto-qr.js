/* QR export reuses identical share copies in the connected Drive account. */
(()=>{
'use strict';
const t=(a,b)=>document.documentElement.lang==='en'?b:a;
const make=(tag,txt='')=>{const n=document.createElement(tag);n.textContent=txt;return n};
const max=64*1024*1024;
let pending=null;
window.lftQrUploadResult=(id,url,error)=>{
 if(!pending||pending.id!==id)return;
 const p=pending;pending=null;clearTimeout(p.timer);
 if(error)p.reject(Error(error));else p.resolve(url);
};
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=24576)s+=String.fromCharCode(...bytes.subarray(i,i+24576));return btoa(s)}
const types={opus:'audio/ogg',ogg:'audio/ogg',oga:'audio/ogg',m4a:'audio/mp4',mp3:'audio/mpeg',wav:'audio/wav',webm:'audio/webm',aac:'audio/aac',amr:'audio/amr',flac:'audio/flac',mp4:'audio/mp4', '3gp':'audio/3gpp'};
function extension(r){return (r.filename||'').split('.').pop().toLowerCase()}
function audioType(r){const type=(r.blob.type||'').split(';')[0].toLowerCase();return /^audio\/[a-z0-9.+-]+$/.test(type)?type:types[extension(r)]||''}
function safe(s){return String(s||'voice').replace(/[^\p{L}\p{N} _.-]/gu,'_').replace(/^[. ]+|[. ]+$/g,'').slice(0,70)||'voice'}
// Drive does not reliably preview audio-only WebM. Convert the SHARE COPY only.
const SHARE_WAV_RATE=16000;
function wavHeader(count,rate){const header=new ArrayBuffer(44),v=new DataView(header);const ascii=(off,value)=>{for(let i=0;i<value.length;i++)v.setUint8(off+i,value.charCodeAt(i))};ascii(0,'RIFF');v.setUint32(4,36+count*2,true);ascii(8,'WAVE');ascii(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,count*2,true);return header}
async function compatibleWebm(blob,duration){
 const AC=window.AudioContext||window.webkitAudioContext,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 if(!AC||!Offline)throw Error(t('Conversione audio non disponibile: prova il QR con password.','Audio conversion unavailable: try a password-protected QR.'));
 const tooLong=()=>Error(t('Questo audio è troppo lungo per una copia WAV da 64 MB. Esporta con QR protetto da password per conservare il formato originale.','This recording is too long for a 64 MB WAV copy. Export with a password-protected QR to keep the original format.'));
 if(Number.isFinite(duration)&&duration*SHARE_WAV_RATE*2+44>max)throw tooLong();
 const ctx=new AC();
 try{
  const decoded=await ctx.decodeAudioData(await window.LFTVoiceLock.readBytes(blob));
  const frames=Math.ceil(decoded.duration*SHARE_WAV_RATE);if(!frames||frames*2+44>max)throw tooLong();
  const off=new Offline(1,frames,SHARE_WAV_RATE),source=off.createBufferSource();source.buffer=decoded;source.connect(off.destination);source.start();
  const mono=(await off.startRendering()).getChannelData(0),parts=[wavHeader(mono.length,SHARE_WAV_RATE)];
  for(let offset=0;offset<mono.length;offset+=32768){const n=Math.min(32768,mono.length-offset),buffer=new ArrayBuffer(n*2),view=new DataView(buffer);for(let i=0;i<n;i++){const sample=Math.max(-1,Math.min(1,mono[offset+i]||0));view.setInt16(i*2,Math.round(sample*(sample<0?32768:32767)),true)}parts.push(buffer)}
  return new Blob(parts,{type:'audio/wav'});
 }finally{await ctx.close().catch(()=>{})}
}
// Stable, content-bound identity. Never store the password itself or reuse a plain
// share for a protected export. A password/recovery change is a distinct variant.
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
async function voiceShareKey(r,protect,password,recover=false){
 const enc=new TextEncoder(),digest=hex(await crypto.subtle.digest('SHA-256',await window.LFTVoiceLock.readBytes(r.blob)));
 const identity=enc.encode(JSON.stringify(['lft-qr-share-v1',r.id,digest,audioType(r),protect?'protected':'plain',!!(protect&&recover)]));
 const salt=await crypto.subtle.digest('SHA-256',identity);
 if(!protect)return hex(salt);
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,256));
}
function lookupShare(key,protect,recover){
 const bridge=window.AndroidDrive,id=crypto.randomUUID();
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{if(pending?.id===id){pending=null;reject(Error(t('Verifica Drive scaduta. Riprova.','Drive lookup timed out. Retry.')))}},120000);
  pending={id,resolve,reject,timer};
  if(!bridge.lookupVoiceQr(id,key,protect,recover)){clearTimeout(timer);pending=null;reject(Error(t('Verifica Drive non avviata.','Drive lookup not started.')))}
 });
}
async function reuseOrUpload(r,protect,password,recover=false,onReuse=()=>{}){
 const bridge=window.AndroidDrive;
 if(typeof bridge.lookupVoiceQr!=='function'||typeof bridge.tagVoiceQr!=='function')return upload(r,protect,password,recover);
 const key=await voiceShareKey(r,protect,password,recover);
 const existing=await lookupShare(key,protect,!!(protect&&recover));
 if(existing){onReuse();return existing}
 return upload(r,protect,password,recover,key);
}
async function upload(r,protect,password,recover=false,shareKey=''){
 if(r.blob.size>max)throw Error(t('Audio superiore a 64 MB.','Audio exceeds 64 MB.'));
 const audioMime=audioType(r);if(!audioMime)throw Error(t('Formato audio non riconosciuto.','Unsupported audio format.'));
 const convert=!protect&&audioMime==='audio/webm';
 const shared=convert?await compatibleWebm(r.blob,r.duration):r.blob;
 const mime=protect?'application/octet-stream':convert?'audio/wav':audioMime;
 const code=protect&&recover?window.LFTVoiceLock.recoveryCode().replace(/-/g,''):'';
 const blob=protect?await window.LFTVoiceLock.encrypt(new Blob([r.blob],{type:audioMime}),password,code):shared;
 const id=crypto.randomUUID(),bridge=window.AndroidDrive;
 const ext=protect?'lftaudio':convert?'wav':(types[extension(r)]?extension(r):Object.keys(types).find(k=>types[k]===mime)||'audio');
 const name=(protect?'Ricordo-protetto':safe(r.title))+'-'+id.slice(0,8)+'.'+ext;
 if(!(code?bridge.beginRecoverableVoiceQr(id,name,blob.size,code,r.title||'Voice memory'):bridge.beginVoiceQr(id,name,mime,blob.size,protect)))throw Error(t('Google Drive non disponibile.','Google Drive unavailable.'));
 if(shareKey&&!bridge.tagVoiceQr(id,shareKey)){bridge.cancelVoiceQr(id);throw Error(t('Impossibile identificare la copia audio.','Cannot identify the audio copy.'))}
 return sendStaged(id,blob);
}
async function sendStaged(id,blob){const bridge=window.AndroidDrive;
 try{
  for(let off=0;off<blob.size;off+=196608){
   const bytes=new Uint8Array(await window.LFTVoiceLock.readBytes(blob.slice(off,off+196608)));
   if(!bridge.appendVoiceQr(id,b64(bytes)))throw Error(t('Preparazione file non riuscita.','File preparation failed.'));
  }
  return await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{if(pending?.id===id){pending=null;reject(Error(t('Tempo di caricamento esaurito. Controlla Drive.','Upload timed out. Check Drive.')))}},300000);
   pending={id,resolve,reject,timer};
   if(!bridge.finishVoiceQr(id)){clearTimeout(timer);pending=null;reject(Error(t('Caricamento non avviato.','Upload not started.')))}
  });
 }finally{bridge.cancelVoiceQr(id)}
}
async function prepare(linked){
 const records=new Map();for(const list of linked.values())for(const r of list)records.set(r.id,r);
 if(!records.size)return {protected:false,plain:false};
 if(!driveConnected)return confirm(t('Google Drive non collegato. Esportare senza QR?','Google Drive not connected. Export without QR codes?'))?{protected:false,plain:false}:null;
 const d=make('dialog');d.style.cssText='max-width:min(92vw,460px);width:100%;max-height:85dvh;overflow:auto;background:#fffcf6;color:#414b40;border:1px solid #c9c8b9;border-radius:16px;padding:20px;box-sizing:border-box';
 const heading=make('h2',t('QR dei ricordi vocali','Voice memory QR codes'));
 const description=make('p',t('Genera un QR per tutti gli audio collegati ('+records.size+'). Le copie già presenti su Google Drive saranno riutilizzate se audio e protezione non sono cambiati.','Generate a QR for all linked recordings ('+records.size+'). Existing copies in Google Drive will be reused when the audio and protection are unchanged.'));
 const form=make('form'),fields=make('div'),pw=make('input'),repeat=make('input'),hint=make('small'),warning=make('p'),start=make('button',t('Esporta','Export')),cancel=make('button',t('Annulla','Cancel')),progress=make('p');
 const radios={};
 for(const [key,label] of [['protected',t('Con password (consigliato)','With password (recommended)')],['plain',t('Senza password','Without password')],['none',t('Senza QR','Without QR codes')]]){
  const l=make('label'),input=make('input');input.type='radio';input.name='qrMode';input.value=key;input.checked=key==='protected';l.style.cssText='display:flex;align-items:center;gap:8px;padding:12px;border:1px solid #d5d9ce;border-radius:10px;margin:6px 0';l.append(input,document.createTextNode(label));radios[key]=input;form.append(l);
 }
 function passwordField(input,label){
  const l=make('label',label),row=make('div'),toggle=make('button','◉');input.type='password';input.autocomplete='new-password';input.maxLength=1024;input.style.cssText='width:100%;min-width:0';row.style.cssText='display:flex;gap:4px;align-items:center';toggle.type='button';toggle.setAttribute('aria-label',t('Mostra o nascondi password','Show or hide password'));toggle.onclick=()=>{input.type=input.type==='password'?'text':'password'};row.append(input,toggle);l.append(row);fields.append(l);
 }
 passwordField(pw,t('Password (almeno 12 caratteri)','Password (at least 12 characters)'));
 passwordField(repeat,t('Ripeti password','Repeat password'));
 const recover=make('input'),recoverLabel=make('label'),recoverText=make('span',t(' Consenti il recupero tramite il mio account Google',' Allow recovery through my Google account'));recover.type='checkbox';recover.checked=false;recover.disabled=!window.AndroidDrive?.supportsQrRecovery?.();recoverLabel.append(recover,recoverText);fields.append(hint,recoverLabel);form.append(fields,warning,start,cancel,progress);d.append(heading,description,form);document.body.append(d);
 start.type='submit';cancel.type='button';progress.setAttribute('role','status');
 let running=false,result=null,resolveDialog;const resultPromise=new Promise(resolve=>{resolveDialog=resolve});
 function mode(){return radios.protected.checked?'protected':radios.plain.checked?'plain':'none'}
 function update(){
  const protect=mode()==='protected',n=Array.from(pw.value).length;
  fields.hidden=!protect;
  hint.textContent=n<12?t(n+'/12 caratteri - ne mancano '+(12-n),n+'/12 characters - '+(12-n)+' remaining'):pw.value===repeat.value?t('✓ Le password coincidono','✓ Passwords match'):t('Le password non coincidono','Passwords do not match');
  hint.style.color=n>=12&&pw.value===repeat.value?'#38704b':'#a33b32';
  warning.textContent=protect?(recover.checked?t('Solo copie cifrate saranno condivise. Una chiave di recupero sarà salvata nello spazio privato dell’app nel tuo Google Drive. Chi accede al tuo account e alla chiave può recuperare il ricordo.','Only encrypted copies are shared. A recovery key is saved in private app storage in your Google Drive. Access to your account and key allows recovery.'):t('Solo copie cifrate saranno condivise. Senza recupero Google, conserva la password originale.','Only encrypted copies are shared. Without Google recovery, keep the original password.')):mode()==='plain'?t('Chiunque possieda il link o il QR potrà ascoltare e scaricare le copie.','Anyone with the link or QR can listen to and download the copies.'):t('Gli audio restano nell’app.','Audio remains in the app.');
  start.disabled=running||(protect&&(!window.LFTVoiceLock.passwordOk(pw.value)||pw.value!==repeat.value));
 }
 for(const input of [...Object.values(radios),pw,repeat,recover])input.addEventListener('input',update);
 cancel.onclick=()=>{if(!running)d.close()};d.addEventListener('cancel',e=>{if(running)e.preventDefault()});
 d.addEventListener('close',()=>{pw.value=repeat.value='';d.remove();resolveDialog(result)},{once:true});
 form.onsubmit=async e=>{
  e.preventDefault();if(running||start.disabled)return;
  const chosen=mode();
  if(chosen==='none'){result={protected:false,plain:false};d.close();return}
  const consent=chosen==='protected'?t('Riutilizzare o creare copie cifrate condivise tramite link nel tuo Drive? Usa la stessa password e le stesse impostazioni per riutilizzare i QR. I PDF già esportati non cambieranno.','Reuse or create link-shared encrypted copies in your Drive? Use the same password and settings to reuse QR codes. Existing PDFs will not change.'):t('Riutilizzare o creare copie NON CIFRATE accessibili a chiunque abbia il link? I PDF già esportati non cambieranno.','Reuse or create UNENCRYPTED copies accessible to anyone with the link? Existing PDFs will not change.');
  if(!confirm(consent))return;
  running=true;for(const x of form.querySelectorAll('input,button'))x.disabled=true;
  description.textContent=t('Esportazione in corso. Mantieni l’app aperta in primo piano e non interrompere la connessione: uscire potrebbe impedire il completamento.','Export in progress. Keep the app open in the foreground and stay connected: leaving may interrupt export.');
  const urls=new Map();
  try{
   let cancelled=false;cancel.disabled=false;const oldCancel=cancel.onclick;cancel.onclick=()=>{cancelled=true};
   let ready;try{ready=await waitForExportDrive(v=>progress.textContent=v,()=>cancelled)}finally{cancel.disabled=true;cancel.onclick=oldCancel}
   if(!ready){d.close();return}
   let i=0;
   for(const r of records.values()){
    progress.textContent=t('Verifica ricordo su Drive ','Checking memory in Drive ')+(++i)+' / '+records.size;
    const cloud=window.LFTVoiceQR.clean(await reuseOrUpload(r,chosen==='protected',pw.value,recover.checked,()=>{progress.textContent=t('Ricordo già presente: riutilizzo il link.','Memory already exists: reusing its link.')+' '+i+' / '+records.size}));
    if(!cloud)throw Error(t('Link Drive non valido.','Invalid Drive link.'));
    const url=chosen==='protected'?window.LFTVoiceQR.protectedURL(cloud,true):cloud;
    window.LFTVoiceQR.make(url);urls.set(r.id,url);
   }
   for(const list of linked.values())for(const r of list){r.qrUrl=urls.get(r.id);r.qrProtected=chosen==='protected'}
   result={protected:chosen==='protected',plain:chosen==='plain'};d.close();
  }catch(e){
   alert(t('Creazione QR non riuscita. Le copie già caricate restano nella cartella Ricordi vocali QR di Drive. Non eliminarle se sono collegate a PDF che vuoi conservare. ','QR creation failed. Uploaded copies remain in the Voice QR folder in Drive. Keep files linked from PDFs you want to preserve. ')+e.message);
   result=null;d.close();
  }finally{running=false;pw.value=repeat.value=''}
 };
 update();d.showModal();return resultPromise;
}
window.LFTAutoQR=Object.freeze({prepare,async replace(readRequest,blob){const id=crypto.randomUUID();if(!window.AndroidDrive.beginQrRecoveryReplace(id,readRequest,blob.size))throw Error(t('Impossibile preparare la nuova copia cifrata.','Cannot prepare replacement encrypted copy.'));return sendStaged(id,blob)}});
})();