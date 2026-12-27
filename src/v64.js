/* ===== v64: visual facelift + QA v62 swarm batch 3 (SW-143..149, SW-131 redirects) — Dec 17 2026 ===== */
/* (1) SW-144 photo pools and per-page de-duplication live in v19.js (V19EX / v19CardImg); project photos in projArt (app.html). */
/* (2) Facelift: every pro card states its trust checks in one line (Licensed / Insured / N verified reviews), only the ones
   that are true today (a lapsed insurance date drops "Insured"). Same on the Home "Top-rated pros" cards. */
function v64Trust(u){if(!u)return "";let n=0;try{n=(typeof rating==="function"?rating(u.id).n:0)||0}catch(e){}
 const ie=u.insExp?(typeof u.insExp==="number"?u.insExp:Date.parse(u.insExp)):0,a=[];
 if(u.verified||u.license&&u.licVerified)a.push("Licensed");if((u.verified||u.insurance)&&(!ie||isNaN(ie)||ie>Date.now()))a.push("Insured");if(n)a.push(n+" verified review"+(n===1?"":"s"));
 return a.length?'<ul class="tr64" aria-label="Trust checks">'+a.map(x=>'<li>'+I("check",12)+'<span>'+esc(x)+'</span></li>').join("")+'</ul>':""}
if(typeof PROCARD==="function"){const oc=PROCARD;PROCARD=function(x){const h=oc.apply(this,arguments);try{const t=v64Trust(x&&x.u);if(!t)return h;const i=h.indexOf('<div class="pc-foot">');return i<0?h:h.slice(0,i)+t+h.slice(i)}catch(e){return h}}}

/* (3) Home: no photo twice. The homeowner call-to-action used the same house-at-dusk photo as a sample story, and the pro
   call-to-action repeated pro-1 (also a story and, before (1), a Handyman card). */
if(typeof VIEWS!=="undefined"&&VIEWS.home){const oh=VIEWS.home;VIEWS.home=function(){p64Reset();P64.q=1;["t-plumbing","t-electrical","t-hvac","t-roofing","t-remodel","t-painting","pro-1","pro-2","tr-panel","home-ext","tr-wire","x-windows","hero"].forEach(n=>{P64.used["/img/"+n+".webp"]=1});let h;try{h=oh.apply(this,arguments)}finally{p64Reset()}try{
 h=h.replace(/(<a class="v4cta" href="[^"]*post[^"]*">)<img[^>]*>/,(m,a)=>a+'<img class="" src="/img/x-windows.webp" alt="Installer fitting a new window in a finished home" loading="lazy" decoding="async">');
 h=h.replace(/(<a class="v4cta" href="[^"]*join[^"]*">)<img[^>]*>/,(m,a)=>a+'<img class="" src="/img/pro-2.webp" alt="A smiling pro at work on an interior wall" loading="lazy" decoding="async">');
 h=h.replace(/(<a class="v4pro" href="[^"]*?pro\/([\w-]+)"[^>]*>[\s\S]*?)(<\/div><\/a>)/g,(m,a,id,c)=>{let u=null;try{u=U(id)}catch(e){}return a+(u?v64Trust(u):"")+c})}catch(e){}return h}}

/* (4) SW-145 (VIS-3): projects show real job-site photos instead of line drawings, matched to the project (pool build, pole
   barn, kitchen, waterfront deck & seawall, or keywords in a custom project's title). The project page hero loads it first. */
if(typeof VIEWS!=="undefined"&&VIEWS.project){const op=VIEWS.project;VIEWS.project=function(){let h=op.apply(this,arguments);try{h=h.replace(/(<div class="upj-art"><img class="art pj64"[^>]*?) loading="lazy"/,'$1 fetchpriority="high"');
   /* v66 (QA v65 rec. 4): the hero photo is 4:3 (1280x960 for p1-p4); declare that ratio instead of 800x533 (3:2) */
   h=h.replace(/(<div class="upj-art"><img class="art pj64"[^>]*?) width="800" height="533"/,'$1 width="1280" height="960"')}catch(e){}return h}}

/* (5) SW-143 (VIS-1): site search (#sk8, Ctrl/Cmd K) understands services. It indexes every sub-service ("Water heaters",
   "Tankless water heaters"...) as a "Services" result that opens the request form pre-picked, the price guide jobs
   ("Replace a water heater") and the sub-trade quote checks, and each pro also matches its trade's services and everyday
   words (plumber, electrician, roofer...). Every word of the query matches by prefix or part ("water heat" finds water
   heaters). With no match it offers "Search pros for ..." (Enter) instead of a dead end, and the placeholder fits the
   visitor (signed out: "Search pros, trades or towns"; no invoices or customers for people who have none). */
const V64SYN={Plumbing:"plumber",Electrical:"electrician",HVAC:"heating cooling ac",Roofing:"roofer",Carpentry:"carpenter",Remodeling:"remodeler contractor",Painting:"painter",Landscaping:"landscaper lawn yard",Handyman:"repairs","Concrete & Masonry":"mason cement",Excavation:"excavator dig",Fencing:"fence"};
function v64Cats(){return typeof CATS!=="undefined"&&CATS&&!Array.isArray(CATS)?CATS:{}}
if(typeof v8Index==="function"){const oi=v8Index;v8Index=function(){const R=oi();try{const CT=v64Cats(),add=[];
 for(const t of Object.keys(CT)){const subs=CT[t];if(!Array.isArray(subs))continue;const syn=V64SYN[t]||"";
  subs.forEach(s=>add.push({g:"Services",t:s,s:t+" · get up to 3 free quotes",l:href("post",null,{cat:t,sub:s}),ic:"wrench",k:(s+" "+t+" "+syn).toLowerCase()}))}
 const P=typeof P11EX!=="undefined"?P11EX:{};for(const t of Object.keys(P))(P[t]||[]).forEach(e=>add.push({g:"Price guide",t:e[0],s:t+" · typical cost near you",l:href("prices",null,{cat:t}),ic:"dollar",k:(e[0]+" "+t+" price cost how much "+(V64SYN[t]||"")).toLowerCase()}));
 if(typeof V25SUB!=="undefined")for(const t of Object.keys(CT))(CT[t]||[]).forEach(s=>{if(V25SUB[s])add.push({g:"Price guide",t:s+": check a quote",s:t+" · is my price fair?",l:href("prices",null,{qc:s}),ic:"dollar",k:(s+" "+t+" price cost quote check fair").toLowerCase()})});
 R.forEach(r=>{if(r.g==="Pros"){const t=String(r.s||"").split(" · ")[0];if(CT[t])r.k+=" "+((CT[t]||[]).join(" ")+" "+(V64SYN[t]||"")).toLowerCase()}});
 let i=R.findIndex(r=>r.g!=="Go to"&&r.g!=="Do");if(i<0)i=R.length;R.splice(i,0,...add)}catch(e){}return R}}
if(typeof v8Palette==="function"){const op=v8Palette;v8Palette=function(){const r=op.apply(this,arguments);try{const d=document.getElementById("pal8"),q=d&&d.querySelector("#pal8q"),ul=d&&d.querySelector("#pal8l");if(!q||!ul||q.dataset.v64)return r;q.dataset.v64="1";q.setAttribute("maxlength","100");
 const m=me();q.placeholder=!m?"Search pros, trades or towns":(typeof v7Pro==="function"&&v7Pro(m))?"Search jobs, invoices, customers…":"Search pros, services or jobs…";
 const fb=()=>{const n=ul.querySelector(".pal8-none");if(!n)return;const v=q.value.trim().slice(0,100);n.textContent='No exact matches for "'+v+'".';
  ul.insertAdjacentHTML("beforeend",'<li role="option" id="pal8o0" aria-selected="true" class="on" data-v64f>'+I("search",16)+'<span><b>Search pros for "'+esc(v)+'"</b><small>Every pro near you that matches</small></span></li>');q.setAttribute("aria-activedescendant","pal8o0")};
 const go=()=>{const v=q.value.trim().slice(0,100);d.remove();document.body.classList.remove("pal8-open");location.hash=href("find",null,{q:v})};
 q.addEventListener("input",fb);q.addEventListener("keydown",e=>{if(e.key==="Enter"&&ul.querySelector("[data-v64f]")){e.preventDefault();go()}else if(/^Arrow/.test(e.key))fb()});
 ul.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("[data-v64f]"))go()})}catch(e){}return r}}

/* SW-129 (v63 retest): every search box carries maxlength=100 in its markup from the first paint (not only once focused) */
if(typeof render==="function"&&typeof document!=="undefined"){const or2=render;render=function(){const r=or2.apply(this,arguments);try{document.querySelectorAll('input[type=search]:not([maxlength]),input[name=q]:not([maxlength])').forEach(i=>i.setAttribute("maxlength","100"))}catch(e){}return r}}
/* (6) SW-148 (VIS-8): a signed-out /msgs/* is only a sign-in card, so the phone tab bar stays (it was hidden on every
   /msgs page for the composer). SW-147 (VIS-6): /login and /signin land on /signup?mode=signin, titled "Sign in". */
if(typeof document!=="undefined"&&typeof render==="function"){const or=render;render=function(){const r=or.apply(this,arguments);try{const b=document.body;if(b&&typeof ROUTE!=="undefined"&&ROUTE){
 if(ROUTE.v==="msgs"&&!me())b.setAttribute("data-so64","");else b.removeAttribute("data-so64");
 if(ROUTE.v==="signup"&&ROUTE.q&&ROUTE.q.mode==="signin"&&!me()){const t="Sign in · __BRAND__";if(document.title!==t)document.title=t}}}catch(e){}return r}}

/* v69 (QA v68 idea 1): offline with no saved public state (client-pre.js sawyer_pub69), /find has no pros to show, so it
   says "This list needs a connection" instead of "0 pros" and "No pros match those filters", which read as a real result. */
if(typeof document!=="undefined"&&typeof VIEWS!=="undefined"&&VIEWS.find){const of69=VIEWS.find;VIEWS.find=function(p,q){let h=of69.call(this,p,q);
 try{if(window.__off69==="none"&&!(DB&&DB.users&&DB.users.length)&&(navigator.onLine===false||document.documentElement.hasAttribute("data-off56"))){
  h=h.replace(/<p class="count"([^>]*)>[\s\S]*?<\/p>/,'<p class="count"$1>Pro list unavailable offline</p>');
  const msg=empty("search","This list needs a connection","The pros list hasn't been saved on this device yet. It loads as soon as you're back online.",'<a class="btn primary" href="">Try again</a>');
  h=h.replace(/<div class="empty[\s\S]*?<\/div>(?=\s*(?:<\/div>|<section|<div class="ctaband"))/,()=>msg);
  if(!h.includes("This list needs a connection"))h=h.replace(/(<div class="fx-main">)/,x=>x+msg)}}catch(e){}
 return h}}
