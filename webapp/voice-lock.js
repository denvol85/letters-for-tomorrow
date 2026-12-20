/* Encrypted portable voice file v1. No password or plaintext is uploaded. */
(()=>{
'use strict';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),magic=enc.encode('LFTVOICE1'),limit=256*1024*1024,iterations=600000;
function readBytes(blob){if(typeof blob.arrayBuffer==='function')return Promise.resolve().then(()=>blob.arrayBuffer()).catch(()=>readLegacy(blob));return readLegacy(blob)}
function readLegacy(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||Error('Cannot read audio'));reader.onabort=()=>reject(Error('Read cancelled'));reader.readAsArrayBuffer(blob)})}
function passwordOk(p){return typeof p==='string'&&Array.from(p).length>=12&&p.length<=1024}
async function derive(p,salt){if(!passwordOk(p))throw Error('Use a password of at least 12 characters');const base=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encryptV1(blob,password){
 if(!(blob instanceof Blob)||!blob.size||blob.size>limit)throw Error('Audio size not supported (maximum 256 MB)');
 const mime=enc.encode(blob.type||'application/octet-stream');if(mime.length>1024)throw Error('Invalid MIME type');
 const plain=new Uint8Array(2+mime.length+blob.size);new DataView(plain.buffer).setUint16(0,mime.length);plain.set(mime,2);plain.set(new Uint8Array(await readBytes(blob)),2+mime.length);
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const header=new Uint8Array(magic.length+28);header.set(magic);header.set(salt,magic.length);header.set(iv,magic.length+16);
 try{const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header},await derive(password,salt),plain);return new Blob([header,cipher],{type:'application/octet-stream'})}finally{plain.fill(0)}
}
async function decryptV1(blob,password){
 const h=magic.length+28;if(!(blob instanceof Blob)||blob.size<h+19||blob.size>limit+2048)throw Error('Invalid protected audio file');
 const bytes=new Uint8Array(await readBytes(blob));if(!magic.every((v,i)=>bytes[i]===v))throw Error('Not a Letters for Tomorrow protected audio file');
 const header=bytes.slice(0,h),salt=header.slice(magic.length,magic.length+16),iv=header.slice(magic.length+16);
 const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:header},await derive(password,salt),bytes.subarray(h)));
 try{const len=new DataView(plain.buffer).getUint16(0);if(!len||len>1024||plain.length<=2+len)throw Error('Invalid audio payload');let mime=dec.decode(plain.subarray(2,2+len));if(!/^audio\/[a-z0-9.+-]+(?:;[a-z0-9= ._-]+)?$/i.test(mime))mime='application/octet-stream';return new Blob([plain.subarray(2+len)],{type:mime})}finally{plain.fill(0)}
}
// Version 2 uses a random data key with independent password and recovery wraps.
const magic2=enc.encode('LFTVOICE2'),headSize=61,wrapSize=48;
const hex=b=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
function recoveryCode(){return hex(crypto.getRandomValues(new Uint8Array(16))).toUpperCase().match(/.{4}/g).join('-')}
function recoveryBytes(code){const raw=String(code||'').replace(/[\s-]/g,'');if(!/^[a-f0-9]{32}$/i.test(raw))throw Error('Invalid recovery code');return Uint8Array.from(raw.match(/../g),v=>parseInt(v,16))}
function recoveryOk(code){try{recoveryBytes(code);return true}catch{return false}}
async function recoveryKey(code){const bytes=recoveryBytes(code);try{return await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',bytes),'AES-GCM',false,['encrypt','decrypt'])}finally{bytes.fill(0)}}
async function encrypt(blob,password,code){
 if(!code)return encryptV1(blob,password);
 if(!(blob instanceof Blob)||!blob.size||blob.size>limit)throw Error('Audio size not supported (maximum 256 MB)');
 const mime=enc.encode(blob.type||'application/octet-stream');if(mime.length>1024)throw Error('Invalid MIME type');
 const plain=new Uint8Array(2+mime.length+blob.size);new DataView(plain.buffer).setUint16(0,mime.length);plain.set(mime,2);plain.set(new Uint8Array(await readBytes(blob)),2+mime.length);
 const header=new Uint8Array(headSize);header.set(magic2);header.set(crypto.getRandomValues(new Uint8Array(52)),9);
 const salt=header.slice(9,25),dataIV=header.slice(25,37),passwordIV=header.slice(37,49),recoveryIV=header.slice(49,61),raw=crypto.getRandomValues(new Uint8Array(32));
 try{
  const dataKey=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
  const pwWrap=await crypto.subtle.encrypt({name:'AES-GCM',iv:passwordIV,additionalData:header},await derive(password,salt),raw);
  const recWrap=await crypto.subtle.encrypt({name:'AES-GCM',iv:recoveryIV,additionalData:header},await recoveryKey(code),raw);
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:dataIV,additionalData:header},dataKey,plain);
  return new Blob([header,pwWrap,recWrap,cipher],{type:'application/octet-stream'})
 }finally{plain.fill(0);raw.fill(0)}
}
async function decrypt(blob,secret,recovery=false){
 if(!(blob instanceof Blob)||blob.size>limit+2048)throw Error('Invalid protected audio file');
 const prefix=new Uint8Array(await readBytes(blob.slice(0,9)));
 if(!magic2.every((v,i)=>prefix[i]===v)){if(recovery)throw Error('Recovery not supported for this file');return decryptV1(blob,secret)}
 if(blob.size<headSize+wrapSize*2+19)throw Error('Invalid protected audio file');
 const bytes=new Uint8Array(await readBytes(blob)),header=bytes.slice(0,headSize),salt=header.slice(9,25),dataIV=header.slice(25,37);
 const key=recovery?await recoveryKey(secret):await derive(secret,salt),iv=recovery?header.slice(49,61):header.slice(37,49),start=headSize+(recovery?wrapSize:0);
 const raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:header},key,bytes.subarray(start,start+wrapSize)));
 let plain;try{const dataKey=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:dataIV,additionalData:header},dataKey,bytes.subarray(headSize+wrapSize*2)));const len=new DataView(plain.buffer).getUint16(0);if(!len||len>1024||plain.length<=2+len)throw Error('Invalid audio payload');let mime=dec.decode(plain.subarray(2,2+len));if(!/^audio\/[a-z0-9.+-]+(?:;[a-z0-9= ._-]+)?$/i.test(mime))mime='application/octet-stream';return new Blob([plain.subarray(2+len)],{type:mime})}finally{raw.fill(0);plain?.fill(0)}
}
window.LFTVoiceLock=Object.freeze({encrypt,decrypt,passwordOk,recoveryCode,recoveryOk,readBytes});
})();