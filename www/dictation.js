/* Live letter dictation. No recording is kept by the app. Speech service availability/privacy varies. */
(()=>{'use strict';
const t=(it,eng)=>document.documentElement.lang==='en'?eng:it;
const el=id=>document.getElementById(id);
const tool=document.createElement('button');tool.type='button';tool.id='dictateTool';tool.setAttribute('aria-pressed','false');el('inlineText').after(tool);
const bar=document.createElement('div');bar.id='dictationBar';bar.hidden=true;
const status=document.createElement('span');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
const lang=document.createElement('select');lang.setAttribute('aria-label','Dictation language');for(const [v,label] of [['it-IT','Italiano'],['en-GB','English']])lang.add(new Option(label,v));
const stop=document.createElement('button');stop.type='button';bar.append(status,lang,stop);el('compactTools').after(bar);const floatingStop=document.createElement('button');floatingStop.type='button';floatingStop.id='dictationFloatingStop';floatingStop.hidden=true;el('editor').append(floatingStop);
const css=document.createElement('style');css.textContent='#compactTools #dictateTool:before{content:"";mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27black%27 stroke-width=%271.8%27 stroke-linecap=%27round%27%3E%3Crect x=%279%27 y=%272%27 width=%276%27 height=%2713%27 rx=%273%27/%3E%3Cpath d=%27M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8%27/%3E%3C/svg%3E") center/contain no-repeat;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27black%27 stroke-width=%271.8%27 stroke-linecap=%27round%27%3E%3Crect x=%279%27 y=%272%27 width=%276%27 height=%2713%27 rx=%273%27/%3E%3Cpath d=%27M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8%27/%3E%3C/svg%3E") center/contain no-repeat}#dictationBar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:9px;background:#e8ebdf;border:1px solid #d5d9ce;border-radius:10px;margin:6px 0;color:#414b40}#dictationBar[hidden]{display:none!important}#dictationBar span{flex:1;min-width:120px;white-space:pre-wrap;overflow-wrap:anywhere}#dictationBar button,#dictationBar select{margin:0}#dictationBar[data-active=true] span{color:#a33b32}#dictateTool[aria-pressed=true]{background:#a33b32!important;color:white!important}.dictationInterim{color:#78846d;opacity:.8}';
css.textContent+='#editor[data-dictating=true] #typedOverlay,#editor[data-dictating=true] #typedOverlay *,#editor[data-dictating=true] #photoOverlay,#editor[data-dictating=true] #photoOverlay *{pointer-events:none!important}#editor[data-dictating=true] #sheet{touch-action:pan-y!important}#dictationFloatingStop{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:100;background:#a33b32;color:#fff;border:1px solid #8a3029;border-radius:22px;padding:12px 17px;box-shadow:0 3px 12px #0002;font-size:14px}#dictationFloatingStop[hidden]{display:none!important}';document.head.append(css);
let session=null,seq=0,prefLang=localStorage.getItem('lft-dictation-lang');lang.value=prefLang||t('it-IT','en-GB');lang.onchange=()=>localStorage.setItem('lft-dictation-lang',lang.value);
function labels(){tool.textContent=t('Dettatura','Dictation');tool.setAttribute('aria-label',tool.textContent);stop.textContent=session?t('■ Termina','■ Stop'):t('Inizia','Start');lang.setAttribute('aria-label',t('Lingua dettatura','Dictation language'));if(!prefLang&&!localStorage.getItem('lft-dictation-lang')&&!session)lang.value=t('it-IT','en-GB')}
function state(message){bar.hidden=false;bar.dataset.active=String(!!session);tool.setAttribute('aria-pressed',String(!!session));lang.disabled=!!session;el('editor').dataset.dictating=String(!!session);floatingStop.hidden=!session;floatingStop.textContent=t('■ Termina dettatura','■ Stop dictation');floatingStop.disabled=!!session?.stopping;status.textContent=message;labels()}
function valid(q){return q===session&&!el('editor').hidden&&q.book===book&&blocks.includes(q.block)}
function join(a,b){if(!b)return a;return a+(a&&!/\s$/.test(a)&&!/^\s|^[.,!?;:]/.test(b)?' ':'')+b.trimStart()}
function commands(value){let v=value;const rules=lang.value==='it-IT'?[[/\ba capo\b/gi,'\n'],[/\bnuova riga\b/gi,'\n'],[/\bpunto interrogativo\b/gi,'?'],[/\bpunto esclamativo\b/gi,'!'],[/\bvirgola\b/gi,','],[/\bpunto\b/gi,'.']]:[[/\bnew line\b/gi,'\n'],[/\bquestion mark\b/gi,'?'],[/\bexclamation mark\b/gi,'!'],[/\bcomma\b/gi,','],[/\bfull stop\b/gi,'.']];for(const [re,p] of rules){if(v.trim().toLowerCase()===v.trim().toLowerCase().match(re)?.[0]?.toLowerCase())return p}return v.trim()}
function paint(q,partial=''){
 if(!valid(q))return;const idx=blocks.indexOf(q.block),node=el('typedOverlay').querySelector('[data-block-index="'+idx+'"]');if(!node)return;node.textContent=q.block.text;if(partial){const span=document.createElement('span');span.className='dictationInterim';span.textContent=join(q.block.text,partial).slice(q.block.text.length);node.append(span)}
}
function fits(b,text){
 const layer=el('typedOverlay'),r=layer.getBoundingClientRect();if(!r.width||!r.height)return true;
 const node=blockNode({...b,text});node.style.visibility='hidden';node.style.pointerEvents='none';node.style.height='auto';layer.append(node);
 const height=node.getBoundingClientRect().height;node.remove();return b.y/100*r.height+height+(b.aligned?textGridOffset(b.size)/100*r.width:0)<=r.height+1
}
function commit(q,value){
 if(!valid(q)||!value)return;let rest=commands(value);if(!rest)return;
 if(rest==='\n'&&fits(q.block,q.block.text+'\n')){q.block.text+='\n';paint(q);autoSave();return}if(rest==='\n'){collectPages();pages.push('');page=pages.length-1;loadPage();setInlineText(true);const next={...q.block,page,x:5,y:0,width:90,text:'',aligned:true};blocks.push(next);selected=blocks.length-1;q.block=next;drawBlocks();autoSave();return}
 let text=join(q.block.text,rest);
 if(fits(q.block,text)){q.block.text=text;paint(q);autoSave();return}
 // Preserve the entire final phrase: move overflow to a new page appended to the letter.
 let words=rest.match(/\S+\s*/g)||[rest],guard=0;
 while(words.length&&guard++<200){
  let low=0,high=words.length;while(low<high){let mid=Math.ceil((low+high)/2);if(fits(q.block,join(q.block.text,words.slice(0,mid).join(''))))low=mid;else high=mid-1}
  if(low){q.block.text=join(q.block.text,words.splice(0,low).join('').trimEnd());paint(q)}
  if(!words.length)break;
  collectPages();pages.push('');page=pages.length-1;loadPage();setInlineText(true);
  const old=q.block;const next={...old,page,x:5,y:0,width:90,text:'',aligned:true};blocks.push(next);selected=blocks.length-1;q.block=next;drawBlocks();
  if(!fits(next,words[0])){next.text=words.splice(0,1)[0].trimEnd();paint(q)}
 }
 if(words.length){q.block.text=join(q.block.text,words.join(''));paint(q)}
 autoSave();state(t('Ti sto ascoltando… · Nuova pagina','Listening… · New page'))
}
function finish(q,message){
 if(q!==session)return;clearTimeout(q.timeout);paint(q);session=null;state(message||t('Dettatura terminata. Puoi correggere il testo.','Dictation finished. You can edit the text.'));if(q.block?.text)autoSave()
}
function requestStop(immediate=false){
 const q=session;if(!q)return;
 if(immediate){session=null;clearTimeout(q.timeout);try{q.native?window.AndroidDictation.cancel(q.id):q.rec.abort()}catch{};state(t('Dettatura terminata.','Dictation finished.'));const idx=blocks.indexOf(q.block),node=el('typedOverlay').querySelector('[data-block-index="'+idx+'"]');if(node)node.textContent=q.block.text;if(q.block?.text)autoSave();return}
 if(q.stopping)return;q.stopping=true;state(t('Completamento frase…','Finishing phrase…'));try{q.native?window.AndroidDictation.stop(q.id):q.rec.stop()}catch{finish(q)}
 q.timeout=setTimeout(()=>{if(session===q)requestStop(true)},4500)
}
function speechError(code){const messages={
 'not-allowed':t('Microfono non autorizzato.','Microphone permission denied.'),'service-not-allowed':t('Servizio vocale non disponibile.','Speech service unavailable.'),'audio-capture':t('Microfono non disponibile.','Microphone unavailable.'),'no-speech':t('Nessuna voce riconosciuta. Riprova.','No speech recognized. Try again.'),'network':t('Errore di rete del servizio vocale.','Speech service network error.'),'disconnected':t('Il servizio vocale si è disconnesso. Il testo confermato è salvato; premi Inizia per riprendere.','Speech service disconnected. Confirmed text is saved; press Start to resume.'),'busy':t('Servizio vocale occupato. Riprova.','Speech service busy. Try again.')};return messages[code]||t('Dettatura non disponibile: ','Dictation unavailable: ')+code}
window.lftDictationEvent=(id,type,value)=>{const q=session;if(!q||!q.native||q.id!==id)return;if(type==='ready')state(t('Ti sto ascoltando…','Listening…'));else if(type==='retry'){paint(q);state(t('Riconnessione al servizio vocale…','Reconnecting to speech service…'))}else if(type==='partial')paint(q,value);else if(type==='final')commit(q,value);else if(type==='end')finish(q);else if(type==='error')finish(q,speechError(value))};
function start(){
 if(session||el('editor').hidden)return;
 const native=!!window.AndroidDictation?.start,SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!native&&!SR){state(t('Dettatura non supportata da questo browser. Usa Chrome o il microfono della tastiera.','Dictation unavailable in this browser. Use Chrome or your keyboard microphone.'));return}
 if(!confirm(t('La dettatura usa il servizio vocale del dispositivo o del browser, che potrebbe elaborare la voce online. L’app conserva solo il testo, non l’audio. Continuare?','Dictation uses your device or browser speech service, which may process speech online. The app keeps only text, not audio. Continue?')))return;
 if(edit<0&&freeLimit('letter'))return;
 const active=document.activeElement,idx=Number(active?.dataset?.blockIndex),existing=active?.isContentEditable&&Number.isInteger(idx)?blocks[idx]:null;
 if(active?.isContentEditable)active.blur();
 el('scrollTool').click();setInlineText(true);compactPanel('text');
 const b=existing&&existing.page===page?existing:insertAlignedText(null,false);if(!b)return;selected=blocks.indexOf(b);drawBlocks();
 const q={id:String(++seq),book,block:b,native,stopping:false,timeout:null};session=q;state(t('Attivazione microfono…','Starting microphone…'));
 if(native){try{window.AndroidDictation.start(q.id,lang.value)}catch(e){finish(q,e.message)}return}
 try{
  const rec=new SR();q.rec=rec;rec.lang=lang.value;rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=1;
  rec.onstart=()=>{if(q===session)state(t('Ti sto ascoltando…','Listening…'))};
  rec.onresult=e=>{if(!valid(q))return;let partial='';for(let i=e.resultIndex;i<e.results.length;i++){const value=e.results[i][0]?.transcript||'';if(e.results[i].isFinal)commit(q,value);else partial=join(partial,value)}paint(q,partial)};
  rec.onerror=e=>finish(q,q.stopping?undefined:speechError(e.error));rec.onend=()=>finish(q);
  rec.start()
 }catch(e){finish(q,e.message)}
}
tool.onclick=()=>{if(session){requestStop();return}if(bar.hidden){state(t('Scegli la lingua e premi Inizia.','Choose a language and press Start.'));start()}else start()};
stop.onclick=()=>session?requestStop():start();floatingStop.onclick=()=>requestStop();
// Scrolling the sheet or toolbar must not cancel speech. Stop only on deliberate editor changes.
document.addEventListener('click',e=>{if(!session)return;if(e.target.closest('#dictateTool,#dictationBar,#dictationFloatingStop'))return;if(e.target.closest('#scrollTool')){e.preventDefault();e.stopImmediatePropagation();return}if(e.target.closest('#compactTools button,#inlineOptions button,#editorTop button,#prevPage,#nextPage,#addPage,#deletePage,#save,#deleteLetter,#backScreen,#vmLetterAudio button'))requestStop(true)},true);
for(const event of ['input','change'])document.addEventListener(event,e=>{if(session&&e.target.closest('#inlineOptions,#title,#date'))requestStop(true)},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)requestStop(true)});
window.LFTDictation=Object.freeze({active:()=>!!session,stopNow:()=>requestStop(true)});
let uiLang=document.documentElement.lang;new MutationObserver(()=>{if(uiLang===document.documentElement.lang)return;uiLang=document.documentElement.lang;if(session)requestStop(true);bar.hidden=true;status.textContent='';labels()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});labels();
})();