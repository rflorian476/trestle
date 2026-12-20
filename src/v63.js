/* ===== v63 (QA v62 deep swarm, batch 1: Track 3 accessibility / edge inputs) ===== */
/* SW-124: the phone menu (#menuBtn) is a proper disclosure. SHELL() re-renders the header, so focus used to fall to <body>
   when it opened; it now stays on the (new) menu button, the panel has an id the button points at (aria-controls), Escape
   closes it and returns focus to the button, and focus leaving the header (Tab past the last item, a tap on the page)
   closes it instead of wandering into the page hidden behind it. */
{const o=SHELL;SHELL=function(){const a=document.activeElement,had=!!(a&&a.id==="menuBtn");const r=o.apply(this,arguments);
 try{const b=document.getElementById("menuBtn"),mm=document.querySelector("#top .mmenu");if(mm)mm.id="mmenu63";if(b)b.setAttribute("aria-controls","mmenu63");if(had&&b&&document.activeElement!==b)b.focus({preventScroll:true})}catch(e){}return r}}
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||typeof menuOpen==="undefined"||!menuOpen)return;if(document.querySelector('[role=dialog][aria-modal="true"]:not([hidden])'))return;
 menuOpen=false;SHELL();const b=document.getElementById("menuBtn");if(b)b.focus({preventScroll:true});e.preventDefault()});
document.addEventListener("focusin",e=>{if(typeof menuOpen==="undefined"||!menuOpen)return;const t=document.getElementById("top");if(t&&!t.contains(e.target)){menuOpen=false;SHELL()}});
/* SW-127: the /prices quote check takes digits only (commas, one decimal point, an optional $ and a trailing k); "1e12", text,
   0 and negatives get an inline role=alert hint and aria-invalid instead of a silent no-op or a trillion-dollar verdict, and a
   quote more than 20x the typical high keeps its verdict with a "double-check the number" alert under the typical range. */
{const oa=v26Amt;v26Amt=function(s){s=String(s==null?"":s).trim();if(!/^\$?\s*(\d{1,3}(,\d{3})+|\d+)?(\.\d{0,2})?\s*k?$/i.test(s)||!/\d/.test(s))return 0;return oa(s)}}
{const oo=v26Out;v26Out=function(k,urg,amt,zip){const raw=String(amt==null?"":amt).trim();let bad="",huge=0;
 if(raw){const a=v26Amt(raw);if(!a)bad="Enter a price like 1,850 (numbers only, more than $0).";else{try{const r=v26Range(k,urg,zip);if(r&&r.high&&a>r.high*20)huge=1,bad="That's more than 20 times the typical high for this job. Double-check the number."}catch(e){}}}
 setTimeout(()=>{const i=document.getElementById("v26qa");if(!i)return;if(bad){if(huge)i.removeAttribute("aria-invalid");else i.setAttribute("aria-invalid","true");i.setAttribute("aria-describedby","v26qErr")}else{i.removeAttribute("aria-invalid");if(i.getAttribute("aria-describedby")==="v26qErr")i.removeAttribute("aria-describedby")}},0);
 if(!bad)return oo(k,urg,amt,zip);if(huge){const h=oo(k,urg,amt,zip),i=h.indexOf("</p>");return i<0?h:h.slice(0,i+4)+'<p class="v26q-hint v63-err" id="v26qErr" role="alert">'+I("info",14)+'<span>'+esc(bad)+'</span></p>'+h.slice(i+4)}const h=oo(k,urg,"",zip);return h.replace(/<p class="v26q-hint">[\s\S]*?<\/p>/,()=>'<p class="v26q-hint v63-err" id="v26qErr" role="alert">'+I("info",14)+'<span>'+esc(bad)+'</span></p>')}}
/* SW-128: unknown ZIPs and out-of-range distances in the URL. /find and /jobs fall back to the visitor's own area (or Austin)
   with a visible note instead of "near abcde" over a select that shows Birmingham, and /jobs clamps miles to its options. */
const V63MI=[10,25,50,100,500];
function v63Note(t){return'<p class="v63-note" role="status">'+I("info",14)+'<span>'+esc(t)+'</span></p>'}
function v63Fix(q){q=Object.assign({},q||{});let note="";if(q.zip!=null&&q.zip!==""&&!ZIPS[q.zip]){const m=me(),z=m&&ZIPS[m.zip]?m.zip:"78704";note="We don't cover ZIP "+String(q.zip).slice(0,10)+" yet, so this shows "+townOf(z)+".";delete q.zip}
 if(q.q!=null&&q.q!==""){q.q=String(q.q).replace(/\s+/g," ").trim();if(!q.q)delete q.q}/* v66 (QA v65 rec. 2) */if(q.q&&String(q.q).length>100)q.q=String(q.q).slice(0,100);return{q,note}}
function v63Put(h,note){if(!note)return h;const i=h.indexOf("</h1>");if(i<0)return v63Note(note)+h;const j=h.indexOf("</p>",i);const at=j>i&&j-i<600?j+4:i+5;return h.slice(0,at)+v63Note(note)+h.slice(at)}
{const of=VIEWS.find;VIEWS.find=function(p,q){const x=v63Fix(q);return v63Put(of.call(this,p,x.q),x.note)}}
/* SW-130: the /jobs zero-result state offers "Clear filters" and "Widen to 500 mi" when filters are set */
{const oj=VIEWS.jobs;VIEWS.jobs=function(p,q){const x=v63Fix(q);let note=x.note;q=x.q;
 if(q.miles!=null&&q.miles!==""){const n=+q.miles;if(!isFinite(n)||n<=0){delete q.miles;note=(note?note+" ":"")+"That distance isn't valid, so this uses the default."}else if(!V63MI.includes(n)){q.miles=String(V63MI.find(v=>v>=n)||500)}}
 let h=oj.call(this,p,q);const filt=["q","cat","zip","miles","urg","trade"].some(k=>q[k]!=null&&q[k]!=="");
 if(filt)h=h.replace(/(<h2 class="empty-h">No jobs match<\/h2><p>[^<]*<\/p>)/,(m0)=>m0+'<div class="v63-ea"><a class="btn primary" href="'+href("jobs")+'">Clear filters</a>'+(String(q.miles)!=="500"?'<a class="btn" href="'+href("jobs",null,Object.assign({},q,{miles:"500"}))+'">Widen to 500 mi</a>':"")+'</div>');
 return v63Put(h,note)}}
/* SW-129: search boxes take at most 100 characters (the URL query is capped the same way in v63Fix) */
document.addEventListener("focusin",e=>{const t=e.target;if(t&&t.tagName==="INPUT"&&(t.name==="q"||t.type==="search")&&!t.hasAttribute("maxlength"))t.setAttribute("maxlength","100")});
/* SW-135: the big step numbers on /pros are decorative (the step titles carry the order) */
{const op=VIEWS.pros;VIEWS.pros=function(){return String(op.apply(this,arguments)).split('<span class="num">').join('<span class="num" aria-hidden="true">')}}

/* ===== v63 (QA v62 deep swarm, batch 2: Track 1 auth/roles) ===== */
/* SW-136: "Forgot password?" while reset codes can't be delivered opens a recovery card (passkey, linked account, support
   path) instead of a toast that disappears. Runs on window capture so it comes before the v39 toast handler. */
function v63Forgot(){const M=typeof authMethods==="function"?authMethods():{};const oa=(M&&M.oauth)?Object.keys(M.oauth).filter(k=>M.oauth[k]&&M.oauth[k]!=="off"):[];
 openModal('<h2 id="v63fg-t">Can\'t get into your account?</h2><p class="muted">Password reset by email isn\'t switched on in this beta yet, so here is how to get back in.</p>'+
 '<ol class="v63-fg"><li><b>Use a passkey</b><span>If you saved one on this device or your phone, it signs you in without a password.</span><button type="button" class="btn" id="v63fgPk">'+I("key",16)+' Sign in with a passkey</button></li>'+
 (oa.length?'<li><b>Use your linked account</b><span>If you joined with '+oa.map(k=>esc(k.charAt(0).toUpperCase()+k.slice(1))).join(" or ")+', use that button on the sign-in card.</span></li>':"")+
 '<li><b>Contact Sawyer support</b><span>Send us the email you signed up with and we\'ll help you get back in. We never ask for your password.</span><a class="btn primary" href="/contact?topic=account">Contact support</a></li></ol>'+
 '<p class="muted small">Once you\'re in, add a passkey under Account so you can always get back in.</p>');
 setTimeout(()=>{const b=document.getElementById("v63fgPk");if(b)b.onclick=()=>{try{closeModal()}catch(e){}const p=document.getElementById("au-passkey");if(p){p.scrollIntoView({block:"center"});p.click()}else location.href="/signup"}},0)}
window.addEventListener("click",e=>{const t=e.target&&e.target.closest&&e.target.closest("#liForgot");if(!t)return;if(typeof v39CodesReady==="function"&&v39CodesReady())return;e.preventDefault();e.stopImmediatePropagation();v63Forgot()},true);
/* SW-137: the "I'm a… Business owner" choice on /signup carries into password sign-up: the customer form says so, and the new
   account is set to the business focus (the same setFocus("business") the /welcome picker uses) as soon as it exists. */
function v63Role(){const r=document.querySelector('input[name="au-role"]:checked');return r?r.value:""}
function v63BizNote(){const f=document.getElementById("cuf");if(!f)return;let n=document.getElementById("v63biz");const on=v63Role()==="business";
 if(on&&!n){const h=f.querySelector("h2");if(h)h.insertAdjacentHTML("afterend",'<p class="v63-note" id="v63biz" role="status">'+I("brief",14)+'<span>Signing up as a business owner. Your account opens with the business dashboard (locations, recurring service, COIs).</span></p>')}
 else if(!on&&n)n.remove()}
document.addEventListener("change",e=>{if(e.target&&e.target.name==="au-role")v63BizNote()});
window.addEventListener("submit",e=>{const f=e.target;if(!f||f.id!=="cuf")return;try{if(v63Role()==="business")sessionStorage.setItem("v63biz","1");else sessionStorage.removeItem("v63biz")}catch(x){}},true);
function v63BizApply(){let want=false;try{want=sessionStorage.getItem("v63biz")==="1"}catch(x){}if(!want)return;const m=me();if(!m)return;
 try{sessionStorage.removeItem("v63biz")}catch(x){}if(m.role!=="customer"||m.focus8==="business")return;act(A.setFocus("business"),()=>{try{render()}catch(x){}})}
{const o=SHELL;SHELL=function(){const r=o.apply(this,arguments);try{v63BizApply();v63BizNote()}catch(e){}return r}}
/* SW-139: setFocus only takes the focus values that account's role can pick (the same rule as the v8 picker) */
/* SW-140: delAlert on an alert that isn't yours says "Not found" */
/* SW-142: messaging yourself says so */
{const sf=A.setFocus;if(sf)A.setFocus=function(f){const m=me();if(m){const ok=m.role==="pm"?["pm","home","business","local","travel","both"]:v7Pro(m)?["local","travel","both"]:["home","business"];if(!ok.includes(f))return{ok:false,msg:"That option isn't available for this account."}}return sf.apply(this,arguments)}}
{const da=A.delAlert;if(da)A.delAlert=function(id){const m=me();if(m&&!(m.talerts||[]).some(a=>a&&a.id===id))return{ok:false,msg:"Not found"};return da.apply(this,arguments)}}
{const sd=A.send;if(sd)A.send=function(to){const m=me();if(m&&to===m.id)return{ok:false,msg:"You can't message yourself."};return sd.apply(this,arguments)}}
