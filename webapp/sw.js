// Web-specific offline app shell. Journal data remains in IndexedDB.
const CACHE='lft-web-beta-28';
const ASSETS=["./","./index.html","./privacy.html","./terms.html","./manifest.webmanifest","./icon.svg","./listen.html","./listen.js","./voice-transcribe-worker.js","./trash-guide.js?v=15","./qr-generator.js?v=1","./voice-qr.js?v=4","./voice-lock.js?v=3","./voice-memories.js?v=33","./dictation.js?v=5","./diary-zip.js?v=4","./voice-protected-export.js?v=5","./voice-auto-qr.js?v=8","./drive-recovery.js?v=5","./qr-recovery.js?v=2","./letter-fonts.css?v=1"];
const staticURLs=new Set(ASSETS.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lft-web-beta-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;if(e.request.mode==='navigate'){const u=new URL(e.request.url);if(!staticURLs.has(u.href))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||Response.error())));return}if(!staticURLs.has(e.request.url))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||Response.error())))});

