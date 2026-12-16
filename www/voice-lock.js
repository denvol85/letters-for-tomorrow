/* Encrypted portable voice file v1. No password or plaintext is uploaded. */
(()=>{
'use strict';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),magic=enc.encode('LFTVOICE1'),limit=256*1024*1024,iterations=600000;
function passwordOk(p){return typeof p==='string'&&Array.from(p).length>=12&&p.length<=1024}
async function derive(p,salt){if(!passwordOk(p))throw Error('Use a password of at least 12 characters');const base=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encrypt(blob,password){
 if(!(blob instanceof Blob)||!blob.size||blob.size>limit)throw Error('Audio size not supported (maximum 256 MB)');
 const mime=enc.encode(blob.type||'application/octet-stream');if(mime.length>1024)throw Error('Invalid MIME type');
 const plain=new Uint8Array(2+mime.length+blob.size);new DataView(plain.buffer).setUint16(0,mime.length);plain.set(mime,2);plain.set(new Uint8Array(await blob.arrayBuffer()),2+mime.length);
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const header=new Uint8Array(magic.length+28);header.set(magic);header.set(salt,magic.length);header.set(iv,magic.length+16);
 try{const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header},await derive(password,salt),plain);return new Blob([header,cipher],{type:'application/octet-stream'})}finally{plain.fill(0)}
}
async function decrypt(blob,password){
 const h=magic.length+28;if(!(blob instanceof Blob)||blob.size<h+19||blob.size>limit+2048)throw Error('Invalid protected audio file');
 const bytes=new Uint8Array(await blob.arrayBuffer());if(!magic.every((v,i)=>bytes[i]===v))throw Error('Not a Letters for Tomorrow protected audio file');
 const header=bytes.slice(0,h),salt=header.slice(magic.length,magic.length+16),iv=header.slice(magic.length+16);
 const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:header},await derive(password,salt),bytes.subarray(h)));
 try{const len=new DataView(plain.buffer).getUint16(0);if(!len||len>1024||plain.length<=2+len)throw Error('Invalid audio payload');let mime=dec.decode(plain.subarray(2,2+len));if(!/^audio\/[a-z0-9.+-]+(?:;[a-z0-9= ._-]+)?$/i.test(mime))mime='application/octet-stream';return new Blob([plain.subarray(2+len)],{type:mime})}finally{plain.fill(0)}
}
window.LFTVoiceLock=Object.freeze({encrypt,decrypt,passwordOk});
})();