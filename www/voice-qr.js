/* QR links are generated locally, never uploaded or checked by this module. */
(()=>{
'use strict';
function clean(value){
 if(typeof value!=='string'||value.trim().length>1000)return '';
 try{
  const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
  const host=u.hostname.toLowerCase(),path=u.pathname;
  const google=host==='drive.google.com'&&(/^\/file\/d\/[A-Za-z0-9_-]+(?:\/|$)/.test(path)||(/^\/(open|uc)\/?$/.test(path)&&/^[A-Za-z0-9_-]+$/.test(u.searchParams.get('id')||'')));
  const one=host==='1drv.ms'&&path.length>1&&!/^\/[fF]\//.test(path)||host==='onedrive.live.com'&&path.length>=1&&!!(u.searchParams.get('id')||u.searchParams.get('resid')||u.searchParams.get('cid'));
  if(!google&&!one)return '';const result=u.href;if(result.length>1000||/[^\x20-\x7e]/.test(result))return '';return result;
 }catch{return ''}
}
const prod='https://letters-for-tomorrow.denise-vollaro1.workers.dev',preview='https://voice-memories-test-letters-for-tomorrow.denise-vollaro1.workers.dev';
function protectedURL(cloud,automatic=false){const url=clean(cloud);if(!url)return '';const origin=(location.origin===preview||location.hostname==='localhost')?preview:prod;return origin+'/listen.html#cloud='+encodeURIComponent(url)+(automatic?'&auto=1':'')}
function playerURL(value){try{const u=new URL(value);return (u.origin===prod||u.origin===preview)&&u.pathname==='/listen.html'&&!u.search&&clean(new URLSearchParams(u.hash.slice(1)).get('cloud'))?u.href:''}catch{return ''}}
function make(value){const url=clean(value)||playerURL(value);if(!url)throw Error('Invalid personal cloud link');if(typeof qrcode!=='function')throw Error('QR encoder unavailable');const qr=qrcode(0,'M');qr.addData(url,'Byte');qr.make();return qr}
function render(ctx,value,x,y,maxSize=360){const qr=make(value),n=qr.getModuleCount(),cell=Math.floor(maxSize/(n+8)),size=(n+8)*cell;if(cell<2)throw Error('QR code too dense');ctx.save();ctx.imageSmoothingEnabled=false;ctx.fillStyle='#ffffff';ctx.fillRect(x,y,size,size);ctx.fillStyle='#000000';for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))ctx.fillRect(x+(c+4)*cell,y+(r+4)*cell,cell,cell);ctx.restore();return size}
window.LFTVoiceQR=Object.freeze({clean,make,render,protectedURL});
})();