LZ70.css=__LZ70_CSS__;
/* v70 on-demand chunk: Odd Jobs (/odd, /odd/new, /odd/<id>), booking a priced service and /bookings, review filters,
   and the smoothness layer (live search, prefetch, view transitions, scroll restore). Loaded by lz70() (src/v70.js). */
(function(){
if(window.X70)return;
const css=document.createElement("style");css.id="x70css";css.textContent=LZ70.css;document.head.appendChild(css);
const X={};window.X70=X;
/* ---- actions go to the server (POST /api/act), like client-post.js does for the older ones ---- */
["odd70Post","odd70Claim","odd70Accept","odd70Done","odd70End","odd70Withdraw"].forEach(n=>{A[n]=(...args)=>__xhr("POST","/api/act",{name:n,args}).then(r=>{if(r.state)__applyState(r.state);if(r.error)return{ok:false,msg:r.error,need:r.need};return r.res===undefined?{ok:true}:r.res})});
const DAY=864e5;
/* ================= ODD JOBS ================= */
const OZ={"49660":["Manistee, MI",44.244,-86.324],"49431":["Ludington, MI",43.955,-86.452],"49684":["Traverse City, MI",44.763,-85.621]};
const zipOf=z=>OZ[z]||ZIPS[z]||null;
const town=z=>{const t=zipOf(z);return t?t[0]:"ZIP "+z};
const miles=(a,b)=>{a=zipOf(a);b=zipOf(b);if(!a||!b)return null;const r=x=>x*Math.PI/180,dl=r(b[1]-a[1]),dn=r(b[2]-a[2]);const h=Math.sin(dl/2)**2+Math.cos(r(a[1]))*Math.cos(r(b[1]))*Math.sin(dn/2)**2;return Math.round(7918*Math.asin(Math.sqrt(h)))};
const CATS=[["Yard cleanup","leaf"],["Leaf raking","leaf"],["Snow shoveling","snow"],["Dog poop cleanup","paw71"],["Trash can cleaning","drop"],["Junk hauling","truck"],["Gutter clearing","roof"],["Moving help","users"],["Pressure washing","drop"],["Furniture assembly","wrench"],["Other odd job","brief"]];
IP.paw71='<ellipse cx="12" cy="16.5" rx="4.5" ry="3.5"/><ellipse cx="5" cy="11" rx="1.7" ry="2.3"/><ellipse cx="9" cy="6.5" rx="1.8" ry="2.5"/><ellipse cx="15" cy="6.5" rx="1.8" ry="2.5"/><ellipse cx="19" cy="11" rx="1.7" ry="2.3"/>';
const icon=c=>(CATS.find(x=>x[0]===c)||CATS[CATS.length-1])[1];
const WHEN={asap:"ASAP",date:"On a date",weekly:"Every week",biweekly:"Every 2 weeks"};
const nice=d=>{try{return new Date(d+"T12:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"})}catch(e){return d}};
const whenTxt=x=>x.when==="asap"?"ASAP":x.when==="date"?nice(x.date):WHEN[x.when]+(x.date?" · next "+nice(x.date):"");
const priceTxt=x=>x.offer?"Make an offer":money(x.price);
const ago=t=>{const m=Math.max(1,Math.round((Date.now()-t)/6e4));return m<60?m+" min ago":m<1440?Math.round(m/60)+" h ago":Math.round(m/1440)+" d ago"};
const poster=x=>{if(!x.by)return (x.pn||"Neighbor")+" (demo)";const u=U(x.by);return u&&u.anon71?"A neighbor":u?String(u.name||"").split(/\s+/)[0]||"A neighbor":"A neighbor"};
const firstName=u=>u&&u.anon71?"A neighbor":u?(u.role==="contractor"?(u.biz||u.name):String(u.name||"").split(/\s+/)[0]):"Neighbor";
const ODD=()=>DB.odd70||[];
const qs=o=>{const p=new URLSearchParams();for(const k in o)if(o[k]!=null&&o[k]!=="")p.set(k,o[k]);const s=p.toString();return s?"?"+s:""};
const defNear=q=>{if(q&&q.near!=null)return q.near;const m=me();return m&&zipOf(m.zip)?m.zip:""};
function priceOk(x,pr){if(!pr)return true;if(pr==="offer")return x.offer;if(x.offer)return false;if(pr==="u25")return x.price<25;if(pr==="25-75")return x.price>=25&&x.price<=75;if(pr==="75+")return x.price>75;return true}
function oddList(q){q=q||{};const near=defNear(q),mi=+q.mi||0,m=me();let xs=ODD().filter(x=>x.status!=="canceled");
 if(q.mine==="1"&&m)xs=xs.filter(x=>x.by===m.id||x.helper===m.id||(x.offers||[]).some(f=>f.uid===m.id));else xs=xs.filter(x=>x.status!=="done");
 if(q.cat)xs=xs.filter(x=>x.cat===q.cat);xs=xs.filter(x=>priceOk(x,q.price));
 const words=String(q.q||"").toLowerCase().slice(0,100).split(/\s+/).filter(Boolean);if(words.length)xs=xs.filter(x=>{const h=[x.cat,x.desc,town(x.zip),x.zip].join(" ").toLowerCase();return words.every(w=>h.includes(w))});
 xs=xs.map(x=>({x,d:near?miles(near,x.zip):null}));if(near&&mi)xs=xs.filter(o=>o.d!=null&&o.d<=mi);
 const s=q.sort||(near?"near":"new");const key={new:o=>-o.x.created,near:o=>o.d==null?1e9:o.d,price:o=>o.x.offer?1e9:o.x.price,soon:o=>o.x.when==="asap"?"0":(o.x.date||"9")};
 xs.sort((a,b)=>{const ka=key[s]?key[s](a):0,kb=key[s]?key[s](b):0;return ka<kb?-1:ka>kb?1:(a.x.status==="open"?-1:1)});return{xs,near,mi,s}}
function oddCard(o){const x=o.x,m=me();const mine=m&&x.by===m.id,helping=m&&x.helper===m.id;
 const st=x.status==="open"?(x.nOffers||((x.offers||[]).filter(f=>f.status==="pending").length)?"Open · "+(x.nOffers||(x.offers||[]).filter(f=>f.status==="pending").length)+" offer"+(((x.nOffers||(x.offers||[]).filter(f=>f.status==="pending").length)===1)?"":"s"):"Open"):x.status==="assigned"?"Helper picked":x.status==="done"?"Done":"Closed";
 return '<article class="x7-card'+(x.status!=="open"?" taken":"")+'"><a class="x7-cl" href="'+href("odd",x.id)+'" aria-label="'+esc(x.cat+" in "+town(x.zip)+", "+priceTxt(x))+'"></a>'+
 (x.photo?'<div class="x7-ph"><img src="'+esc(x.photo)+'" alt="" loading="lazy" decoding="async"></div>':'<div class="x7-ic" aria-hidden="true">'+I(icon(x.cat),26)+'</div>')+
 '<div class="x7-b"><div class="x7-top"><span class="x7-cat">'+esc(x.cat)+'</span><b class="x7-pr'+(x.offer?" off":"")+'">'+esc(priceTxt(x))+'</b></div><p class="x7-d">'+esc(x.desc)+'</p>'+
 '<div class="x7-meta"><span>'+I("clock",13)+esc(whenTxt(x))+'</span><span>'+I("pin",13)+esc(town(x.zip))+(o.d!=null?" · "+(o.d<1?"<1":o.d)+" mi":"")+'</span></div>'+
 '<div class="x7-foot"><span class="x7-st s-'+x.status+'">'+esc(st)+'</span>'+(mine?'<span class="x7-you">Your post</span>':helping?'<span class="x7-you">You\'re helping</span>':'<span class="muted small">'+esc(ago(x.created))+'</span>')+'</div></div></article>'}
function oddBrowse(q){q=Object.assign({},q||{});const m=me();const L=oddList(q);const near=L.near;
 const towns=[...new Set(ODD().map(x=>x.zip))].filter(z=>zipOf(z)).sort((a,b)=>town(a).localeCompare(town(b)));if(near&&!towns.includes(near)&&zipOf(near))towns.unshift(near);
 const counts={};ODD().filter(x=>x.status==="open"||x.status==="assigned").forEach(x=>{counts[x.cat]=(counts[x.cat]||0)+1});
 const chip=(c,l,ic)=>'<a class="x7-chip'+((q.cat||"")===c?" on":"")+'" href="/odd'+qs(Object.assign({},q,{cat:c||null}))+'"'+((q.cat||"")===c?' aria-current="true"':"")+'>'+(ic?I(ic,15):"")+esc(l)+(c&&counts[c]?" <em>"+counts[c]+"</em>":"")+'</a>';
 const sel=(id,name,lab,opts,v)=>'<label class="x7-f" for="'+id+'"><span>'+lab+'</span><select id="'+id+'" name="'+name+'">'+opts.map(o=>'<option value="'+esc(o[0])+'"'+(String(v||"")===String(o[0])?" selected":"")+'>'+esc(o[1])+'</option>').join("")+'</select></label>';
 return '<section class="x7 x7-browse"><div class="x7-hero"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span><span aria-current="page">Odd jobs</span></nav>'+
 '<div class="x7-hrow"><div><h1>Odd jobs <span class="muted">'+(near?"near "+esc(town(near)):"nearby")+'</span></h1><p class="x7-sub">Small one-off tasks: yard work, snow, hauling, pet cleanup and more. Post one in a minute, or pick one up near you.</p></div>'+
 '<div class="x7-hact"><a class="btn primary" href="'+href("odd","new")+'">'+I("plus",16)+'Post an odd job</a>'+(m?'<a class="btn ghost" href="'+href("odd",null,{mine:"1"})+'">My odd jobs</a>':"")+'</div></div>'+
 '<div class="x7-chips" role="group" aria-label="Categories">'+chip("","All",null)+CATS.map(c=>chip(c[0],c[0],c[1])).join("")+'</div>'+
 '<form class="x7-fbar" id="x7f" aria-label="Filter odd jobs"><div class="x7-f x71-search"><label for="x71q">Search odd jobs</label><input id="x71q" name="q" type="search" maxlength="100" autocomplete="off" placeholder="e.g. driveway, couch, weekly" value="'+esc(String(q.q||"").slice(0,100))+'"></div>'+sel("x7n","near","Near",[["","Anywhere"]].concat(towns.map(z=>[z,town(z)])),near)+sel("x7m","mi","Within",[["","Any distance"],["5","5 mi"],["10","10 mi"],["25","25 mi"],["50","50 mi"]],q.mi)+
 sel("x7p","price","Price",[["","Any price"],["u25","Under $25"],["25-75","$25 – $75"],["75+","Over $75"],["offer","Open to offers"]],q.price)+sel("x7s","sort","Sort",[["near","Closest"],["new","Newest"],["price","Lowest price"],["soon","Soonest"]],L.s)+'</form></div></div>'+
 '<div class="wrap x7-res"><p class="x7-count" aria-live="polite"><b>'+L.xs.length+'</b> '+(q.mine==="1"?"of your odd jobs":(L.xs.length===1?"odd job":"odd jobs"))+(q.cat?" · "+esc(q.cat):"")+(near&&L.mi?" · within "+L.mi+" mi":"")+(q.mine==="1"?' · <a href="'+href("odd")+'">See all</a>':"")+'</p>'+
 (L.xs.length?'<div class="x7-grid">'+L.xs.map(oddCard).join("")+'</div>':empty("leaf","No odd jobs match","Try another category, a wider distance or Anywhere. Or post the job yourself.",'<a class="btn primary" href="'+href("odd","new")+'">Post an odd job</a>'))+
 '<p class="x7-note small muted">'+I("lock",12)+' Payments are demo-only in the beta: no card is charged. Agree on details in Messages, and never share your address in a public post.</p></div></section>'}
function oddAfterBrowse(q){const f=document.getElementById("x7f");if(!f)return;
 const si=document.getElementById("x71q");let timer=0;
 const search=()=>{clearTimeout(timer);if(!si||!si.isConnected)return;const v=si.value.replace(/\s+/g," ").trim();const n=Object.assign({},q);if(v)n.q=v;else delete n.q;
  for(const k of Object.keys(q))delete q[k];Object.assign(q,n);
  const t=document.createElement("template");t.innerHTML=oddBrowse(n);
  for(const s of [".x7-res",".x7-chips"]){const a=document.querySelector(".x7-browse "+s),b=t.content.querySelector(s);if(a&&b){const left=a.scrollLeft;a.innerHTML=b.innerHTML;a.scrollLeft=left}}
  try{const u="/odd"+qs(n);history.replaceState(history.state,"",u);if(ROUTE&&ROUTE.v==="odd")ROUTE.q=Object.assign({},n)}catch(e){}
 };
 if(si){si.addEventListener("input",()=>{clearTimeout(timer);timer=setTimeout(search,120)});f.onsubmit=e=>{e.preventDefault();search()}}
 f.onchange=e=>{if(e.target===si){search();return}clearTimeout(timer);const n=Object.assign({},q);for(const el of f.elements)if(el.name)n[el.name]=el.value||null;if(!n.near)n.mi=null;nav("#/odd"+qs(n),true)};const mi=document.getElementById("x7m");if(mi&&!document.getElementById("x7n").value)mi.disabled=true}
/* ---- post ---- */
const DRAFT="x70odd";
function oddNew(){const m=me();let d={};try{d=JSON.parse(sessionStorage.getItem(DRAFT))||{}}catch(e){}const cat=d.cat||"";const when=d.when||"asap";const zip=d.zip||(m&&m.zip)||"";const offer=!!d.offer;
 const today=v7Today(),max=new Date(Date.now()+120*DAY).toISOString().slice(0,10);
 return '<section class="x7 x7-new"><div class="wrap narrow"><nav class="crumbs" aria-label="Breadcrumb"><a href="'+href("odd")+'">Odd jobs</a><span aria-hidden="true">›</span><span aria-current="page">Post</span></nav><h1>Post an odd job</h1><p class="x7-sub">Free to post. Helpers nearby can claim it at your price or send an offer.</p>'+
 '<form class="card form x7-form" id="x7post" novalidate>'+
 '<fieldset><legend>What do you need done?</legend><div class="x7-cats">'+CATS.map(c=>'<label class="x7-cc'+(cat===c[0]?" on":"")+'"><input type="radio" name="cat" value="'+esc(c[0])+'"'+(cat===c[0]?" checked":"")+' required>'+I(c[1],18)+'<span>'+esc(c[0])+'</span></label>').join("")+'</div></fieldset>'+
 '<div class="fld"><label for="x7d">Short description</label><textarea id="x7d" name="desc" rows="3" maxlength="500" placeholder="e.g. Fenced backyard, one dog. Scoop and bag it by the garage." required>'+esc(d.desc||"")+'</textarea><small class="muted">10–500 characters. Skip your street address; share it in Messages with the helper you pick.</small></div>'+
 '<div class="fld"><span class="lbl" id="x7phl">Photo <span class="muted">(optional)</span></span><div class="x7-photo"><input type="file" id="x7ph" accept="image/jpeg,image/png,image/webp" aria-labelledby="x7phl"><input type="hidden" name="photo" value="'+esc(d.photo||"")+'"><div id="x7phv">'+(d.photo?'<img src="'+esc(d.photo)+'" alt="Your photo">':"")+'</div></div></div>'+
 '<fieldset><legend>When</legend><div class="x7-seg">'+Object.keys(WHEN).map(k=>'<label class="'+(when===k?"on":"")+'"><input type="radio" name="when" value="'+k+'"'+(when===k?" checked":"")+'>'+esc(WHEN[k])+'</label>').join("")+'</div>'+
 '<div class="fld x7-date"'+(when==="asap"?" hidden":"")+'><label for="x7dt">'+(when==="date"?"Date":"First visit")+'</label><input type="date" id="x7dt" name="date" min="'+today+'" max="'+max+'" value="'+esc(d.date||"")+'"></div></fieldset>'+
 '<div class="fld"><label for="x7z">ZIP code</label><input id="x7z" name="zip" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" autocomplete="postal-code" placeholder="49660" value="'+esc(zip)+'" required></div>'+
 '<fieldset><legend>Price</legend><div class="x7-seg"><label class="'+(offer?"":"on")+'"><input type="radio" name="pmode" value="flat"'+(offer?"":" checked")+'>Set a price</label><label class="'+(offer?"on":"")+'"><input type="radio" name="pmode" value="offer"'+(offer?" checked":"")+'>Make an offer</label></div>'+
 '<div class="fld x7-price"'+(offer?" hidden":"")+'><label for="x7pr">Your price</label><div class="x7-money"><span aria-hidden="true">$</span><input id="x7pr" name="price" inputmode="numeric" maxlength="5" placeholder="40" value="'+esc(d.price||"")+'"></div><small class="muted">Typical: dog poop cleanup $15–30 a visit, trash can cleaning $15–25, snow shoveling $30–60, junk hauling $75–250.</small></div>'+
 '<p class="small muted x7-offnote"'+(offer?"":" hidden")+'>Helpers will name their price. You pick the one you like.</p></fieldset>'+
 '<p class="small muted">'+I("lock",12)+' Demo payments only: nothing is charged. You pay your helper when the job is done.</p>'+
 '<div class="x7-err" id="x7err" role="alert"></div><div class="row end"><a class="btn ghost" href="'+href("odd")+'">Cancel</a><button class="btn primary" type="submit" id="x7go">'+(m?"Post odd job":"Sign in to post")+'</button></div></form></div></section>'}
function oddAfterNew(){const f=document.getElementById("x7post");if(!f)return;const save=()=>{const o=readF();try{sessionStorage.setItem(DRAFT,JSON.stringify(o))}catch(e){}};
 const readF=()=>{const fd=new FormData(f);return{cat:fd.get("cat")||"",desc:(fd.get("desc")||"").trim(),photo:fd.get("photo")||"",when:fd.get("when")||"asap",date:fd.get("date")||"",zip:(fd.get("zip")||"").trim(),offer:fd.get("pmode")==="offer",price:String(fd.get("price")||"")}};
 f.addEventListener("change",e=>{const t=e.target;if(t.name==="cat")f.querySelectorAll(".x7-cc").forEach(l=>l.classList.toggle("on",l.contains(f.querySelector("input[name=cat]:checked"))));
  if(t.name==="when"||t.name==="pmode")t.closest(".x7-seg").querySelectorAll("label").forEach(l=>l.classList.toggle("on",l.contains(t)));
  if(t.name==="when"){const box=f.querySelector(".x7-date");box.hidden=t.value==="asap";box.querySelector("label").textContent=t.value==="date"?"Date":"First visit"}
  if(t.name==="pmode"){f.querySelector(".x7-price").hidden=t.value==="offer";f.querySelector(".x7-offnote").hidden=t.value!=="offer"}save()});
 f.addEventListener("input",save);
 const ph=document.getElementById("x7ph");ph.onchange=async()=>{const file=ph.files&&ph.files[0];if(!file)return;if(!me()){toast("Sign in to add a photo","err");ph.value="";return}const v=document.getElementById("x7phv");v.innerHTML='<span class="muted small">Uploading…</span>';
  try{const url=await v2upload(file);f.elements.photo.value=url;v.innerHTML='<img src="'+esc(url)+'" alt="Your photo">';save()}catch(e){v.innerHTML="";toast(e.message||"Upload failed","err")}};
 f.onsubmit=e=>{e.preventDefault();const o=readF();const err=document.getElementById("x7err");const bad=m=>{err.textContent=m;err.scrollIntoView({block:"nearest"});return false};
  if(!o.cat)return bad("Pick a category.");if(o.desc.length<10)return bad("Describe the job in a sentence or two (10+ characters).");if(o.when!=="asap"&&!o.date)return bad(o.when==="date"?"Pick a date.":"Pick the first visit date.");if(!/^\d{5}$/.test(o.zip))return bad("Enter a 5-digit ZIP code.");const pi=f.elements.price;pi.removeAttribute("aria-invalid");if(!o.offer){let pm="";if(!/^\d+$/.test(o.price))pm="Enter your price in whole dollars, using digits only (for example 40), or choose Make an offer.";else if(+o.price<5)pm="Enter a price of at least $5, or choose Make an offer.";else if(+o.price>5000)pm="Enter a price from $5 to $5,000, or choose Make an offer.";if(pm){pi.setAttribute("aria-invalid","true");pi.setAttribute("aria-describedby","x7err");return bad(pm)}}
  err.textContent="";save();if(!me()){go("signup",null,{next:"/odd/new"});return}const b=document.getElementById("x7go");b.disabled=true;
  act(A.odd70Post({cat:o.cat,desc:o.desc,photo:o.photo,when:o.when,date:o.when==="asap"?"":o.date,zip:o.zip,offer:o.offer,price:o.offer?0:o.price}),r=>{try{sessionStorage.removeItem(DRAFT)}catch(x){}go("odd",r.id)});setTimeout(()=>{b.disabled=false},800)}}
/* ---- detail ---- */
function steps(x){const has=s=>(x.log||[]).find(l=>l.s===s);const st=[["open","Posted",x.created],["assigned","Helper picked",(has("assigned")||{}).t],["done",x.when==="weekly"||x.when==="biweekly"?((x.visits||[]).length?(x.visits||[]).length+" visit"+((x.visits||[]).length===1?"":"s")+" done":"Visits done"):"Done",(has("done")||has("visit")||{}).t]];
 const cur=x.status==="open"?0:x.status==="assigned"?((x.visits||[]).length?2:1):2;
 return '<ol class="x7-steps" aria-label="Progress">'+st.map((s,i)=>'<li class="'+(i<=cur?"done":"")+'"'+(i===cur?' aria-current="step"':"")+'><i aria-hidden="true">'+(i<=cur?I("check",12):i+1)+'</i><b>'+esc(s[1])+'</b>'+(s[2]?'<small>'+esc(new Date(s[2]).toLocaleDateString("en-US",{month:"short",day:"numeric"}))+'</small>':"")+'</li>').join("")+'</ol>'}
function oddDetail(id){const x=ODD().find(o=>o.id===id);if(!x)return'<section class="page narrow">'+empty("leaf","Odd job not found","It may have been taken down.",'<a class="btn primary" href="'+href("odd")+'">See odd jobs</a>')+'</section>';
 const m=me(),mine=m&&x.by===m.id,helping=m&&x.helper===m.id;const myOff=m&&(x.offers||[]).find(f=>f.uid===m.id&&f.status==="pending");const near=m&&zipOf(m.zip)?miles(m.zip,x.zip):null;
 let actH="",bar="";
 if(x.status==="canceled")actH='<p class="muted">This post was closed by the poster.</p>';
 else if(mine){const pend=(x.offers||[]).filter(f=>f.status==="pending");
  if(x.status==="open")actH='<h2 class="x7-h2">Offers <span class="muted">'+pend.length+'</span></h2>'+(pend.length?'<ul class="x7-offers">'+pend.map(f=>{const u=f.uid&&U(f.uid);return'<li><span class="avatar sm" aria-hidden="true">'+esc((firstName(u)||f.un||"N")[0])+'</span><div><b>'+esc(u?firstName(u):(f.un||"Neighbor")+" (demo)")+'</b><small>'+(f.claim?"Claimed at your price":"Offered "+money(f.amt))+(f.note?" · “"+esc(f.note)+"”":"")+'</small></div><b class="x7-amt">'+money(f.amt)+'</b><div class="x7-ob">'+(u?'<a class="btn sm ghost" href="'+href("msgs",f.uid)+'">'+I("chat",14)+'Message</a>':"")+'<button class="btn sm primary" data-x7acc="'+esc(f.id)+'">Accept</button></div></li>'}).join("")+'</ul>':'<p class="muted">No offers yet. Helpers nearby see your post now.</p>')+'<div class="row"><button class="btn ghost sm" id="x7end">Cancel post</button></div>';
  else if(x.status==="assigned"){const u=U(x.helper);const rec=x.when!=="asap"&&x.when!=="date";actH='<h2 class="x7-h2">Your helper</h2><div class="x7-helper"><span class="avatar" aria-hidden="true">'+esc(firstName(u)[0]||"H")+'</span><div><b>'+esc(firstName(u))+'</b><small>Agreed '+money(x.agreed)+(rec?" a visit":"")+'</small></div>'+(u?'<a class="btn ghost" href="'+href("msgs",x.helper)+'">'+I("chat",15)+'Message</a>':"")+'</div>'+
   '<div class="row"><button class="btn primary" id="x7done">'+I("check",16)+(rec?"Mark this visit done":"Mark done")+' · pay '+money(x.agreed)+' (demo)</button><button class="btn ghost" id="x7end">'+(rec?"End recurring job":"Cancel")+'</button></div>';bar='<button class="btn primary block" data-x7click="x7done">'+(rec?"Mark visit done":"Mark done")+' · '+money(x.agreed)+' (demo)</button>'}
  else actH='<p class="x7-ok">'+I("check",16)+'Done. Demo payment '+money(x.agreed)+' recorded'+((x.visits||[]).length>1?" for each of "+x.visits.length+" visits":"")+'.</p>'}
 else if(x.status==="open"){
  if(myOff)actH='<div class="x7-sent"><b>Offer sent: '+money(myOff.amt)+'</b><small>'+esc(poster(x))+' will reply. You\'ll get a notification.</small><button class="btn sm ghost" id="x7wd">Withdraw</button></div>';
  else{actH='<form class="x7-claim" id="x7claim"><h2 class="x7-h2">'+(x.offer?"Send an offer":"Pick up this job")+'</h2>'+(x.offer?"":'<button class="btn primary" type="button" id="x7take">Claim for '+money(x.price)+'</button><p class="small muted">Or offer a different price:</p>')+
   '<div class="x7-offrow"><div class="x7-money"><span aria-hidden="true">$</span><input id="x7amt" name="amt" inputmode="numeric" maxlength="5" placeholder="'+(x.offer?"50":String(x.price))+'" aria-label="Your price in dollars"></div><input id="x7note" name="note" maxlength="300" placeholder="Note (optional), e.g. I can come Saturday morning" aria-label="Note to the poster"><button class="btn '+(x.offer?"primary":"ghost")+'" type="submit">Send offer</button></div><p class="x7-err" id="x7amterr" role="alert"></p>'+
   (x.by?"":'<p class="small muted">Demo post: the demo poster accepts right away.</p>')+'</form>';bar=x.offer?'<button class="btn primary block" data-x7click="x7amt">Send an offer</button>':'<button class="btn primary block" data-x7click="x7take">Claim for '+money(x.price)+'</button>'}}
 else if(helping)actH='<p class="x7-ok">'+I("check",16)+'You\'re the helper. Agreed '+money(x.agreed)+'.</p>'+(x.by?'<a class="btn ghost" href="'+href("msgs",x.by)+'">'+I("chat",15)+'Message '+esc(poster(x))+'</a>':"");
 else actH='<p class="muted">'+(x.status==="done"?"This job is done.":"Someone is already helping with this one.")+' <a href="'+href("odd",null,{cat:x.cat})+'">See other '+esc(x.cat.toLowerCase())+' jobs</a></p>';
 return '<section class="x7 x7-det"><div class="wrap narrow"><nav class="crumbs" aria-label="Breadcrumb"><a href="'+href("odd")+'">Odd jobs</a><span aria-hidden="true">›</span><a href="'+href("odd",null,{cat:x.cat})+'">'+esc(x.cat)+'</a></nav>'+
 '<article class="card x7-main">'+(x.photo?'<div class="x7-dph"><img src="'+esc(x.photo)+'" alt="Photo from the poster"></div>':"")+'<div class="x7-dh"><div class="x7-ic big" aria-hidden="true">'+I(icon(x.cat),30)+'</div><div><span class="x7-cat">'+esc(x.cat)+'</span><h1>'+esc(x.cat)+' in '+esc(town(x.zip))+'</h1><p class="muted small">Posted by '+esc(poster(x))+' · '+esc(ago(x.created))+'</p></div><b class="x7-big'+(x.offer?" off":"")+'">'+esc(priceTxt(x))+(x.when==="weekly"||x.when==="biweekly"?'<small>a visit</small>':"")+'</b></div>'+
 '<p class="x7-desc">'+esc(x.desc)+'</p><ul class="x7-facts"><li>'+I("clock",15)+'<span><b>When</b>'+esc(whenTxt(x))+'</span></li><li>'+I("pin",15)+'<span><b>Where</b>'+esc(town(x.zip))+(near!=null?" · "+(near<1?"under 1 mi":near+" mi")+" from you":"")+'</span></li><li>'+I("dollar",15)+'<span><b>Pay</b>'+(x.offer?"Open to offers":money(x.price)+" flat")+' · demo only</span></li></ul>'+steps(x)+'</article>'+
 '<div class="card x7-act">'+actH+(mine?'<div><button type="button" class="btn ghost sm" id="x71again">Post this job again</button></div>':"")+'</div><p class="x7-note small muted">'+I("lock",12)+' Payments are demo-only in the beta. Meet in daylight, share your address only with the helper you pick, and report anything off.</p></div>'+(bar?'<div class="x7-bar">'+bar+'</div>':"")+'</section>'}
function oddAfterDetail(id){const $=i=>document.getElementById(i);const x=ODD().find(o=>o.id===id);if(!x)return;const re=()=>v12Rerender();
 const need=()=>{if(me())return false;go("signup",null,{next:"/odd/"+id});return true};
 document.querySelectorAll("[data-x7acc]").forEach(b=>b.onclick=()=>act(A.odd70Accept(id,b.dataset.x7acc),re));
 if($("x7done"))$("x7done").onclick=()=>act(A.odd70Done(id),re);
 if($("x71again"))$("x71again").onclick=()=>{if(!me()||x.by!==me().id)return;
  try{const old=sessionStorage.getItem(DRAFT);if(old&&JSON.parse(old).desc&&!confirm("Replace the odd job draft you haven't posted?"))return;
   const recurring=x.when==="weekly"||x.when==="biweekly";const tomorrow=new Date(Date.now()+DAY).toISOString().slice(0,10);
   sessionStorage.setItem(DRAFT,JSON.stringify({cat:x.cat,desc:x.desc,photo:x.photo||"",when:recurring?x.when:"asap",date:recurring?tomorrow:"",zip:x.zip,offer:!!x.offer,price:x.offer?"":String(x.price)}));
  }catch(e){toast("Couldn't copy this job. Open Post an odd job to try again.","err");return}
  go("odd","new");toast("Copied into a new draft. Check it, then post.")};
 if($("x7end"))$("x7end").onclick=()=>{if(confirm(x.status==="assigned"?"Close this job? Your helper will be told.":"Cancel this post?"))act(A.odd70End(id),re)};
 if($("x7wd"))$("x7wd").onclick=()=>act(A.odd70Withdraw(id),re);
 if($("x7take"))$("x7take").onclick=()=>{if(need())return;act(A.odd70Claim(id,{}),re)};
 const f=$("x7claim");if(f)f.onsubmit=e=>{e.preventDefault();if(need())return;const i=$("x7amt"),v=i.value||"",er=$("x7amterr");let msg="";if(!/^\d+$/.test(v))msg="Enter your price in whole dollars, using digits only (for example 40).";else if(+v<5||+v>5000)msg="Enter your price, $5 to $5,000.";if(msg){if(er)er.textContent=msg;i.setAttribute("aria-invalid","true");i.setAttribute("aria-describedby","x7amterr");i.focus();return}if(er)er.textContent="";i.removeAttribute("aria-invalid");act(A.odd70Claim(id,{amt:v,note:$("x7note").value}),re)};
 document.querySelectorAll("[data-x7click]").forEach(b=>b.onclick=()=>{const t=$(b.dataset.x7click);if(!t)return;if(t.tagName==="INPUT"){t.scrollIntoView({block:"center",behavior:RM()?"auto":"smooth"});t.focus({preventScroll:true})}else t.click()})}
VIEWS.odd=(p,q)=>p==="new"?oddNew():p?oddDetail(p):oddBrowse(q);
AFTER.odd=(p,q)=>p==="new"?oddAfterNew():p?oddAfterDetail(p):oddAfterBrowse(q||{});
const oc=A.canMessage;if(oc)A.canMessage=function(to){if(oc.apply(this,arguments))return true;const m=me();return !!(m&&to&&ODD().some(x=>x.by&&((x.by===m.id&&(x.offers||[]).some(f=>f.uid===to))||(x.by===to&&(x.offers||[]).some(f=>f.uid===m.id)))))};
X.odd={list:oddList,miles,town};
/* ================= BOOK A PRICED SERVICE ================= */
const winTxt=t=>{const[h,mm]=t.split(":").map(Number);const e=new Date(2000,0,1,h+2,mm);return v12T12(t)+"–"+v12T12(String(e.getHours()).padStart(2,"0")+":"+String(e.getMinutes()).padStart(2,"0"))};
function bookSheet(pid,pre){const u=U(pid);if(!u)return;const items=(u.menu12||[]).filter(s=>s&&s.s&&s.from);if(!items.length)return;const sl=cs12Slots(u);pre=pre||{};
 let svc=items.some(i=>i.s===pre.svc)?pre.svc:items[0].s,day=(sl.find(s=>s.date===pre.date&&s.times.some(t=>t.free))||sl.find(s=>s.times.some(t=>t.free))||{}).date,time=pre.time||null,note=pre.note||"";
 const draw=()=>{const it=items.find(i=>i.s===svc);const d=sl.find(s=>s.date===day);
  modal('<h2 id="mtitle">Book '+esc(v12Nm(u))+'</h2><p class="muted small">Pick a service and an arrival window. '+(u.demo?"Demo pros confirm right away.":"They confirm, usually "+respText(u.resp)+".")+'</p>'+
  '<fieldset class="cs12-f"><legend>Service</legend><div class="x7-svcs">'+items.map(i=>'<label class="x7-svc'+(i.s===svc?" on":"")+'"><input type="radio" name="x7svc" value="'+esc(i.s)+'"'+(i.s===svc?" checked":"")+'><span><b>'+esc(i.s)+'</b>'+(i.note?'<small>'+esc(i.note)+'</small>':"")+'</span><em>From '+money(i.from)+'<small>per '+esc(i.unit||"job")+'</small></em></label>').join("")+'</div></fieldset>'+
  '<fieldset class="cs12-f"><legend>Day</legend><div class="cs12-days" role="radiogroup" aria-label="Day">'+sl.map(s=>{const dt=new Date(s.date+"T12:00");const n=s.times.filter(t=>t.free).length;return'<button type="button" role="radio" aria-checked="'+(s.date===day)+'" class="cs12-d '+(s.date===day?"on":"")+'" data-x7day="'+s.date+'" '+(n?"":"disabled")+'><small>'+dt.toLocaleDateString("en-US",{weekday:"short"})+'</small><b>'+dt.getDate()+'</b><small>'+(n?n+" open":"Full")+'</small></button>'}).join("")+'</div></fieldset>'+
  '<fieldset class="cs12-f"><legend>Arrival window'+(d?" on "+esc(v7DateNice(d.date)):"")+'</legend><div class="cs12-times">'+(d?d.times.map(t=>'<button type="button" class="cs12-t '+(time===t.t?"on":"")+'" data-x7time="'+t.t+'" '+(t.free?"":"disabled")+' aria-pressed="'+(time===t.t)+'">'+winTxt(t.t)+(t.free?"":" · taken")+'</button>').join(""):'<p class="muted small">No open days in the next 2 weeks. Send a quote request instead.</p>')+'</div></fieldset>'+
  '<div class="fld"><label for="x7bn">Notes for the pro <span class="muted">(optional)</span></label><textarea id="x7bn" rows="2" maxlength="400" placeholder="e.g. 50-gal gas tank in the garage, leaking at the base">'+esc(note)+'</textarea></div>'+
  '<div class="x7-sum"><div><b>'+esc(svc)+'</b><small>'+(d&&time?esc(v7DateNice(d.date))+", "+winTxt(time)+" arrival":"Pick a day and window")+'</small></div><div><b>From '+money(it.from)+'</b><small>Final price in writing before work starts</small></div></div>'+
  '<p class="small muted">'+I("lock",12)+' No payment now. You pay after the job through milestones (demo mode in the beta: no card is charged).</p>'+
  '<div class="row end"><button type="button" class="btn ghost" data-close>Cancel</button><button type="button" class="btn primary" id="x7bgo" '+(time?"":"disabled")+'>'+I("cal",15)+(!time?"Pick a window":me()?"Book "+esc(v7DateNice(day))+", "+v12T12(time):"Sign in to book")+'</button></div>',"wide");
  const n=document.getElementById("x7bn");n.oninput=()=>note=n.value;
  document.querySelectorAll('input[name="x7svc"]').forEach(i=>i.onchange=()=>{svc=i.value;draw()});
  document.querySelectorAll("[data-x7day]").forEach(b=>b.onclick=()=>{day=b.dataset.x7day;time=null;draw()});
  document.querySelectorAll("[data-x7time]").forEach(b=>b.onclick=()=>{time=b.dataset.x7time;draw();const g=document.getElementById("x7bgo");g&&g.focus()});
  document.querySelectorAll("#modal [data-close]").forEach(b=>b.onclick=closeModal);
  document.getElementById("x7bgo").onclick=()=>{if(!me()){try{sessionStorage.setItem("x70bk",JSON.stringify({pid,svc,date:day,time,note}))}catch(e){}closeModal();go("signup",null,{next:"/pro/"+pid+"?book70=1"});return}
   act(A.consultBook(pid,{svc,date:day,time,note}),r=>{closeModal();if(r&&r.id)go("bookings",r.id);else v12Rerender()})}};draw()}
X.bookSheet=bookSheet;
function proBook(id,q){const u=U(id);const m=me();if(!u||u.role!=="contractor"||(m&&m.id===u.id)||!(u.menu12||[]).some(s=>s&&s.from)||!cs12Cfg(u).on)return;
 document.querySelectorAll("#prices .m12-r").forEach(r=>{if(r.querySelector(".x7-bk"))return;const nm=(r.querySelector(".m12-n b")||{}).textContent;if(!nm||!(u.menu12||[]).some(s=>s.s===nm&&s.from))return;const a=r.querySelector("a.btn");const b=document.createElement("button");b.type="button";b.className="btn sm primary x7-bk";b.textContent="Book";b.setAttribute("aria-label","Book "+nm);b.onclick=()=>bookSheet(id,{svc:nm});if(a)a.before(b);else r.appendChild(b)});
 const pr=document.querySelector("#prices .m12");if(pr&&!document.getElementById("x7bknote"))pr.insertAdjacentHTML("afterend",'<p class="small muted" id="x7bknote">'+I("cal",13)+' <b>Book</b> picks an arrival window from '+esc(v12Nm(u))+'\'s calendar. No payment now.</p>');
 const side=document.querySelector(".pside .px-book .ticks");if(side&&!document.getElementById("x7side"))side.insertAdjacentHTML("afterend",'<button class="btn block x7-sidebk" id="x7side" type="button">'+I("cal",15)+'Book a service</button>');const sb=document.getElementById("x7side");if(sb)sb.onclick=()=>bookSheet(id,{});
 if(q&&q.book70){let pre=null;try{pre=JSON.parse(sessionStorage.getItem("x70bk"))}catch(e){}if(m&&pre&&pre.pid===id){sessionStorage.removeItem("x70bk");setTimeout(()=>bookSheet(id,pre),50)}}}
/* ---- /bookings ---- */
const STEPS=[["requested","Requested"],["confirmed","Confirmed"],["onway","On the way"],["done","Done"]];
function bkWhere(x){if(!x.svc&&(x.mode==="video"||x.mode==="phone"))return x.mode==="video"?"Video call":"Phone call";if(!x.zip)return"Confirm the location with the pro";const t=zipOf(x.zip);return (t?t[0]+" "+x.zip:town(x.zip))+(x.svc||x.mode==="onsite"?" · on site":"")}
function bkStep(x){return x.status==="done"?3:x.step70==="onway"?2:x.status==="confirmed"?1:0}
function bkTimeline(x){if(x.status==="declined"||x.status==="canceled")return'<p class="x7-st s-canceled">'+(x.status==="declined"?"Declined":"Canceled")+(x.why?": "+esc(x.why):"")+'</p>';const c=bkStep(x);const lg=s=>((x.log||[]).find(l=>l.s===s)||{}).t;
 return '<ol class="x7-steps" aria-label="Booking status">'+STEPS.map((s,i)=>{const t=lg(s[0]);return'<li class="'+(i<=c?"done":"")+'"'+(i===c?' aria-current="step"':"")+'><i aria-hidden="true">'+(i<=c?I("check",12):i+1)+'</i><b>'+s[1]+'</b>'+(t?'<small>'+new Date(t).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})+'</small>':"")+'</li>'}).join("")+'</ol>'}
function bkMine(){const m=me();if(!m)return[];return (DB.consults||[]).filter(x=>x.pro===m.id||x.cu===m.id).sort((a,b)=>(b.date+b.time)<(a.date+a.time)?-1:1)}
function bkRow(x,m){const isPro=x.pro===m.id;const o=U(isPro?x.cu:x.pro);const what=x.svc||((CS12MODES[x.mode]||CS12MODES.onsite)[1]);
 return '<li class="x7-bk-r"><a href="'+href("bookings",x.id)+'" class="x7-bkl"><div class="cs12-when"><b>'+new Date(x.date+"T12:00").getDate()+'</b><small>'+new Date(x.date+"T12:00").toLocaleDateString("en-US",{month:"short"})+'</small></div><div class="x7-bkw"><b>'+esc(what)+'</b><small>'+esc(isPro?nameOf(o):v12Nm(o))+' · '+(x.svc?winTxt(x.time)+" arrival":v12T12(x.time))+(x.price?" · from "+money(x.price):"")+'</small></div><span class="x7-st s-'+(x.status==="done"?"done":x.status==="confirmed"?(x.step70==="onway"?"onway":"assigned"):x.status==="requested"?"open":"canceled")+'">'+esc(x.status==="confirmed"&&x.step70==="onway"?"On the way":x.status[0].toUpperCase()+x.status.slice(1))+'</span></a></li>'}
function bookings(id){const m=me();if(!m)return VIEWS.signup(null,{next:"/bookings"+(id?"/"+id:"")});
 if(id){const x=bkMine().find(c=>c.id===id);if(!x)return'<section class="page narrow">'+empty("cal","Booking not found","It may belong to another account.",'<a class="btn primary" href="'+href("bookings")+'">Your bookings</a>')+'</section>';
  const isPro=x.pro===m.id;const o=U(isPro?x.cu:x.pro);const live=x.status==="requested"||x.status==="confirmed";const what=x.svc||((CS12MODES[x.mode]||CS12MODES.onsite)[1]);
  const btn=(w,l,c)=>'<button class="btn '+(c||"ghost")+'" data-x7bk="'+w+'">'+l+'</button>';
  let acts="";if(isPro&&x.status==="requested")acts=btn("confirm","Confirm","primary")+btn("decline","Decline");else if(isPro&&x.status==="confirmed"&&x.svc)acts=(x.step70==="onway"?"":btn("onway",I("truck",15)+"On my way","primary"))+btn("done",I("check",15)+"Mark done",x.step70==="onway"?"primary":"ghost");
  if(live)acts+=(x.status==="confirmed"?'<button class="btn ghost" data-x7ics="'+x.id+'">'+I("download",14)+'Add to calendar</button>':"")+btn("cancel","Cancel");
  return '<section class="x7 x7-det"><div class="wrap narrow"><nav class="crumbs" aria-label="Breadcrumb"><a href="'+href("bookings")+'">Bookings</a><span aria-hidden="true">›</span><span aria-current="page">'+esc(what)+'</span></nav>'+
  '<article class="card x7-main"><div class="x7-dh"><div class="x7-ic big" aria-hidden="true">'+I("cal",28)+'</div><div><span class="x7-cat">'+(x.svc?"Booked service":"Free consult")+'</span><h1>'+esc(what)+'</h1><p class="muted small">'+(isPro?"Customer: "+esc(nameOf(o))+" · "+esc(bkWhere(x).replace(/ · on site$/,"") ):"With "+esc(v12Nm(o)))+'</p></div>'+(x.price?'<b class="x7-big">From '+money(x.price)+'<small>per '+esc(x.unit||"job")+'</small></b>':"")+'</div>'+
  '<ul class="x7-facts"><li>'+I("cal",15)+'<span><b>When</b>'+esc(v7DateNice(x.date))+", "+(x.svc?winTxt(x.time)+" arrival":v12T12(x.time))+'</span></li><li>'+I("pin",15)+'<span><b>Where</b>'+esc(bkWhere(x))+'</span></li><li>'+I("dollar",15)+'<span><b>Payment</b>'+(x.svc?"After the job, through milestones (demo)":"Free")+'</span></li></ul>'+(x.note?'<p class="x7-desc">“'+esc(x.note)+'”</p>':"")+bkTimeline(x)+'</article>'+
  '<div class="card x7-act"><div class="row wrapr">'+acts+(o?'<a class="btn ghost" href="'+href("msgs",o.id)+'">'+I("chat",15)+'Message</a>':"")+(!isPro&&x.status==="done"?'<a class="btn primary" href="'+href("pro",x.pro)+'">Book again</a>':"")+'</div></div></div></section>'}
 const xs=bkMine();const up=xs.filter(x=>(x.status==="requested"||x.status==="confirmed")&&x.date>=v7Today()).reverse(),past=xs.filter(x=>!up.includes(x));
 return '<section class="x7"><div class="pagehead"><div class="wrap"><h1>Bookings</h1><p class="muted">'+(m.role==="contractor"?"Services and free consults customers booked with you.":"Services and free consults you booked with pros.")+'</p></div></div><div class="wrap narrow">'+
 (xs.length?(up.length?'<h2 class="x7-h2">Upcoming</h2><ul class="x7-bkls">'+up.map(x=>bkRow(x,m)).join("")+'</ul>':"")+(past.length?'<h2 class="x7-h2">Past and closed</h2><ul class="x7-bkls">'+past.map(x=>bkRow(x,m)).join("")+'</ul>':""):empty("cal","No bookings yet",m.role==="contractor"?"When customers book a service or a free consult from your profile, it shows up here.":"Open a pro's profile and tap Book next to a service.",'<a class="btn primary" href="'+href("find")+'">Find a pro</a>'))+'</div></section>'}
VIEWS.bookings=bookings;AFTER.bookings=id=>{document.querySelectorAll("[data-x7bk]").forEach(b=>b.onclick=()=>{const w=b.dataset.x7bk;if((w==="cancel"||w==="decline")&&!confirm(w==="cancel"?"Cancel this booking?":"Decline this booking?"))return;act(A.consultSet(id,w),v12Rerender)});
 document.querySelectorAll("[data-x7ics]").forEach(b=>b.onclick=()=>{const x=(DB.consults||[]).find(c=>c.id===b.dataset.x7ics);if(x)cs12Ics(x)})};
{const oc=AFTER.consults;AFTER.consults=(...a)=>{oc&&oc(...a);const h=document.querySelector("#app .pagehead .wrap");if(h&&!document.getElementById("x7allbk"))h.insertAdjacentHTML("beforeend",'<p><a id="x7allbk" href="'+href("bookings")+'">See all bookings, including booked services</a></p>')}}
/* ================= REVIEW FILTERS on /pro/<id> ================= */
function revTools(){const box=document.querySelector("#app .px-revs");if(!box||box.querySelector(".x7-rt"))return;const arts=Array.from(box.querySelectorAll("article.review"));if(arts.length<2)return;
 arts.forEach((a,i)=>{const s=a.querySelector(".stars[aria-label]");a.dataset.x7s=s?parseFloat(s.getAttribute("aria-label")):0;a.dataset.x7i=i;a.dataset.x7r=/Response from the pro/.test(a.textContent)?1:0});
 const n=k=>arts.filter(a=>k(+a.dataset.x7s)).length;
 const chips=[["all","All",arts.length],["5","5 stars",n(s=>s>=4.5)],["4","4 stars",n(s=>s>=3.5&&s<4.5)],["3","3 and below",n(s=>s<3.5)],["reply","With pro reply",arts.filter(a=>a.dataset.x7r==="1").length]];
 const sum=box.querySelector(".rsum");const tb=document.createElement("div");tb.className="x7-rt";
 tb.innerHTML='<div class="x7-rchips" role="group" aria-label="Filter reviews">'+chips.map(c=>'<button type="button" class="x7-chip'+(c[0]==="all"?" on":"")+'" data-x7rf="'+c[0]+'" aria-pressed="'+(c[0]==="all")+'"'+(c[2]?"":" disabled")+'>'+c[1]+' <em>'+c[2]+'</em></button>').join("")+'</div><div class="x7-rrow"><label class="x7-f"><span>Sort</span><select id="x7rs"><option value="new">Most recent</option><option value="hi">Highest rated</option><option value="lo">Lowest rated</option></select></label><label class="x7-f x7-rq"><span>Search reviews</span><input id="x7rq" type="search" placeholder="e.g. on time, clean" maxlength="60"></label></div><p class="small muted" id="x7rc" aria-live="polite"></p>';
 (sum||box.firstChild).after(tb);let f="all";
 const anchor=arts[arts.length-1].parentNode,after=document.createComment("x71 reviews end");anchor.insertBefore(after,arts[arts.length-1].nextSibling);
 const apply=()=>{const q=(document.getElementById("x7rq").value||"").trim().toLowerCase(),s=document.getElementById("x7rs").value;let shown=0;
  const keep=a=>{const v=+a.dataset.x7s;if(f==="5"&&!(v>=4.5))return false;if(f==="4"&&!(v>=3.5&&v<4.5))return false;if(f==="3"&&!(v<3.5))return false;if(f==="reply"&&a.dataset.x7r!=="1")return false;return!q||a.textContent.toLowerCase().includes(q)};
  const sorted=arts.slice().sort((a,b)=>s==="hi"?b.dataset.x7s-a.dataset.x7s||a.dataset.x7i-b.dataset.x7i:s==="lo"?a.dataset.x7s-b.dataset.x7s||a.dataset.x7i-b.dataset.x7i:a.dataset.x7i-b.dataset.x7i);
  let last=tb;sorted.forEach(a=>{const k=keep(a);a.hidden=!k;if(k)shown++});sorted.forEach(a=>anchor.insertBefore(a,after));
  document.getElementById("x7rc").textContent=shown===arts.length?"Showing all "+shown+" reviews":"Showing "+shown+" of "+arts.length+" reviews"+(shown?"":". Try another filter.")};
 tb.querySelectorAll("[data-x7rf]").forEach(b=>b.onclick=()=>{f=b.dataset.x7rf;tb.querySelectorAll("[data-x7rf]").forEach(c=>{c.classList.toggle("on",c===b);c.setAttribute("aria-pressed",String(c===b))});apply()});
 document.getElementById("x7rs").onchange=apply;let t=0;document.getElementById("x7rq").oninput=()=>{clearTimeout(t);t=setTimeout(apply,150)};apply()}
{const op=AFTER.pro;AFTER.pro=(id,...r)=>{op&&op(id,...r);try{proBook(id,r[0]);revTools()}catch(e){console.warn(e)}}}
/* ================= SMOOTHNESS ================= */
/* 1) /find: results update while you type (debounced, no page reload, focus and caret kept) */
function liveFind(){const i=document.getElementById("fq");if(!i||i.dataset.x70)return;i.dataset.x70=1;let t=0;
 i.addEventListener("input",()=>{clearTimeout(t);t=setTimeout(()=>{const v=i.value.replace(/\s+/g," ").trim();const cur=Object.assign({},ROUTE.q);if((cur.q||"")===v)return;if(v)cur.q=v;else delete cur.q;const pos=i.selectionStart;
  nav(href("find",null,cur).replace(/^#?/,"#").replace(/^##/,"#"),true);const n=document.getElementById("fq");if(n&&document.activeElement!==n){n.focus({preventScroll:true});try{n.setSelectionRange(pos,pos)}catch(e){}}},260)})}
{const of=AFTER.find;AFTER.find=(...a)=>{of&&of(...a);liveFind()}}
/* 2) prefetch on hover / touch: warm the next page's photos and on-demand code before the tap lands */
const SAFE=new Set(["find","pro","odd","project","projects","prices","job","jobs","home","pricing","pros","travel"]);const seen=new Set();
function prefetch(a){try{const u=new URL(a.href,location.href);if(u.origin!==location.origin||seen.has(u.pathname+u.search))return;seen.add(u.pathname+u.search);const parts=u.pathname.slice(1).split("/");const v=parts[0]||"home";
 if(v==="odd"||v==="bookings")return;if(!SAFE.has(v)||!VIEWS[v])return;const q={};u.searchParams.forEach((val,k)=>q[k]=val);const html=VIEWS[v](parts[1]?decodeURIComponent(parts.slice(1).join("/")):null,q);
 const tmp=document.createElement("template");tmp.innerHTML=typeof IMGSET==="function"?IMGSET(html):html;[...tmp.content.querySelectorAll("img")].slice(0,4).forEach(im=>{const l=new Image();if(im.sizes)l.sizes=im.sizes;if(im.srcset)l.srcset=im.srcset;l.src=im.src})}catch(e){}}
const PF=e=>{const a=e.target.closest&&e.target.closest("a[href^='/']");if(a&&!a.target&&!a.hasAttribute("download"))prefetch(a)};
document.addEventListener("pointerover",PF,{passive:true});document.addEventListener("touchstart",PF,{passive:true});document.addEventListener("focusin",PF);
/* 3) Back/Forward restores where you were on the page; 4) view transitions between pages where the browser supports them */
const pos=new Map();let curKey=null,raf=0;try{history.scrollRestoration="manual"}catch(e){}
const keyOf=()=>(history.state&&history.state.k70)||null;
{const rs=history.replaceState.bind(history);history.replaceState=function(s,t,u){return rs(Object.assign({},s||{},{k70:(s&&s.k70)||(history.state&&history.state.k70)||curKey}),t,u)};const ps=history.pushState.bind(history);history.pushState=function(s,t,u){if(curKey)pos.set(curKey,scrollY);return ps(Object.assign({},s||{},{k70:"k"+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}),t,u)}}
if(!keyOf())try{history.replaceState(Object.assign({},history.state||{},{k70:"k0"}),"")}catch(e){}curKey=keyOf();
addEventListener("scroll",()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;if(curKey)pos.set(curKey,scrollY)})},{passive:true});
let vt=0;document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("a[href^='/']");if(a&&!e.defaultPrevented&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey)vt=Date.now()},true);
addEventListener("popstate",()=>{vt=Date.now()},true);
{const or=render;render=function(){const k=keyOf(),moved=k!==curKey;const run=()=>{or.apply(this,arguments);curKey=k;if(moved&&k&&pos.has(k)){const y=pos.get(k);requestAnimationFrame(()=>scrollTo(0,y))}};
 if(moved&&Date.now()-vt<600&&document.startViewTransition&&!RM()&&!document.querySelector("#modal .mbox")){vt=0;try{document.startViewTransition(run);return}catch(e){}}run()}}
/* run the hooks for the page that's already on screen */
try{const v=ROUTE.v;if(v==="odd"||v==="bookings")v12Rerender();else if(v==="pro"){proBook(ROUTE.p,ROUTE.q);revTools()}else if(v==="find")liveFind();else if(v==="consults")AFTER.consults()}catch(e){console.warn(e)}
})();
