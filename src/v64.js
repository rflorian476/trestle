/* ===== v64: visual facelift + QA v62 swarm batch 3 (SW-143..149, SW-131 redirects) — Dec 17 2026 ===== */
/* (1) SW-144 (VIS-2): trade-accurate, de-duplicated card photos. Each trade has its own pool of real photos (no more house at
   dusk for Excavation, Carpentry or Concrete), and one page never shows the same photo twice: a card takes the first photo of
   its trade nobody on the page used yet. When a trade's pool runs out it falls back to a neutral job-site photo labeled
   "Example of job-site work" instead of a wrong-trade picture. A pro's own uploaded photos always come first. */
const V64EX={
 Electrical:["t-electrical","tr-wire","tr-panel","hero"],
 Plumbing:["t-plumbing","g-water-heater","g-pipe-wrench","g-wall-pipes","g-copper","g-drain","g-radiator","g-shower"],
 HVAC:["t-hvac","x-hvac-2","g-radiator"],
 Roofing:["t-roofing","x-roof-2"],
 Remodeling:["t-remodel","g-shower","x-drywall"],
 Painting:["t-painting","x-paint-2"],
 Carpentry:["x-carpentry","x-deck","x-flooring"],
 Flooring:["x-flooring"],
 Landscaping:["pro-3","x-fence"],
 "Solar & Energy":["tr-solar","tr-solar2"],
 Handyman:["x-drywall","pro-2","x-windows","pro-1"],
 "Concrete & Masonry":["x-concrete"],
 Excavation:["x-concrete"],
 Fencing:["x-fence","pro-3"],
 "Decks & Docks":["x-deck"],
 "Siding & Exterior":["home-ext","x-windows"],
 "Windows & Glass":["x-windows"],
 "Drywall & Plaster":["x-drywall","x-paint-2"],
 Cleaning:["t-remodel","g-shower"],
 "Pools & Hot Tubs":["x-deck","x-concrete"],
 "Well & Water":["g-pipe-wrench","g-water-heater","t-plumbing"],
 Insulation:["x-drywall","x-carpentry"],
 "Appliance Repair":["g-water-heater","t-hvac"],
 "Property Management":["home-ext","t-remodel","x-windows"],
 "Snow Removal":["tr-road"]};
const V64GEN=["pro-1","pro-2","tr-road"];
// profile galleries (v19ExList) use the same trade-accurate lists; each trade keeps its first photo
if(typeof V19EX!=="undefined")for(const k of Object.keys(V64EX)){const own=(V19EX[k]||[]).map(s=>s.replace(/^\/img\/|\.webp$/g,""));const first=own[0]&&V64EX[k].includes(own[0])?own[0]:V64EX[k][0];
 V19EX[k]=[first].concat(V64EX[k].filter(x=>x!==first)).map(x=>"/img/"+x+".webp")}
let P64={used:{},ids:{},q:0};
function p64Reset(){P64={used:{},ids:{},q:0}}
function v64Pick(u){const id=String((u&&u.id)||"x");if(P64.ids[id])p64Reset();
 if(!P64.q&&typeof setTimeout==="function"){P64.q=1;setTimeout(p64Reset,0)}
 const list=V64EX[u&&u.trade]||[];let n=list.find(s=>!P64.used[s]),gen=false;
 if(!n){n=V64GEN.find(s=>!P64.used[s]);gen=true}
 if(!n){n=list[0]||V64GEN[0];gen=!list.length}
 P64.used[n]=1;P64.ids[id]=n;return{src:"/img/"+n+".webp",gen}}
function v64CardImg(u){const own=typeof v19OwnPhotos==="function"?v19OwnPhotos(u)[0]:null;
 if(own)return '<img class="art v4art" src="'+esc(own.src)+'" alt="'+esc(own.cap||"")+'" loading="lazy" decoding="async">';
 const k=v64Pick(u||{});const label=k.gen?"Example of job-site work":"Example of "+((u&&u.trade)||"trade")+" work";
 return '<img class="art v4art" src="'+esc(k.src)+'" alt="" loading="lazy" decoding="async"><span class="v19-ex">'+esc(label)+'</span>'}
if(typeof v13CardImg==="function")v13CardImg=v64CardImg;
if(typeof v19CardImg==="function")v19CardImg=v64CardImg;

/* (2) Facelift: every pro card states its trust checks in one line (Licensed / Insured / N verified reviews), only the ones
   that are true today (a lapsed insurance date drops "Insured"). Same on the Home "Top-rated pros" cards. */
function v64Trust(u){if(!u)return "";let n=0;try{n=(typeof rating==="function"?rating(u.id).n:0)||0}catch(e){}
 const ie=u.insExp?(typeof u.insExp==="number"?u.insExp:Date.parse(u.insExp)):0,a=[];
 if(u.verified||u.license&&u.licVerified)a.push("Licensed");if((u.verified||u.insurance)&&(!ie||isNaN(ie)||ie>Date.now()))a.push("Insured");if(n)a.push(n+" verified review"+(n===1?"":"s"));
 return a.length?'<ul class="tr64" aria-label="Trust checks">'+a.map(x=>'<li>'+I("check",12)+'<span>'+esc(x)+'</span></li>').join("")+'</ul>':""}
if(typeof PROCARD==="function"){const oc=PROCARD;PROCARD=function(x){const h=oc.apply(this,arguments);try{const t=v64Trust(x&&x.u);if(!t)return h;const i=h.indexOf('<div class="pc-foot">');return i<0?h:h.slice(0,i)+t+h.slice(i)}catch(e){return h}}}

/* (3) Home: no photo twice. The homeowner call-to-action used the same house-at-dusk photo as a sample story, and the pro
   call-to-action repeated pro-1 (also a story and, before (1), a Handyman card). */
if(typeof VIEWS!=="undefined"&&VIEWS.home){const oh=VIEWS.home;VIEWS.home=function(){p64Reset();P64.q=1;["t-plumbing","t-electrical","t-hvac","t-roofing","t-remodel","t-painting","pro-1","pro-2","tr-panel","home-ext","tr-wire","x-windows","hero"].forEach(n=>{P64.used[n]=1});let h;try{h=oh.apply(this,arguments)}finally{p64Reset()}try{
 h=h.replace(/(<a class="v4cta" href="[^"]*post[^"]*">)<img[^>]*>/,(m,a)=>a+'<img class="" src="/img/x-windows.webp" alt="Installer fitting a new window in a finished home" loading="lazy" decoding="async">');
 h=h.replace(/(<a class="v4cta" href="[^"]*join[^"]*">)<img[^>]*>/,(m,a)=>a+'<img class="" src="/img/pro-2.webp" alt="A smiling pro at work on an interior wall" loading="lazy" decoding="async">');
 h=h.replace(/(<a class="v4pro" href="[^"]*?pro\/([\w-]+)"[^>]*>[\s\S]*?)(<\/div><\/a>)/g,(m,a,id,c)=>{let u=null;try{u=U(id)}catch(e){}return a+(u?v64Trust(u):"")+c})}catch(e){}return h}}

/* (4) SW-145 (VIS-3): projects show real job-site photos instead of line drawings, matched to the project (pool build, pole
   barn, kitchen, waterfront deck & seawall, or keywords in a custom project's title). The project page hero loads it first. */
const PJ64={pool:["x-concrete","Concrete crew pouring on a residential build site"],barn:["x-carpentry","Carpenters framing a timber post-frame building"],kitchen:["t-remodel","A bright, finished kitchen with white cabinets"]};
const PJ64K=[[/deck|dock|seawall/i,"x-deck","A finished waterfront deck with railings"],[/roof/i,"t-roofing","Roofers installing a new roof"],[/bath|shower/i,"g-shower","A finished walk-in shower"],[/solar/i,"tr-solar2","Installer setting solar panels"],[/paint/i,"t-painting","Painter rolling an interior wall"],[/fenc/i,"x-fence","Crew building a wood fence"],[/floor/i,"x-flooring","Installer laying hardwood flooring"],[/window/i,"x-windows","Installer fitting a new window"],[/electric|panel|wiring|data hall/i,"tr-panel","Electricians setting up a panel on a job site"],[/\b(hvac|furnace|heating|air condition)/i,"x-hvac-2","HVAC tech servicing an outdoor unit"],[/plumb|pipe/i,"t-plumbing","Plumber fitting pipes"],[/concrete|slab|driveway|patio|pool|foundation/i,"x-concrete","Concrete crew on a residential build site"],[/barn|framing|frame|shop|garage|addition/i,"x-carpentry","Carpenters framing a timber building"],[/kitchen|remodel|renovat/i,"t-remodel","A bright, finished kitchen"]];
function pj64Pick(type,title){if(PJ64[type])return PJ64[type];const t=String(title||"");for(const [re,n,alt] of PJ64K)if(re.test(t))return[n,alt];return["pro-1","A contractor on a job site"]}
if(typeof projArt==="function"){const opa=projArt;projArt=function(type,title){try{const [n,alt]=pj64Pick(type,title);return '<img class="art pj64" src="/img/'+n+'.webp" alt="'+esc(alt)+'" width="800" height="533" loading="lazy" decoding="async">'}catch(e){return opa.apply(this,arguments)}}}
if(typeof VIEWS!=="undefined"&&VIEWS.project){const op=VIEWS.project;VIEWS.project=function(){let h=op.apply(this,arguments);try{h=h.replace(/(<div class="upj-art"><img class="art pj64"[^>]*?) loading="lazy"/,'$1 fetchpriority="high"')}catch(e){}return h}}

/* (5) SW-143 (VIS-1): site search (#sk8, Ctrl/Cmd K) understands services. It indexes every sub-service ("Water heaters",
   "Tankless water heaters"...) as a "Services" result that opens the request form pre-picked, the price guide jobs
   ("Replace a water heater") and the sub-trade quote checks, and each pro also matches its trade's services and everyday
   words (plumber, electrician, roofer...). Every word of the query matches by prefix or part ("water heat" finds water
   heaters). With no match it offers "Search pros for ..." (Enter) instead of a dead end, and the placeholder fits the
   visitor (signed out: "Search pros, trades or towns"; no invoices or customers for people who have none). */
const V64SYN={Plumbing:"plumber plumbers pipes leak water toilet faucet",Electrical:"electrician electricians wiring power outlet",HVAC:"heating cooling air conditioning ac furnace hvac tech",Roofing:"roofer roofers roof leak",Carpentry:"carpenter carpenters wood trim",Remodeling:"remodeler remodelers contractor renovation",Painting:"painter painters paint",Flooring:"floors floor installer",Landscaping:"landscaper landscapers lawn yard garden",Handyman:"handyman handymen odd jobs repairs fix","Concrete & Masonry":"concrete mason masonry brick cement","Decks & Docks":"deck decks dock docks",Fencing:"fence fences fencing",Excavation:"excavator excavators excavating dig dirt","Snow Removal":"snow plow plowing","Siding & Exterior":"siding exterior",Insulation:"insulation insulate attic","Solar & Energy":"solar panels energy","Windows & Glass":"window windows glass","Drywall & Plaster":"drywall plaster sheetrock"};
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
