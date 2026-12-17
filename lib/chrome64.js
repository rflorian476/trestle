"use strict";
/* v64 (QA v62 swarm SW-146 / VIS-4, VIS-5): one site chrome for the server-rendered pages that have no app JS (/terms,
   /privacy, /contact and the 404 pages). They used to carry a stripped-down header (logo + two links), no beta strip, no
   phone tab bar and a light mini footer, so a visitor landing there from search was stranded. They now get the same pieces
   as every app page, as static HTML and inline CSS (no scripts, no images, so the strict CSPs on these pages still hold):
   the navy beta strip, the white header with the main nav and Sign in / Join as a pro, the floating phone tab bar and the
   navy footer with the customer / pro / company columns. The 404 also gets a search box and the most useful links. */
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LOGO='<svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true"><rect x="31.5" y="6.5" width="5" height="9" rx="1.2" fill="#C94A12"/><path d="M24 5.2L42.5 19.4V39A4 4 0 0 1 38.5 43H9.5A4 4 0 0 1 5.5 39V19.4Z" fill="#0F2A44" stroke="#0F2A44" stroke-width="1.6" stroke-linejoin="round"/><path d="M29.6 22.2A5.1 4.6 0 1 0 24 26.4A5.1 4.6 0 1 1 18.4 30.6" fill="none" stroke="#F7F6F3" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ic=d=>'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
const ICON={home:"M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",find:"M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3",post:"M12 5v14M5 12h14",jobs:"M4 8h16v11H4zM9 8V5h6v3",user:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"};
const NAV=[["/find","Find pros"],["/projects","Projects"],["/estimate","Photo quote"],["/travel","Travel work"],["/jobs","Job board"],["/pricing","Pricing"],["/pros","For pros"]];
const TABS=[["/","Home","home"],["/find","Find","find"],["/post","Post","post"],["/jobs","Jobs","jobs"],["/signup","Sign in","user"]];
const CSS='.c64bar{background:#0F2A44;color:#F7F6F3;text-align:center;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:7px 12px}'
 +'header.c64h{background:#fff;border-bottom:1px solid #E6E1D8;position:sticky;top:0;z-index:20}header.c64h .c64in{max-width:1200px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;gap:20px}'
 +'header.c64h .brand{display:flex;align-items:center;gap:8px;font-weight:800;font-size:19px;color:#0F2A44;text-decoration:none;letter-spacing:.06em;text-transform:uppercase}'
 +'header.c64h nav.c64nav{display:flex;gap:4px;flex:1;flex-wrap:wrap}header.c64h nav.c64nav a{color:#0F2A44;text-decoration:none;font-size:14px;font-weight:600;padding:8px 10px;border-radius:10px}header.c64h nav.c64nav a:hover{background:#F2F0EB}'
 +'header.c64h .c64act{display:flex;gap:8px;align-items:center;margin-left:auto}header.c64h .c64act a{text-decoration:none;font-weight:700;font-size:14px;color:#0F2A44;padding:10px 14px;border-radius:12px;min-height:44px;display:inline-flex;align-items:center}header.c64h .c64act a.c64join{background:#0F2A44;color:#fff}'
 +'header.c64h a:focus-visible,nav.c64tabs a:focus-visible,footer.c64f a:focus-visible,.c64s :focus-visible{outline:2px solid #0F2A44;outline-offset:2px;box-shadow:0 0 0 4px #F7F6F3}'
 +'nav.c64tabs{display:none}'
 +'footer.c64f{background:#0F2A44;color:#D5DCE4;margin-top:40px;padding:36px 20px 28px;border:0;font-size:14px}footer.c64f .c64fi{max-width:1200px;margin:0 auto;display:grid;grid-template-columns:1.4fr repeat(3,1fr);gap:24px}'
 +'footer.c64f .c64fb{color:#fff;font-weight:800;font-size:18px;letter-spacing:.06em;text-transform:uppercase;display:flex;align-items:center;gap:8px;text-decoration:none}footer.c64f .c64fb svg rect{fill:#C94A12}footer.c64f .c64fb svg path:first-of-type{fill:#F7F6F3;stroke:#F7F6F3}footer.c64f .c64fb svg path:last-of-type{stroke:#0F2A44}'
 +'footer.c64f h2{color:#fff;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin:0 0 8px}footer.c64f a{display:block;color:#F7F6F3;text-decoration:none;padding:3px 0;margin:2px 0;width:auto;background:none}footer.c64f a:hover{text-decoration:underline}footer.c64f p{margin:10px 0 0;color:#C9D2DC}footer.c64f .c64fl{max-width:1200px;margin:22px auto 0;padding-top:16px;border-top:1px solid rgba(247,246,243,.16);color:#C9D2DC;font-size:13px}'
 +'@media (max-width:980px){header.c64h nav.c64nav{display:none}}'
 +'@media (max-width:760px){.c64bar{font-size:10.5px;letter-spacing:.04em}body{padding-bottom:96px}header.c64h .c64act a.c64in2{display:none}footer.c64f .c64fi{grid-template-columns:1fr 1fr}footer.c64f .c64fi>div:first-child{grid-column:1/-1}'
 +'nav.c64tabs{display:flex;position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:30;justify-content:space-around;padding:6px;border-radius:20px;background:rgba(255,255,255,.96);border:1px solid #E6E1D8;box-shadow:0 10px 30px -12px rgba(15,42,68,.35)}'
 +'nav.c64tabs a{flex:1;display:grid;justify-items:center;gap:2px;padding:6px 0;min-height:48px;border-radius:14px;color:#4A5563;text-decoration:none;font-size:11px;font-weight:700}nav.c64tabs a[aria-current]{color:#0F2A44;background:#F2F0EB}}'
 +'.c64s{display:flex;gap:8px;margin:18px 0 8px;flex-wrap:wrap}.c64s label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.c64s input.c64q{flex:1;min-width:0;width:auto;margin:0;font:inherit;padding:11px 14px;min-height:46px;border:1px solid #C9C3B6;border-radius:12px;background:#fff;color:#0F2A44}'
 +'.c64s button.c64go{width:auto;margin:0;min-height:46px;padding:0 18px;border:0;border-radius:12px;background:#C94A12;color:#fff;font:inherit;font-weight:800;cursor:pointer}.c64s button.c64go:hover{background:#A83D0F}'
 +'.c64links{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0;padding:0;list-style:none}.c64links a{display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border:1px solid #E6E1D8;border-radius:999px;background:#fff;color:#0F2A44;text-decoration:none;font-weight:700;font-size:14px}.c64links a:hover{border-color:#0F2A44}';
function header(o){o=o||{};const brand=o.brand||"Sawyer",path=o.path||"";
 return '<div class="c64bar" role="status">'+esc(brand)+' beta · test mode · don\'t post sensitive info</div>'
 +'<header class="c64h"><div class="c64in"><a class="brand" href="/" aria-label="'+esc(brand)+' home">'+LOGO+esc(brand)+'</a>'
 +'<nav class="c64nav" aria-label="Main">'+NAV.map(([h,t])=>'<a href="'+h+'"'+(path===h?' aria-current="page"':"")+'>'+t+'</a>').join("")+'</nav>'
 +'<div class="c64act"><a class="c64in2" href="/signup">Sign in</a><a class="c64join" href="/join">Join as a pro</a></div></div></header>'}
function tabs(o){o=o||{};const path=o.path||"";return '<nav class="c64tabs" aria-label="Quick links">'+TABS.map(([h,t,i])=>'<a href="'+h+'"'+(path===h?' aria-current="page"':"")+'>'+ic(ICON[i])+'<span>'+t+'</span></a>').join("")+'</nav>'}
function footer(o){o=o||{};const brand=o.brand||"Sawyer",path=o.path||"";const L=(h,t)=>'<a href="'+h+'"'+(path===h?' aria-current="page"':"")+'>'+t+'</a>';
 return '<footer class="c64f"><div class="c64fi"><div><a class="c64fb" href="/" aria-label="'+esc(brand)+' home">'+LOGO+esc(brand)+'</a><p>Hire pros you\'d trust with your house. Built for pros in every state.</p></div>'
 +'<div><h2>Customers</h2>'+L("/","Home")+L("/find","Find a pro")+L("/post","Post a job")+L("/hire","Pros by city")+L("/prices","Price guide")+'</div>'
 +'<div><h2>Pros</h2>'+L("/pros","Why "+esc(brand))+L("/pricing","Pricing")+L("/jobs","Job board")+L("/travel","Traveler jobs")+'</div>'
 +'<div><h2>Company</h2>'+L("/about","About")+L("/faq","FAQ")+L("/credits","Photo credits")+L("/terms","Terms")+L("/privacy","Privacy")+L("/contact","Contact")+'</div></div>'
 +'<div class="c64fl">© 2026 '+esc(brand)+'. Beta test: every pro, customer, job and review in this beta is fictional sample data. Payments are in test mode.</div></footer>'}
function notFoundExtras(){return '<form class="c64s" action="/find" method="get" role="search"><label for="c64q">Search pros, trades or towns</label><input class="c64q" id="c64q" name="q" type="search" maxlength="100" placeholder="Search pros, trades or towns"><button class="c64go" type="submit">Search</button></form>'
 +'<ul class="c64links" aria-label="Popular pages"><li><a href="/find">Find pros</a></li><li><a href="/post">Post a job</a></li><li><a href="/prices">Price guide</a></li><li><a href="/faq">FAQ</a></li><li><a href="/">Home</a></li></ul>'}
module.exports={CSS,LOGO,header,tabs,footer,notFoundExtras,esc};
