/* ===== v55 ===== */
/* Offline (navigator.onLine false; the server prerender never matches), the app shell can't draw pages it never loaded: they say "You're offline" (Try again reloads; so does coming
   back online) instead of "Page not found", with that as the tab title. The /i/ offline card (v52) is titled "Invoice link". */
{const T=()=>typeof navigator<"u"&&navigator.onLine===false&&(document.getElementById("off55")?"You're offline":document.getElementById("i52")?"Invoice link":"");
 const nf=VIEWS.notfound;VIEWS.notfound=function(){return typeof navigator<"u"&&navigator.onLine===false?`<section class="page narrow" id="off55">${empty("map","You're offline","This page opens once you're back online.",'<a class="btn primary" href="">Try again</a>')}</section>`:nf.apply(this,arguments)};
 const st=sawyerTitle;sawyerTitle=function(){const t=T();return t?t+" · __BRAND__":st.apply(this,arguments)};
 if(typeof document<"u"){const or=render;render=function(){const r=or.apply(this,arguments),t=T();if(t){document.title=t+" · __BRAND__";const h=document.querySelector("#app h1[data-h13]");if(h)h.textContent=t}return r};addEventListener("online",()=>document.getElementById("off55")&&location.reload())}}
