/* ===== v55 ===== */
/* Offline pages keep an honest, public title. With no connection the app shell (the only cached document) can't know
   about pages it didn't load, so instead of "Page not found" (a project, the contact form, any page the app can't
   draw without the network) it says "You're offline", with Try again; coming back online reloads the page by itself.
   The guest invoice link's offline card (v52) gets the public title "Invoice link · Sawyer" instead of the home title. */
const V55OFF=()=>typeof navigator!=="undefined"&&navigator.onLine===false;
if(VIEWS.notfound){const onf=VIEWS.notfound;VIEWS.notfound=function(){if(V55OFF())return`<section class="page narrow" id="off55">${empty("map","You're offline","This page needs a connection. It opens as soon as you're back online.",`<button class="btn primary" id="off55Go">Try again</button> <a class="btn" href="/">Go home</a>`)}</section>`;return onf.apply(this,arguments)}}
if(typeof sawyerTitle==="function"){const st55=sawyerTitle;sawyerTitle=function(v,p){try{if(typeof document!=="undefined"){if(document.getElementById("off55"))return"You're offline · __BRAND__";if(v==="i"&&document.getElementById("i52"))return"Invoice link · __BRAND__"}}catch(e){}return st55.apply(this,arguments)}}
if(typeof document!=="undefined"){
 {const or=render;render=function(){const r=or.apply(this,arguments);try{const t=document.getElementById("off55")?"You're offline · __BRAND__":(document.getElementById("i52")?"Invoice link · __BRAND__":"");if(t){if(document.title!==t)document.title=t;const h=document.querySelector("#app h1[data-h13]");if(h)h.textContent=t.split(" · ")[0]}const b=document.getElementById("off55Go");if(b&&!b.dataset.w)b.dataset.w=1,b.onclick=()=>location.reload()}catch(e){}return r}}
 addEventListener("online",()=>{if(document.getElementById("off55"))location.reload()});
}
