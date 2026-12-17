// v63 end-to-end. Self-contained. Covers the v63 round (local audit, Dec 17 2026):
// (1) signed-out /travel is prerendered like /jobs and /pros (mobile Lighthouse 90 -> 95-100, LCP ~3.5 s -> ~1.3 s): the first HTML
// carries the page with one h1, the critical CSS subset (app.css non-blocking + <noscript>, CSP-hashed flip), a high-priority hero
// photo and no JS preloads; ?query and signed-in /travel unchanged; subset-only paint identical to app.css; JS-off paint; takeover
// with CLS < 0.02 (cold and with fonts held 700 ms); (2) axe-core finds no violations on the ten key signed-out pages at 390/1440;
// (3) the header search button (#sk8) is named by its own "Search" text (WCAG 2.5.3), shortcut as aria-keyshortcuts;
// (4) the search pill's focused field shows a 2px navy ring (the linen fill alone was under 3:1); (5) footer column links,
// the /find breadcrumb and emergency link are 24px+ tall targets without moving anything.
// Usage: node test/v63-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v63-"));
 const env=Object.assign({},process.env,{HOST:"127.0.0.1",PORT:String(port),DATA_DIR:dir,RATE_X:"50"});
 for(const k of STRIP)if(!extra||!(k in extra))delete env[k];
 if(extra)Object.assign(env,extra);
 const child=spawn(process.execPath,[path.join(ROOT,"server.js")],{env,stdio:["ignore","pipe","pipe"]});
 let log="";child.stdout.on("data",d=>{log+=d});child.stderr.on("data",d=>{log+=d});
 return new Promise((res,no)=>{const t=setTimeout(()=>no(new Error("server did not start\n"+log.slice(-500))),15000);
  const wait=()=>{if(/live on/.test(log)){clearTimeout(t);res({child,dir,log:()=>log,port,B:"http://127.0.0.1:"+port,created})}else setTimeout(wait,30)};
  child.on("exit",c=>{clearTimeout(t);no(new Error("server exited "+c+"\n"+log.slice(-500)))});wait()})}
function stopApp(s,keepDir){return new Promise(res=>{if(!s||s.child.exitCode!==null){if(!keepDir)try{fs.rmSync(s.dir,{recursive:true,force:true})}catch(e){}return res()}
  const done=()=>{if(!keepDir)try{fs.rmSync(s.dir,{recursive:true,force:true})}catch(e){}res()};s.child.on("exit",done);s.child.kill("SIGTERM");setTimeout(()=>{try{s.child.kill("SIGKILL")}catch(e){}},3000)})}
function req(port,method,p,headers,body){return new Promise((res,no)=>{const r=http.request({hostname:"127.0.0.1",port,path:p,method,headers:headers||{}},rs=>{const ch=[];rs.on("data",c=>ch.push(c));rs.on("end",()=>{let buf=Buffer.concat(ch);const enc=rs.headers["content-encoding"];if(enc==="gzip")buf=zlib.gunzipSync(buf);else if(enc==="br")buf=zlib.brotliDecompressSync(buf);let json=null;try{json=JSON.parse(buf.toString("utf8"))}catch(e){}res({status:rs.statusCode,headers:rs.headers,body:buf.toString("utf8"),json})})});r.on("error",no);if(body)r.write(body);r.end()})}
const J=o=>JSON.stringify(o),JH={"Content-Type":"application/json"};

const SERVERS=[];let br=null;
const AXE=fs.readFileSync(require.resolve("axe-core/axe.min.js"),"utf8");
(async()=>{try{
 const L=await startApp();SERVERS.push(L);
 const H={Accept:"text/html"};
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v63-shots-"));fs.mkdirSync(SH,{recursive:true});
 const login=async(email,pw)=>{const r=await req(L.port,"POST","/api/login",JH,J({email,password:pw||"sawyer-demo-2026"}));return [].concat(r.headers["set-cookie"]||[]).map(c=>c.split(";")[0]).join("; ")};

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(4[6-9]|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.46.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(6[3-9]|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v63 or later")}

 // ===== (1) signed-out /travel is prerendered with the critical CSS subset and a high-priority hero photo
 const full=(await req(L.port,"GET","/",H)).body;const cssU=(/<link rel="stylesheet" href="(\/css\/app\.[0-9a-f]{10}\.css)">/.exec(full)||[])[1];
 const cssLen=cssU?(await req(L.port,"GET",cssU)).body.length:0;
 {const r=await req(L.port,"GET","/travel",H);const b=r.body;const head=b.slice(0,b.indexOf("</head>"));
  const pre=(/<div id="pre11">([\s\S]*?)<\/div><\/main>/.exec(b)||[])[1]||"";
  ok(r.status===200&&pre.length>3000&&(pre.match(/<h1[\s>]/g)||[]).length===1&&/<h1[^>]*>Traveler calls/.test(pre),"/travel: the first HTML carries the traveler calls page (one h1 'Traveler calls'), not the skeleton",pre.length);
  ok(!/<link rel="preload" href="\/js\//.test(head),"/travel: no app JS preloads before first paint");
  const st=(/<style id="crit61">([\s\S]*?)<\/style>/.exec(b)||[])[1]||"";
  ok(st.length>5000&&st.length<cssLen/5&&/--bg:#F7F6F3/i.test(st)&&/#0F2A44/i.test(st)&&/@font-face\{/.test(st),"/travel: a critical CSS subset with the fonts and Linen & Navy tokens ("+st.length+" of "+cssLen+" bytes)",st.length);
  const outside=head.replace(/<noscript>[\s\S]*?<\/noscript>/g,"");
  ok(!!cssU&&!/<link rel="stylesheet"(?![^>]*media="print")[^>]*>/.test(outside)&&head.includes('<link rel="stylesheet" href="'+cssU+'" media="print" id="css61"><noscript><link rel="stylesheet" href="'+cssU+'"></noscript>'),"/travel: app.css non-blocking (media=print) plus a <noscript> link");
  const fl=(/<script>(\(function\(\)\{var l=document\.getElementById\("css61"\)[\s\S]*?)<\/script>/.exec(b)||[])[1];const csp=String(r.headers["content-security-policy"]||"");
  ok(fl&&csp.includes("'sha256-"+require("crypto").createHash("sha256").update(fl).digest("base64")+"'"),"/travel: the stylesheet flip script is allowed by its CSP hash");
  const img=(pre.match(/<img\b[^>]*>/)||[""])[0];
  ok(/fetchpriority="high"/.test(img)&&/tr-road/.test(img)&&!/loading="lazy"/.test(img)&&(pre.match(/fetchpriority=/g)||[]).length===1,"/travel: the hero photo (largest paint) loads at high priority, only that one image",img.slice(0,160));
  ok(/robots" content="noindex, nofollow" data-sawyer-robots="beta"/.test(b)&&r.headers["x-robots-tag"]==="noindex, nofollow","/travel: still noindex during the beta")}
 for(const u of ["/travel?tab=how","/travel?tab=travelers","/travel?q=solar"]){const b=(await req(L.port,"GET",u,H)).body;ok(!/id="pre11"/.test(b)&&/class="sk11 wrap"/.test(b)&&!/crit61/.test(b),u+": not prerendered (skeleton, as before)")}
 {const ck=await login("demo-homeowner@sawyer.test");const b=(await req(L.port,"GET","/travel",Object.assign({Cookie:ck},H))).body;ok(!!ck&&!/id="pre11"/.test(b)&&!/crit61/.test(b),"signed-in /travel is not given the guest prerender")}
 {const r=await req(L.port,"GET","/traveling",H);ok(r.status===301&&r.headers.location==="/travel?tab=how","/traveling still redirects to /travel?tab=how")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,o)=>br.newContext(Object.assign({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"block"},o||{}));
 const SNAP=()=>{const out=[];let i=0;for(const e of document.querySelectorAll("body *")){i++;if(e.closest("script,style,noscript"))continue;const anim=e.getAnimations&&e.getAnimations().length;const cs=getComputedStyle(e);const o={};if(!anim)for(const k of cs)o[k]=cs.getPropertyValue(k);const r=e.getBoundingClientRect();out.push({k:e.tagName+"#"+e.id+"."+(typeof e.className==="string"?e.className:"")+"@"+i,o,r:anim?"":[r.x,r.y,r.width,r.height].map(Math.round).join(",")})}return out};
 for(const w of [390,1440]){const res=[];
  for(const block of [true,false]){const c=await ctxOf(w);const p=await c.newPage();await p.route(/\/js\/a\d+\.[0-9a-f]{10}\.js$/,r=>r.abort());if(block)await p.route(/\/css\/app\.[0-9a-f]{10}\.css$/,r=>r.abort());
   await p.goto(L.B+"/travel",{waitUntil:"load"});await p.waitForTimeout(500);await p.evaluate(()=>document.fonts.ready);res.push(await p.evaluate(SNAP));
   if(block)await p.screenshot({path:path.join(SH,"v63-travel-subset-"+w+".png")});await c.close()}
  const [a,f]=res;let d=[];if(a.length!==f.length)d.push("element count "+a.length+" vs "+f.length);else for(let i=0;i<a.length;i++){if(a[i].r!==f[i].r)d.push(a[i].k+" rect "+a[i].r+" vs "+f[i].r);for(const k in f[i].o)if(a[i].o[k]!==f[i].o[k])d.push(a[i].k+" "+k)}
  ok(a.length>100&&!d.length,w+" /travel: the inlined subset alone styles the first paint exactly like app.css ("+a.length+" elements)",J(d.slice(0,6)))}
 for(const w of [390,1440]){const c=await ctxOf(w,{javaScriptEnabled:false});const p=await c.newPage();await p.goto(L.B+"/travel",{waitUntil:"load"});
  const o=await p.evaluate(()=>{const h=document.querySelector("main h1"),r=h&&h.getBoundingClientRect();const im=document.querySelector("#pre11 img");return{h:h&&h.textContent.trim(),vis:!!(r&&r.height>10&&r.top<innerHeight),img:!!(im&&im.complete&&im.naturalWidth>0),
   full:[...document.styleSheets].some(s=>s.href&&/\/css\/app\./.test(s.href)&&s.media.mediaText!=="print"&&s.cssRules.length>1000)}});
  ok(o.vis&&o.h==="Traveler calls"&&o.img&&o.full,w+": JS off, /travel paints its heading and hero photo and gets the full stylesheet from <noscript>",J(o));await c.close()}
 for(const w of [390,1440])for(const slow of [false,true]){const c=await ctxOf(w);const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));
  if(slow)await p.route(/\/fonts\/.*\.woff2$/,async r=>{await new Promise(z=>setTimeout(z,700));await r.continue()});
  await p.addInitScript(()=>{window.__cls63=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls63+=e.value}).observe({type:"layout-shift",buffered:true})}catch(e){}});
  await p.goto(L.B+"/travel",{waitUntil:"networkidle"});await p.waitForFunction(()=>typeof render==="function"&&!document.getElementById("pre11"),null,{timeout:15000}).catch(()=>{});await p.waitForTimeout(900);
  const o=await p.evaluate(()=>({app:typeof render==="function",pre:!!document.getElementById("pre11"),h1:[...document.querySelectorAll("main h1")].map(h=>h.textContent.trim()),cards:document.querySelectorAll("main .t5c-t").length,media:(document.getElementById("css61")||{}).media,cls:window.__cls63}));
  ok(o.app&&!o.pre&&o.h1.length===1&&o.h1[0]==="Traveler calls"&&o.cards>=3&&o.media==="all"&&o.cls<0.02&&!errs.length,w+" /travel"+(slow?" (fonts held 700 ms)":"")+": the app takes over (one h1, the call cards) with CLS < 0.02 and no page errors",J([o,errs]));
  if(!slow){await p.click('a[href*="tab=travelers"]');await p.waitForTimeout(500);const t=await p.evaluate(()=>location.search+"|"+document.querySelectorAll("main h1").length);ok(/tab=travelers/.test(t)&&/\|1$/.test(t),w+" /travel: the Travelers tab still works after the takeover",t)}
  await c.close()}

 // ===== (2) axe-core: no violations on the key signed-out pages at 390 and 1440
 const ROUTES=["/","/find","/pros","/jobs","/prices","/post","/estimate","/signup","/travel","/myhome"];
 for(const w of [390,1440]){const c=await ctxOf(w,{bypassCSP:true});
  for(const u of ROUTES){const p=await c.newPage();await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(600);await p.addScriptTag({content:AXE});
   const v=await p.evaluate(async()=>(await axe.run(document,{resultTypes:["violations"]})).violations.map(x=>x.id+"("+x.impact+")"+x.nodes.slice(0,2).map(n=>n.target.join(" ")).join("|")));
   ok(!v.length,w+" "+u+": axe-core finds no accessibility violations",J(v));await p.close()}
  await c.close()}

 // ===== (3) header search button: named by its own visible text, shortcut as aria-keyshortcuts
 {const pt=fs.readFileSync(path.join(ROOT,"public/pre-top.html"),"utf8");const b=(/<button class="sk8"[\s\S]*?<\/button>/.exec(pt)||[""])[0];
  ok(b&&!/aria-label=/.test(b)&&/aria-keyshortcuts="Control\+K"/.test(b)&&/<span>Search<\/span><kbd aria-hidden="true">Ctrl K<\/kbd>/.test(b),"pre-top.html: #sk8 has no aria-label, aria-keyshortcuts and an aria-hidden shortcut hint",b.slice(0,200))}
 for(const w of [390,1440])for(const u of ["/","/jobs"]){const c=await ctxOf(w);const p=await c.newPage();await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(400);
  const n=await p.getByRole("button",{name:"Search",exact:true}).evaluateAll(els=>els.filter(e=>e.id==="sk8").length);
  const o=await p.evaluate(()=>{const b=document.getElementById("sk8");const s=b.querySelector("span"),k=b.querySelector("kbd"),r=s.getBoundingClientRect(),br=b.getBoundingClientRect();return{lab:b.getAttribute("aria-label"),ks:b.getAttribute("aria-keyshortcuts"),kh:k.getAttribute("aria-hidden"),sw:r.width,bw:Math.round(br.width),bh:Math.round(br.height)}});
  ok(n===1&&o.lab===null&&/^(Control|Meta)\+K$/.test(o.ks)&&o.kh==="true"&&(w<1181?o.sw<=1&&o.bw===44&&o.bh===44:o.sw>20&&o.bh>=38),w+" "+u+": the header search button's accessible name is 'Search' (icon only "+(w<1181?"with the text visually hidden":"plus visible text")+", 44px on phones)",J([n,o]))
  if(w===1440&&u==="/"){await p.click("#sk8");await p.waitForTimeout(300);const op=await p.evaluate(()=>!!document.querySelector("#modal:not([hidden]) input, [role=dialog] input"));ok(op,"1440: the header search button still opens the search palette");}
  await c.close()}

 // ===== (4) search pill: the focused segment shows a 2px navy ring
 for(const w of [390,1440])for(const u of ["/find"]){const c=await ctxOf(w);const p=await c.newPage();await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(400);
  const o=await p.evaluate(()=>{const segs=[...document.querySelectorAll("main .spill .seg")].filter(s=>s.querySelector("input,select"));const out=[];
   for(const s of segs){const f=s.querySelector("input,select");const before=getComputedStyle(s).boxShadow;f.focus({preventScroll:true});const on=getComputedStyle(s).boxShadow;f.blur();out.push({id:f.id,before,on})}return out});
  ok(o.length>=2&&o.every(x=>/rgb\(15, 42, 68\) 0px 0px 0px 2px inset/.test(x.on)&&!/rgb\(15, 42, 68\)/.test(x.before)),w+" "+u+": each search pill field shows a 2px navy ring when focused, none otherwise",J(o));await c.close()}

 // ===== (5) 24px targets: footer column links (same 28.8px pitch), /find breadcrumb and emergency link
 for(const w of [390,1440]){const c=await ctxOf(w);const p=await c.newPage();await p.goto(L.B+"/jobs",{waitUntil:"networkidle"});await p.waitForTimeout(400);
  const o=await p.evaluate(()=>{const cols=[...document.querySelectorAll(".efoot h2.fh9")].map(h=>[...h.parentElement.querySelectorAll(":scope>h2.fh9~a")]);const hs=[],pitch=[];
   for(const col of cols){col.forEach((a,i)=>{const r=a.getBoundingClientRect();hs.push(r.height);if(i)pitch.push(+(r.top-col[i-1].getBoundingClientRect().top).toFixed(1))})}return{n:hs.length,min:Math.min(...hs),pitch:[...new Set(pitch)]}});
  ok(o.n>=15&&o.min>=24&&(w<761||o.pitch.every(x=>Math.abs(x-28.8)<0.6)),w+": footer column links are 24px+ tall"+(w<761?"":" with the same 28.8px pitch as before"),J(o));
  await p.goto(L.B+"/find",{waitUntil:"networkidle"});await p.waitForTimeout(400);
  const f=await p.evaluate(()=>{const h=e=>e?Math.round(e.getBoundingClientRect().height*10)/10:null;return{crumb:h(document.querySelector(".fx-crumb a")),em:h(document.getElementById("emOn"))}});
  ok((f.crumb===null||f.crumb>=24)&&(f.em===null||f.em>=24),w+" /find: the breadcrumb and emergency links are 24px+ tall",J(f));
  await c.close()}


 // ===== (6) SW-122: keyboard focus shows on the navy footer and on light surfaces (two-tone ring)
 {const c=await ctxOf(1440);const p=await c.newPage();await p.goto(L.B+"/jobs",{waitUntil:"networkidle"});await p.waitForTimeout(300);
  const fr=async sel=>{await p.focus(sel);await p.keyboard.press("Shift+Tab");await p.keyboard.press("Tab");await p.waitForTimeout(450);return p.evaluate(()=>{const e=document.activeElement,cs=getComputedStyle(e);return{t:(e.textContent||"").trim().slice(0,30),fv:e.matches(":focus-visible"),os:cs.outlineStyle,oc:cs.outlineColor,ow:cs.outlineWidth,bs:cs.boxShadow}})};
  const f1=await fr(".efoot h2.fh9~a");const f2=await fr(".efoot .btn.primary");const f3=await fr("main a[href]");
  ok(f1.fv&&f1.os==="solid"&&f1.oc==="rgb(247, 246, 243)"&&/rgb\(247, 246, 243\)/.test(f1.bs),"1440: a focused footer link shows a linen outline + ring on the navy footer",J(f1));
  ok(f2.fv&&f2.os==="solid"&&f2.oc==="rgb(247, 246, 243)","1440: the footer's 'Find a pro' button shows the same linen focus outline",J(f2));
  ok(f3.fv&&/rgb\(247, 246, 243\) 0px 0px 0px 2px/.test(f3.bs)&&/rgb\(15, 42, 68\) 0px 0px 0px 4px/.test(f3.bs),"1440: a focused link on the linen page shows the two-tone ring (linen inside, navy outside)",J(f3));await c.close()}

 // ===== (7) SW-123: no clipping at 320px (WCAG reflow) on /post, /estimate, /pro/c1 and the other key pages
 {const c=await br.newContext({viewport:{width:320,height:640},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
  for(const u of ["/post","/estimate","/pro/c1","/p/c1","/","/find","/jobs","/prices","/signup","/travel","/pros"]){const p=await c.newPage();await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(500);
   const o=await p.evaluate(()=>{const out=[];for(const e of document.querySelectorAll("main *, #top *")){if(e.closest("svg"))continue;const r=e.getBoundingClientRect();if(!r.width||getComputedStyle(e).position==="fixed")continue;let sc=false;for(let a=e.parentElement;a&&a!==document.body;a=a.parentElement){const ac=getComputedStyle(a);if(/auto|scroll/.test(ac.overflowX)&&a.scrollWidth>a.clientWidth+1){sc=true;break}}if(!sc&&r.right>320.5)out.push(e.tagName+"."+String(e.className).slice(0,30)+" r="+Math.round(r.right))}return{n:out.length,top:out.slice(0,4),sw:document.documentElement.scrollWidth}});
   ok(!o.n&&o.sw<=320,"320: "+u+" fits the screen with nothing clipped",J(o));if(u==="/post"||u==="/estimate")await p.screenshot({path:path.join(SH,"v63-320"+u.replace("/","-")+".png")});await p.close()}
  await c.close()}

 // ===== (8) SW-124: the phone menu is a disclosure with Escape, focus kept, aria-controls and no focus leak
 {const c=await ctxOf(390);const p=await c.newPage();await p.goto(L.B+"/",{waitUntil:"networkidle"});await p.waitForTimeout(400);
  ok(await p.evaluate(()=>document.getElementById("menuBtn").getAttribute("aria-controls")==="mmenu63"&&!!document.getElementById("mmenu63")),"390: #menuBtn has aria-controls pointing at the menu panel (first HTML and after mount)");
  await p.focus("#menuBtn");await p.keyboard.press("Enter");await p.waitForTimeout(300);
  const a=await p.evaluate(()=>({act:document.activeElement.id,exp:document.getElementById("menuBtn").getAttribute("aria-expanded"),open:!document.getElementById("mmenu63").hidden}));
  ok(a.act==="menuBtn"&&a.exp==="true"&&a.open,"390: Enter opens the menu and focus stays on the menu button",J(a));
  const s=await p.evaluate(()=>{const mm=document.getElementById("mmenu63");mm.scrollTop=mm.scrollHeight;const l=[...mm.querySelectorAll("a")].pop(),t=document.getElementById("mtabs");return{last:l.textContent.trim(),bottom:l.getBoundingClientRect().bottom,bar:t?t.getBoundingClientRect().top:844}});
  ok(s.last==="Join as a pro"&&s.bottom<=s.bar-8,"390: the menu's last item, 'Join as a pro', can sit fully above the tab bar",J(s));
  await p.keyboard.press("Escape");await p.waitForTimeout(300);
  const b=await p.evaluate(()=>({act:document.activeElement.id,exp:document.getElementById("menuBtn").getAttribute("aria-expanded"),open:!document.getElementById("mmenu63").hidden}));
  ok(b.act==="menuBtn"&&b.exp==="false"&&!b.open,"390: Escape closes the menu and returns focus to the menu button",J(b));
  await p.keyboard.press("Enter");await p.waitForTimeout(250);const n=await p.evaluate(()=>document.querySelectorAll("#mmenu63 a").length);for(let i=0;i<=n;i++)await p.keyboard.press("Tab");await p.waitForTimeout(300);
  const d=await p.evaluate(()=>({inTop:document.getElementById("top").contains(document.activeElement),open:!document.getElementById("mmenu63").hidden}));
  ok(!d.inTop&&!d.open,"390: tabbing past the last menu item closes the menu (focus never lands behind an open panel)",J(d));await c.close()}

 // ===== (9) SW-127: /prices quote check validation
 {const c=await ctxOf(390);const p=await c.newPage();await p.goto(L.B+"/prices",{waitUntil:"networkidle"});await p.waitForTimeout(300);
  const chk=async v=>{await p.fill("#v26qa","");await p.type("#v26qa",v);await p.keyboard.press("Enter");await p.waitForTimeout(300);return p.evaluate(()=>{const o=document.getElementById("v26qO"),e=o.querySelector("[role=alert]");return{alert:e?e.textContent.trim():"",verdict:!!o.querySelector(".v26q-v"),inv:document.getElementById("v26qa").getAttribute("aria-invalid"),db:document.getElementById("v26qa").getAttribute("aria-describedby")}})};
  for(const v of ["1e12","abc","0","-100"]){const o=await chk(v);ok(/Enter a price like 1,850/.test(o.alert)&&!o.verdict&&o.inv==="true"&&o.db==="v26qErr",'/prices quote "'+v+'": an inline role=alert hint, aria-invalid, no verdict',J(o))}
  {const o=await chk("999999999");ok(/20 times/.test(o.alert)&&!o.verdict&&o.inv==="true","/prices: a quote 20x+ the typical high asks to double-check instead of giving a verdict",J(o))}
  for(const v of ["1,850","$2400","2.5k"]){const o=await chk(v);ok(!o.alert&&o.verdict&&o.inv===null,'/prices quote "'+v+'" still gets a verdict',J(o))}
  await c.close()}

 // ===== (10) SW-128/129/130: URL params and empty states
 {const c=await ctxOf(390);const p=await c.newPage();const look=async u=>{await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(400);return p.evaluate(()=>({note:((document.querySelector(".v63-note")||{}).textContent||"").trim(),ea:[...document.querySelectorAll(".v63-ea a")].map(a=>a.textContent.trim()+">"+a.getAttribute("href")),h1:((document.querySelector("main h1")||{}).textContent||"").trim(),h1h:Math.round((document.querySelector("main h1")||document.body).getBoundingClientRect().height),miles:(document.querySelector("#app select[name=miles]")||{}).value,zip:(document.querySelector("#app select[name=zip]")||{}).value}))};
  let o=await look("/find?q=plumber&zip=abcde");ok(/We don't cover ZIP abcde yet/.test(o.note)&&/near Austin, TX/.test(o.h1)&&o.zip==="78704","/find?zip=abcde: a 'we don't cover' note, and the heading and Near select agree (Austin)",J(o));
  o=await look("/jobs?zip=00000");ok(/We don't cover ZIP 00000 yet/.test(o.note),"/jobs?zip=00000: the same note",J(o));
  o=await look("/jobs?miles=999999");ok(o.miles==="500","/jobs?miles=999999 is clamped to 500 mi",J(o));
  o=await look("/jobs?miles=-5");ok(/distance isn't valid/.test(o.note)&&o.miles!=="-5","/jobs?miles=-5 uses the default distance with a note",J(o));
  o=await look("/jobs?q=zzqxv");ok(o.ea.length===2&&o.ea[0]==="Clear filters>/jobs"&&/miles=500/.test(o.ea[1]),"/jobs zero results offers Clear filters and Widen to 500 mi",J(o));
  o=await look("/jobs");ok(!o.ea.length&&!o.note,"/jobs with no filters has no note and no reset buttons",J(o));
  o=await look("/find?q="+"x".repeat(600));ok(o.h1.length<=130&&o.h1h<=160,"/find with a 600-character query: the echo is capped (100 chars) and the heading stays at most 3 lines",J({len:o.h1.length,h:o.h1h}));
  await p.goto(L.B+"/jobs",{waitUntil:"networkidle"});await p.focus("#jq");ok(await p.evaluate(()=>document.getElementById("jq").getAttribute("maxlength")==="100"),"search inputs take at most 100 characters");await c.close()}

 // ===== (11) SW-131: an unknown /pro/<id> is a real 404
 {const r=await req(L.port,"GET","/pro/zzz999",H);ok(r.status===404&&/Pro not found/.test(r.body)&&r.headers["x-robots-tag"]==="noindex, nofollow","/pro/zzz999 returns 404 'Pro not found' (was a 200 soft 404)",r.status);
  const k=await req(L.port,"GET","/pro/c1",H);ok(k.status===200,"/pro/c1 still 200")}

 // ===== (12) SW-134/135: tap targets and decorative step numbers
 {const c=await ctxOf(390);const p=await c.newPage();await p.goto(L.B+"/pro/c1",{waitUntil:"networkidle"});await p.waitForTimeout(400);
  const o=await p.evaluate(()=>[...document.querySelectorAll(".rp12")].map(b=>Math.round(b.getBoundingClientRect().height)));ok(o.length>0&&o.every(h=>h>=44),"390 /pro/c1: review Report buttons are 44px+ tall",J(o));
  await p.goto(L.B+"/pros",{waitUntil:"networkidle"});const n=await p.evaluate(()=>[...document.querySelectorAll(".step .num")].map(x=>x.getAttribute("aria-hidden")));ok(n.length>=3&&n.every(x=>x==="true"),"/pros: the big step numbers are aria-hidden",J(n));await c.close()
  const b=(await req(L.port,"GET","/pros",H)).body;ok(/<span class="num" aria-hidden="true">/.test(b)&&!/<span class="num">/.test(b),"/pros prerender: step numbers aria-hidden in the first HTML too")}

 // ===== (13) SW-136/137: forgot password recovery card, business owner carried into password sign-up
 // a production-mode server (codes can't be delivered, like the live beta) for the sign-in card checks
 {const P=await startApp({NODE_ENV:"production"});SERVERS.push(P);const c=await ctxOf(390);const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));await p.goto(P.B+"/signup",{waitUntil:"networkidle"});await p.waitForTimeout(500);
  await p.focus("#liForgot");await p.keyboard.press("Enter");await p.waitForTimeout(400);
  const o=await p.evaluate(()=>{const m=document.getElementById("modal");return{open:!!m&&!m.hidden,h:((m&&m.querySelector("h2"))||{}).textContent,pk:!!document.getElementById("v63fgPk"),sup:!!(m&&m.querySelector('a[href^="/contact"]')),toast:((document.getElementById("toasts")||{}).textContent||"").trim()}});
  ok(o.open&&/Can't get into your account/.test(o.h)&&o.pk&&o.sup&&!o.toast,"/signup Forgot password? opens a recovery card (passkey, contact support), not a toast",J(o));
  await p.keyboard.press("Escape");await p.waitForTimeout(200);await p.goto(P.B+"/signup",{waitUntil:"networkidle"});await p.waitForTimeout(400);
  await p.check('input[name="au-role"][value="business"]');await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!!document.getElementById("v63biz")),"/signup: choosing Business owner says so on the password sign-up form");
  const em="v63biz-"+Date.now()+"@example.com";await p.fill("#cu-n","Biz Owner");await p.fill("#cu-e",em);await p.fill("#cu-p","v63-correct-horse");const z=await p.$("#cu-z");if(z){const tag=await z.evaluate(e=>e.tagName);if(tag==="SELECT")await z.selectOption("78704");else await z.fill("78704")}
  await p.evaluate(()=>{const f=document.getElementById("cuf");f.requestSubmit?f.requestSubmit():f.submit()});
  await p.waitForFunction(()=>{try{const m=me();return !!m&&m.focus8==="business"}catch(e){return false}},null,{timeout:15000}).catch(()=>{});
  const s=await p.evaluate(()=>{const m=me();return m?{role:m.role,focus:m.focus8,acct:m.acct}:null});
  ok(s&&s.role==="customer"&&s.focus==="business"&&s.acct==="business","password sign-up with Business owner chosen lands as a business account",J(s));
  const del=await p.evaluate(async()=>(await fetch("/api/account/delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirm:"DELETE"})})).status);ok(del===200,"the throwaway business account is deleted",del);
  ok(!errs.length,"no page errors in the sign-in flows",J(errs));await c.close()}

 // ===== (14) SW-139..142: server-side checks
 {const su=await req(L.port,"POST","/api/signup",JH,J({kind:"customer",password:"v63-correct-horse",data:{name:"Quinn Vale",email:"v63h-"+Date.now()+"@example.com",zip:"78704"}}));const ck=(String(su.headers["set-cookie"]||"").match(/swsid=[^;]+/)||[])[0];
  const act=async(name,args)=>{const r=await req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));return{s:r.status,res:(r.json||{}).res||{}}};
  ok(!!ck,"throwaway homeowner signed up");
  for(const f of ["pm","local","travel"]){const r=await act("setFocus",[f]);ok(r.res.ok===false,"homeowner setFocus('"+f+"') is refused",J(r))}
  {const r=await act("setFocus",["business"]);ok(r.res.ok===true,"homeowner setFocus('business') still works",J(r))}
  {const r=await act("delAlert",["not-mine-123"]);ok(r.res.ok===false&&r.res.msg==="Not found","delAlert on an alert that isn't yours says Not found",J(r))}
  {const st=(await req(L.port,"GET","/api/state",{Cookie:ck})).json||{};const id=st.me||(st.state&&st.state.me);const r=await act("send",[id,"hi me"]);ok(!!id&&r.res.ok===false&&r.res.msg==="You can't message yourself.","messaging yourself says 'You can't message yourself.'",J(r))}
  {const r=await act("modDecide12",["review","x","ok",""]);ok(r.s===403&&r.res.ok===false,"modDecide12 from a non-staff account is HTTP 403 like modVerify19",J(r))}
  {const r=await act("sweep9",[]);ok(r.s===200&&r.res.ok===true,"sweep9 is still the caller's own housekeeping (200)",J(r))}
  const d=await req(L.port,"POST","/api/account/delete",Object.assign({Cookie:ck},JH),J({confirm:"DELETE"}));ok(d.status===200,"throwaway homeowner deleted",d.status)}


 // ===== (16) SW-132: skeleton-only pages say what's going on with JS off; prerendered pages don't carry the note
 {for(const u of ["/pricing","/faq","/tdash"]){const b=(await req(L.port,"GET",u,H)).body;ok(/<noscript><div class="wrap ns63"[^>]*><h1>This page needs JavaScript<\/h1>/.test(b),u+": a <noscript> note for JS-off visitors (no more endless skeleton)")}
  for(const u of ["/","/post","/jobs","/travel","/signup"]){const b=(await req(L.port,"GET",u,H)).body;ok(!/ns63/.test(b),u+": prerendered, so no JS-off note")}
  const c=await ctxOf(390,{javaScriptEnabled:false});const p=await c.newPage();await p.goto(L.B+"/faq",{waitUntil:"load"});
  const o=await p.evaluate(()=>{const h=[...document.querySelectorAll("h1")].find(x=>/needs JavaScript/.test(x.textContent));return !!(h&&h.getBoundingClientRect().height>10)});ok(o,"390 JS off: /faq shows the 'needs JavaScript' note");await c.close()}

 // ===== (17) SW-133: offline, uncached pages get the offline card, not the cached home under their URL
 {const sw=(await req(L.port,"GET","/sw.js")).body;ok(/new URL\(r\.url\)\.pathname==="\/"\?caches\.match\("\/"\)/.test(sw),"sw.js: only an exact / navigation falls back to the cached home");
  const c=await br.newContext({viewport:{width:1440,height:900}});const p=await c.newPage();await p.goto(L.B+"/",{waitUntil:"networkidle"});await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload({waitUntil:"networkidle"});await p.waitForTimeout(800);
  await p.waitForFunction(()=>caches.match("/").then(Boolean),null,{timeout:10000}).catch(()=>{});
  await c.setOffline(true);await p.goto(L.B+"/jobs",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(600);
  const o=await p.evaluate(()=>({t:document.title,off:!!document.getElementById("off56"),url:location.pathname}));ok(o.t==="You're offline · Sawyer"&&o.off&&o.url==="/jobs","offline /jobs (not cached) shows the You're offline card",J(o));
  await p.goto(L.B+"/",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(900);const h=await p.evaluate(()=>({bar:!!document.getElementById("off56b"),off:!!document.getElementById("off56")}));ok(h.bar&&!h.off,"offline / still shows the cached home with the offline bar",J(h));
  await c.setOffline(false);await c.close()}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v63-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
