/* ===== v61 ===== */
/* (1) QA v60 observation 1 / idea 2: the request wizard's validation ("Add a short title (4+ characters)", "Describe the job in a
   sentence or two", "Pick a trade to continue", "Add your budget, or pick Not sure yet") was a floating toast that sat over the
   "Helpful to mention" list and the form on phones, and over the form at 1440. Those four messages now show inline, right under
   the field they are about (red .ferr text, role="alert", the field gets aria-invalid + aria-describedby), the field is focused and
   the field plus its message are scrolled clear of the sticky header and the phone tab bar. Typing in the field clears it. Every
   other toast is unchanged (and on phones the toast stack now sits above the tab bar, src/v61.css). */
const W61MSG={"Pick a trade to continue":"tiles","Add a short title (4+ characters)":"w11t","Describe the job in a sentence or two":"w11d","Add your budget, or pick Not sure yet":"w11b"};
function w61Clear(f){if(!f)return;f.querySelectorAll(".w61-err").forEach(e=>e.remove());f.querySelectorAll("[data-w61]").forEach(e=>{e.removeAttribute("aria-invalid");e.removeAttribute("data-w61");const d=(e.getAttribute("aria-describedby")||"").split(" ").filter(x=>x&&x!=="w61e").join(" ");if(d)e.setAttribute("aria-describedby",d);else e.removeAttribute("aria-describedby")})}
function w61Show(f,msg,key){w61Clear(f);const p=document.createElement("p");p.className="ferr w61-err";p.id="w61e";p.setAttribute("role","alert");p.innerHTML=`${I("info",14)}<span>${esc(msg)}</span>`;
 let fld=null,at=null;if(key==="tiles"){at=f.querySelector(".w11-tiles");fld=at&&at.querySelector(".w11-tile")}else{fld=document.getElementById(key);at=fld}
 if(!at){if(typeof w61Toast==="function")w61Toast(msg,"err");return}
 if(key==="w11b"){const w=document.getElementById("w11bw");if(w)w.hidden=false}
 at.insertAdjacentElement("afterend",p);
 if(fld&&key!=="tiles"){fld.setAttribute("aria-invalid","true");fld.setAttribute("data-w61","1");fld.setAttribute("aria-describedby",((fld.getAttribute("aria-describedby")||"")+" w61e").trim());
  fld.addEventListener("input",()=>w61Clear(f),{once:true})}
 else if(at)f.querySelectorAll("[data-cat]").forEach(b=>b.addEventListener("click",()=>w61Clear(f),{once:true}));
 const tgt=fld||at;try{tgt.focus({preventScroll:true})}catch(e){}w61Reveal(tgt,p)}
/* scroll so that el (and the message under it) sit between the sticky header and the phone tab bar */
function w61Bounds(){const t=document.getElementById("mtabs"),h=document.getElementById("top");let bot=innerHeight;
 if(window.visualViewport)bot=Math.min(bot,visualViewport.offsetTop+visualViewport.height);
 if(t&&getComputedStyle(t).display!=="none"&&getComputedStyle(t).visibility!=="hidden")bot=Math.min(bot,t.getBoundingClientRect().top);
 let top=0;if(h){const cs=getComputedStyle(h);if(cs.position==="sticky"||cs.position==="fixed")top=Math.max(0,h.getBoundingClientRect().bottom)}return{top:top+8,bot:bot-12}}
function w61Reveal(el,extra,down){if(!el||!el.getBoundingClientRect)return;const b=w61Bounds();const r=el.getBoundingClientRect(),box=el.closest&&el.closest(".fld,fieldset");/* the field's label stays in view too */
 const r0={top:box?Math.min(r.top,box.getBoundingClientRect().top):r.top};let bottom=r.bottom;if(extra&&extra.getBoundingClientRect)bottom=Math.max(bottom,extra.getBoundingClientRect().bottom);
 let dy=0;if(bottom>b.bot)dy=bottom-b.bot;if(r0.top-dy<b.top)dy=Math.min(r0.top-b.top,Math.max(0,r.top-b.top));/* a box taller than the gap keeps its top in view */
 if(down&&dy<0)return;if(Math.abs(dy)>1)window.scrollBy({top:dy,left:0,behavior:"instant"})}
if(typeof AFTER!=="undefined"){const oa61=AFTER.post;AFTER.post=function(){const r=oa61&&oa61.apply(this,arguments);try{const f=document.getElementById("w11F");if(f&&f.onsubmit&&!f.onsubmit._w61){const os=f.onsubmit;
  const ns=function(e){const real=toast;let hit=null;toast=function(t,kind){if(kind==="err"&&W61MSG[t]&&!hit){hit=t;return}return real.apply(this,arguments)};
   try{return os.call(this,e)}finally{toast=real;if(hit)w61Show(f,hit,W61MSG[hit]);else w61Clear(f)}};ns._w61=1;f.onsubmit=ns}}catch(e){console.warn(e)}return r}}
function w61Toast(t,k){try{toast(t,k)}catch(e){}}
/* (2) QA v60 observation 2: on phones the fixed tab bar covered the lower part of the "Describe the job" box. html already has
   scroll-padding-bottom (v59), which covers focus() and scrollIntoView, but tapping a field that is half under the bar focuses it
   without any scroll. Now, up to 760px wide, whenever a text field, text area or select gets focus (tap, Tab, or the app), the page
   scrolls just enough that the whole field ends above the tab bar (and above an on-screen keyboard where the browser reports one),
   keeping its top below the sticky header. Wider screens and pages without the bar are unchanged. */
if(typeof document!=="undefined"&&document.addEventListener){const sel61="input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]),textarea,select";
 const fit=el=>{if(!el||!el.matches||!el.matches(sel61)||!matchMedia("(max-width:760px)").matches)return;const t=document.getElementById("mtabs");if(!t||getComputedStyle(t).display==="none")return;
  if(el.closest&&el.closest("#modal,#mtabs,#top,.betabar,dialog"))return;/* only inside the scrolling page, never in fixed/sticky chrome */
  for(let a=el.parentElement;a&&a!==document.body;a=a.parentElement){const ps=getComputedStyle(a).position;if(ps==="fixed"||ps==="sticky")return}
  w61Reveal(el,el.closest(".fld")&&el.closest(".fld").querySelector(".w61-err"),true)};
 document.addEventListener("focusin",e=>{const el=e.target;requestAnimationFrame(()=>{if(document.activeElement===el)fit(el)})});
 if(window.visualViewport)visualViewport.addEventListener("resize",()=>{const el=document.activeElement;if(el&&el!==document.body)setTimeout(()=>{if(document.activeElement===el)fit(el)},60)})}
