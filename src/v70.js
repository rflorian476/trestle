/* ---- v70: the second on-demand chunk (Odd Jobs, bookings, review filters, smoothness), its routes and nav entries ---- */
const LZ70={ok:false,busy:false,cbs:[],src:"__LZ70_SRC__"};
function lz70(cb){if(LZ70.ok){cb&&cb();return}if(cb)LZ70.cbs.push(cb);if(LZ70.busy||typeof document==="undefined"||!document.head)return;LZ70.busy=true;
 const e=document.createElement("script");e.src=LZ70.src;e.async=true;e.onload=()=>{LZ70.ok=true;LZ70.busy=false;LZ70.cbs.splice(0).forEach(f=>{try{f()}catch(x){console.error(x)}})};
 e.onerror=()=>{LZ70.busy=false;LZ70.cbs.length=0;e.remove();if(typeof toast==="function"&&/^(odd|bookings)$/.test(ROUTE.v))toast("That page didn't load. Check your connection and try again.","err")};document.head.appendChild(e)}
function lz70View(r,p){lz70(()=>{if(ROUTE.v===r)v12Rerender()});
 /* v70 perf: /odd paints its real heading before the chunk lands (the server prerenders it too), and the tall placeholder keeps the footer out of view (no shift) */
 if(r==="odd"&&!p)return'<section class="x7 x7-browse x7-sk"><div class="x7-hero"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span><span aria-current="page">Odd jobs</span></nav><div class="x7-hrow"><div><h1>Odd jobs <span class="muted">nearby</span></h1><p class="x7-sub">Small one-off tasks: yard work, snow, hauling, pet cleanup and more. Post one in a minute, or pick one up near you.</p></div></div></div></div><div class="wrap">'+lz12Sk()+"</div></section>";
 return'<section class="page x7-sk"><div class="wrap">'+lz12Sk()+"</div></section>"}
VIEWS.odd=p=>lz70View("odd",p);VIEWS.bookings=p=>lz70View("bookings",p);TITLES.odd="Odd jobs";TITLES.bookings="Bookings";
ENAV.splice(1,0,["odd","Odd jobs"]);
if(typeof window!=="undefined"&&window.addEventListener){const go70=()=>setTimeout(()=>(window.requestIdleCallback||setTimeout)(()=>lz70(),{timeout:2500}),900);if(document.readyState==="complete")go70();else window.addEventListener("load",go70)}
/* v70 (QA v69 polish 1): a photo that can't load (offline, not cached yet) shows a plain Linen placeholder, not a broken-image icon */
function ph70(i){if(!i||i.tagName!=="IMG"||i.dataset.x70)return;i.dataset.x70=1;i.removeAttribute("srcset");i.src="data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="#EAE7E0"/><path d="M1.5 1.6 2 1.15l.5.45v.6h-1z" fill="none" stroke="#0F2A44" stroke-opacity=".35" stroke-width=".08"/></svg>');if(!i.hasAttribute("alt"))i.alt="Photo unavailable offline"}
if(typeof document!=="undefined"&&document.addEventListener){document.addEventListener("error",e=>ph70(e.target),true);try{document.querySelectorAll("img").forEach(i=>{if(i.complete&&!i.naturalWidth&&i.getAttribute("src"))ph70(i)})}catch(e){}}
