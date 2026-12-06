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
/* QA deep batch 2 idea 2: tighter photo-to-quote (and price guide) ranges. A "medium fascia" request came back $1,450-$8,650,
   the whole Siding & Exterior spread. (1) More common jobs get their own typical installed cost (added to v14's V14JOBS, so the
   request wizard, price guide, stored job range and quote check keep agreeing). (2) The final range is the usual spread for the
   size picked: a matched job uses the low, middle or high part of its range by size; a trade-wide range keeps its middle; and no
   range is wider than 2.6x (high / low). The breakdown says so. A matched job also keeps the description factors v14 dropped
   (height / access, permit, older home, premium materials, hidden damage; not repair/replace, which the job already says). */
if(typeof V14JOBS!=="undefined")V14JOBS.push([["Siding & Exterior","Carpentry","Roofing"],/fascia|soffit/,600,2400,"fascia and soffit repair"],[["Siding & Exterior","Roofing"],/gutter/,700,2400,"gutter work"],
 [["Siding & Exterior"],/(replace|new|full|whole)\b.{0,24}siding|siding (replace|replacement|install)/,9000,22000,"siding replacement"],[["Siding & Exterior"],/siding/,500,2200,"siding repair"],
 [["Roofing"],/leak|shingle|flashing|repair/,400,1800,"roof repair"],[["Painting"],/exterior|whole house|outside/,3000,8000,"exterior painting"],[["Painting"],/\broom\b|bedroom|interior|\bwalls?\b|ceiling/,400,1400,"interior room painting"],
 [["Drywall & Plaster"],/patch|hole|crack/,200,700,"drywall patch"],[["Plumbing"],/faucet|toilet|clog|drain|disposal/,150,550,"fixture or drain repair"],[["Electrical"],/outlet|switch|fixture|ceiling fan|\blights?\b/,150,650,"outlet, switch or fixture"],
 [["HVAC"],/repair|not (cooling|heating)|tune[- ]?up|service/,200,900,"HVAC repair or tune-up"],[["Decks & Docks"],/new deck|deck (build|install)|build a deck/,8000,24000,"new deck"],[["Decks & Docks"],/deck (repair|boards?)|rotten board/,500,2500,"deck repair"],
 [["Concrete & Masonry"],/tuck ?point|chimney|brick repair/,600,3000,"masonry repair"],[["Windows & Glass"],/window (replace|replacement)|new windows?/,600,1500,"window replacement (each)"]);
if(typeof estimateRange==="function"){const oe57=estimateRange,B57={small:[0,.55],medium:[.2,.75],large:[.45,1],major:[.6,1]};
 estimateRange=function(o){const r=oe57(o);try{o=o||{};if(r.job&&!r.kw57){const d=String(o.desc||"").toLowerCase();let k=1;EST_KW.forEach(([re,x,t],i)=>{if(i!==3&&i!==4&&re.test(d)){k*=x;r.factors.push({k:"From your description: "+t,x})}});if(k!==1){const rd=n=>n<1000?Math.round(n/10)*10:Math.round(n/50)*50;r.low=rd(r.low*k);r.high=rd(r.high*k);r.mult=Math.round(r.mult*k*100)/100}r.kw57=1}const lo=r.low,hi=r.high;if(!(lo>0&&hi>lo*1.6))return r;const b=r.job?B57[o.size]||B57.medium:[.15,.85],R=hi/lo,rd=n=>n<1000?Math.round(n/10)*10:Math.round(n/50)*50;
  let L=lo*Math.pow(R,b[0]),H=lo*Math.pow(R,b[1]);if(H/L>2.6){const g=Math.sqrt(L*H);L=g/1.59;H=g*1.59}
  r.low=rd(L);r.high=rd(H);r.factors=(r.factors||[]).concat([{k:"Usual spread for "+(r.job&&EST_SIZE[o.size]?"a "+EST_SIZE[o.size][1].split(" /")[0].toLowerCase()+" job":"this job"),v:money(r.low)+"–"+money(r.high)}])}catch(e){}return r}}
/* QA deep batch 2 idea 3: the traveler profile's "States you'll work in" chip grid and "Available now" / date are required, but
   were easy to miss (only one server error at a time, at the field). Both are now labeled Required with a one-line hint, and a
   first submit with either missing flags every missing group inline (role=alert, aria-invalid), scrolls to the first and focuses
   it, without sending. The server rules (saveTravel) are unchanged. */
if(typeof VIEWS!=="undefined"&&VIEWS.travme){const vt57=VIEWS.travme;VIEWS.travme=function(){return String(vt57.apply(this,arguments))
  .replace(`<fieldset data-field="states"><legend>States you'll work in</legend>`,`<fieldset data-field="states" aria-describedby="s57h"><legend>States you'll work in <span class="req57">Required</span></legend><p class="small muted h57" id="s57h">Pick at least one state, or Anywhere.</p>`)
  .replace(`<fieldset><legend>Availability</legend>`,`<fieldset data-field="avail57" aria-describedby="a57h"><legend>Availability <span class="req57">Required</span></legend><p class="small muted h57" id="a57h">Switch on Available now, or pick the date you're free.</p>`)}}
if(typeof AFTER!=="undefined"&&AFTER.travme&&typeof document<"u"){const at57=AFTER.travme;AFTER.travme=function(){const r=at57.apply(this,arguments);try{const f=document.getElementById("tmf");if(!f||!f.onsubmit||f.__t57)return r;f.__t57=1;const os=f.onsubmit;
  const G=[["states",()=>!f.querySelector('input[name="states"]:checked'),"Pick the states you'll work in, or Anywhere."],["avail57",()=>!f.querySelector('input[name="availNow"]:checked')&&!(f.querySelector('input[name="availDate"]')||{}).value,"Switch on Available now, or add the date you're available."]];
  const clr=fs=>{fs.removeAttribute("aria-invalid");const x=fs.querySelector(".e57");if(x)x.remove();fs.setAttribute("aria-describedby",fs.getAttribute("aria-describedby").replace(/ ?e57-\w+/,""))};
  f.addEventListener("change",e=>{const fs=e.target.closest&&e.target.closest("fieldset[aria-invalid]");if(fs&&fs.querySelector(".e57"))clr(fs)});
  f.onsubmit=function(e){let first=null;for(const [k,miss,msg] of G){const fs=f.querySelector(`fieldset[data-field="${k}"]`);if(!fs)continue;if(fs.querySelector(".e57"))clr(fs);if(!miss())continue;
    fs.setAttribute("aria-invalid","true");const h=fs.querySelector(".h57");(h||fs.querySelector("legend")).insertAdjacentHTML("afterend",`<p class="ferr e57" id="e57-${k}" role="alert">${msg}</p>`);fs.setAttribute("aria-describedby",(fs.getAttribute("aria-describedby")||"")+" e57-"+k);first=first||fs}
   if(first){e.preventDefault();first.scrollIntoView({block:"start",behavior:"auto"});const i=first.querySelector("input");if(i)i.focus({preventScroll:true});return false}return os.call(this,e)}}catch(x){}return r}}
