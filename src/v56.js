/* ===== v56 ===== */
/* SW-118 (client half): the app tells the service worker whether someone is signed in, with their first name only, so an
   offline hard reload of a private page (/bills, /invoice/...) shows "You're offline" with the signed-in header instead of
   the guest sign-in wall. Sign-out's "sawyer-clear" drops it. QA v55 idea 1: while offline the app keeps drawing pages it
   already has in memory; a slim "You're offline" bar (#off56b) now says so. The worker puts the same bar on the cached shell
   it serves offline (<html data-off56>); that shell reloads by itself when the connection is back. */
if(typeof document<"u"&&typeof window<"u"&&typeof navigator<"u"&&document.getElementById){
 let k56=null;const BAR56=`<div id="off56b" role="status" style="background:#0F2A44;color:#F7F6F3;font:600 14px/1.4 'Plus Jakarta Sans','Plus Jakarta Sans Fallback',system-ui,sans-serif;text-align:center;padding:8px 12px">You're offline. Showing what was already loaded.</div>`;
 const tell56=()=>{try{if(!("serviceWorker" in navigator)||window.__out53)return;const u=typeof me==="function"?me():null;const n=u?String(u.name||"").trim().split(/\s+/)[0].slice(0,24):"";const k=u?"1|"+n:"0";if(k===k56)return;k56=k;
  navigator.serviceWorker.ready.then(r=>{r.active&&r.active.postMessage({type:"sawyer-session",on:!!u,n})}).catch(()=>{})}catch(e){}};
 const bar56=()=>{try{const off=navigator.onLine===false||document.documentElement.hasAttribute("data-off56"),b=document.getElementById("off56b");
  if(off&&!b&&document.body)document.body.insertAdjacentHTML("afterbegin",BAR56);else if(!off&&b)b.remove()}catch(e){}};
 const or56=render;render=function(){const r=or56.apply(this,arguments);bar56();if(navigator.onLine!==false&&!document.documentElement.hasAttribute("data-off56"))tell56();return r};
 addEventListener("offline",bar56);addEventListener("online",()=>{if(document.documentElement.hasAttribute("data-off56"))return location.reload();bar56()})}
