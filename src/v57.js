/* ===== v57 ===== */
/* QA v56 idea 2: an offline reload of / (or any public page) while signed in. The worker serves the cached public shell (it never
   stores a signed-in page, SW-108), now marked data-s57="<first name>" when the app had told it someone is signed in (v56
   sawyer-session). The app can't load that person's data offline, so it keeps the drawn public page but swaps the guest chrome
   (Sign in / Join as a pro in the header, Sign in in the phone tabs and the menu) for a small signed-in chip: their initial and
   first name, linking to the dashboard (which opens as soon as the connection is back). Nothing else is stored or shown. */
if(typeof document<"u"&&typeof window<"u"&&document.getElementById){
 const nm57=()=>{const d=document.documentElement;if(!d.hasAttribute("data-off56")||!d.hasAttribute("data-s57"))return null;try{if(typeof me==="function"&&me())return null}catch(e){}return String(d.getAttribute("data-s57")||"").trim().slice(0,24)};
 const e57=s=>String(s).replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
 const s57=()=>{try{const n=nm57();if(n===null)return;const ini=n?n.charAt(0).toUpperCase():"✓",lab=n||"Your account";
  const ta=document.querySelector("#top .topact");
  if(ta&&!ta.querySelector(".s57who")){ta.querySelectorAll('a.btn[href="/signup"],a.btn[href="/join"],a.btn[href="#/signup"],a.btn[href="#/join"]').forEach(a=>a.remove());
   const chip=`<a class="acctbtn s57who" href="/dash" aria-label="${e57(lab)}, signed in. Your dashboard opens when you're back online"><span class="avatar sm" style="--h:212" aria-hidden="true">${e57(ini)}</span><span class="hide-s">${e57(lab)}</span></a>`;
   const mb=ta.querySelector("#menuBtn");mb?mb.insertAdjacentHTML("beforebegin",chip):ta.insertAdjacentHTML("beforeend",chip)}
  document.querySelectorAll("#top .mmenu a").forEach(a=>{const h=a.getAttribute("href")||"";if(/^#?\/(signup|join)\b/.test(h)){if(/signup/.test(h)&&!a.closest(".mmenu").querySelector('[data-s57d]')){a.outerHTML='<a href="/dash" data-s57d="">Dashboard</a>'}else a.remove()}});
  const t=document.getElementById("mtabs");if(t)t.querySelectorAll("a").forEach(a=>{const h=a.getAttribute("href")||"";if(!/^#?\/signup\b/.test(h))return;const txt=a.textContent||"";
   if(/Inbox/.test(txt))a.setAttribute("href","/msgs");else{a.setAttribute("href","/dash");for(const nd of a.childNodes)if(nd.nodeType===3&&/Sign in/.test(nd.nodeValue))nd.nodeValue=nd.nodeValue.replace("Sign in","You");a.querySelectorAll("span,b,small").forEach(x=>{if(x.textContent.trim()==="Sign in")x.textContent="You"})}})}catch(e){}};
 const or57=render;render=function(){const r=or57.apply(this,arguments);s57();return r};
 if(typeof SHELL==="function"){const sh57=SHELL;SHELL=function(){const r=sh57.apply(this,arguments);s57();return r}}
 if(typeof natTabs==="function"){const nt57=natTabs;natTabs=function(){const r=nt57.apply(this,arguments);s57();return r}}
 window.__s57=s57}
/* QA v56 idea 3: while a lazy home photo is still on its way, its two-color placeholder (v56 .ph56) gets a slow, light shimmer so
   it reads as loading rather than a stuck block. Only images still loading get .ph57 (so a photo never shimmers once it is
   there); it comes off on load or error. No shimmer at all with prefers-reduced-motion (src/v57.css). */
if(typeof document<"u"&&document.addEventListener){
 const off57=e=>{const t=e.target;if(t&&t.classList&&t.classList.contains("ph57"))t.classList.remove("ph57")};
 document.addEventListener("load",off57,true);document.addEventListener("error",off57,true);
 const ph57=()=>{try{document.querySelectorAll("img.ph56:not(.ph57)").forEach(i=>{if(!(i.complete&&i.naturalWidth))i.classList.add("ph57")})}catch(e){}};
 const or57b=render;render=function(){const r=or57b.apply(this,arguments);ph57();return r};window.__ph57=ph57}
