/* ===== v56 ===== */
/* SW-118 (client half): the app tells the service worker whether someone is signed in, with their first name only, so an
   offline hard reload of a private page (/bills, /invoice/...) shows "You're offline" with the signed-in header instead of
   the guest sign-in wall. Sign-out's "sawyer-clear" drops it. The worker marks the cached shell it serves offline
   (<html data-off56>, with a "You're offline" bar); that shell reloads by itself when the connection is back. */
if(typeof document<"u"&&typeof window<"u"&&typeof navigator<"u"&&document.getElementById){
 let k56=null;
 const tell56=()=>{try{if(!("serviceWorker" in navigator)||window.__out53)return;const u=typeof me==="function"?me():null;const n=u?String(u.name||"").trim().split(/\s+/)[0].slice(0,24):"";const k=u?"1|"+n:"0";if(k===k56)return;k56=k;
  navigator.serviceWorker.ready.then(r=>{r.active&&r.active.postMessage({type:"sawyer-session",on:!!u,n})}).catch(()=>{})}catch(e){}};
 const or56=render;render=function(){const r=or56.apply(this,arguments);if(navigator.onLine!==false&&!document.documentElement.hasAttribute("data-off56"))tell56();return r};
 addEventListener("online",()=>{if(document.documentElement.hasAttribute("data-off56"))location.reload()})}
