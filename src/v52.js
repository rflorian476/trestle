/* ===== v52 ===== */
/* (1) SW-109: signing out never leaves the last signed-in screen up. A.logout (client-post.js) calls v52Out once the
   server has ended the session: the modal and #app are emptied, the address goes to "/" and the public home renders from
   the signed-out state at once; then, after Cache Storage is cleared (or 0.8 s at most), the tab reloads "/" so nothing
   from the old account stays in memory either. The reloaded page says "Signed out". */
function v52Out(cp){if(typeof document==="undefined")return;try{const md=document.getElementById("modal");if(md){md.hidden=true;md.innerHTML=""}const a=document.getElementById("app");if(a)a.innerHTML="";history.replaceState(null,"","/");render()}catch(e){}
 Promise.race([cp||0,new Promise(r=>setTimeout(r,800))]).then(()=>{try{sessionStorage.setItem("v52out","1")}catch(e){}location.replace("/")})}
if(typeof document!=="undefined"){
 try{if(sessionStorage.getItem("v52out")){sessionStorage.removeItem("v52out");setTimeout(()=>toast("Signed out"),300)}}catch(e){}
 /* (2) A signed-out visit to a private page (/office/*, /dash, /invoice/…, also offline) shows the sign-in card, so the
    tab title says so too instead of "The Office · Sawyer". */
 {const or=render;render=function(){const r=or.apply(this,arguments);try{if(ROUTE&&ROUTE.v!=="signup"&&!me()&&document.querySelector("#app #authBox"))document.title="Sign in or join free · __BRAND__"}catch(e){}return r}}
 /* (3) /i/<token> with no connection (or after its one reload still without the bill) says so, with Try again,
    instead of "Opening the link… One moment." forever. Coming back online retries by itself. */
 if(VIEWS.i){const ov=VIEWS.i;VIEWS.i=function(tok){const g=window.__INV48;if(!(g&&g.tok===tok)){let t=0;try{t=sessionStorage.getItem("i48r:"+tok)}catch(e){}const off=navigator.onLine===false;
   if(off||t)return`<section class="page narrow" id="i52">${empty("receipt",off?"You're offline — try again when you're back":"This link didn't open",off?"The invoice opens as soon as you're back online.":"Check your connection and try again.",`<button class="btn primary" id="i52Go">Try again</button>`)}</section>`}return ov.apply(this,arguments)}
  const oa=AFTER.i;AFTER.i=function(tok){const b=document.getElementById("i52Go");if(!b)return oa&&oa.apply(this,arguments);b.onclick=()=>{try{sessionStorage.removeItem("i48r:"+tok)}catch(e){}location.replace("/i/"+encodeURIComponent(tok)+(location.search||""))}}
  addEventListener("online",()=>{const b=document.getElementById("i52Go");if(b)b.click()});addEventListener("offline",()=>{try{if(ROUTE.v==="i"&&!document.getElementById("i52")&&!window.__INV48)render()}catch(e){}})}
 /* (4) /project/<id>?tab=punch on a phone: the punch list opens in view (tabs just under the header) instead of
    below the project hero. Only when the tab isn't on screen already. */
 {const oa=AFTER.project;AFTER.project=function(id,q){const r=oa&&oa.apply(this,arguments);if((q||{}).tab==="punch"&&innerWidth<=760)setTimeout(()=>{try{const t=document.querySelector("#app .utabs");if(!t)return;const y=t.getBoundingClientRect().top;if(y<84||y>innerHeight*.5)scrollTo({top:y+scrollY-84,behavior:"instant"})}catch(e){}},0);return r}}
}
