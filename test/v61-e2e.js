// v61 end-to-end. Self-contained. Covers health 2.44.0-sawyer / SW cache sawyer-v61 (or later) and the v61 round:
// (1) the /post request wizard's validation is inline under the field (no floating toast over "Helpful to mention" or the form)
// at 390 and 1440, signed out and signed in, and on phones every other toast sits above the tab bar; (2) on phones a focused
// field is scrolled clear of the floating tab bar (the "Describe the job" box half under the bar), never for fixed chrome, and
// not at all on desktop; (3)+(4) signed-out /post, /estimate, /signup, /pros, /jobs, /myhome inline a critical CSS subset and
// load app.css non-blocking (media=print flipped by a CSP-hashed script, <noscript> link), the subset styles the first paint
// exactly like the full sheet, the app JS waits for the full sheet, JS-off still gets the full sheet, CLS stays < 0.02, and
// /, /prices, signed-out /dash, signed-in pages and ?query pages keep the one hashed stylesheet.
// Usage: node test/v61-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v61-"));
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

const stateOf=r=>(r.json&&(r.json.state||r.json))||{};
const sigCk=r=>(String(r.headers["set-cookie"]||"").match(/swsid=[^;]+/)||[])[0];
const FH={"Content-Type":"application/x-www-form-urlencoded"};
const form=o=>new URLSearchParams(o).toString();
function mockResend(){const inbox=[];const srv=http.createServer((rq,rs)=>{const ch=[];rq.on("data",c=>ch.push(c));rq.on("end",()=>{try{inbox.push(JSON.parse(Buffer.concat(ch).toString()))}catch(e){inbox.push(null)}rs.writeHead(200,{"Content-Type":"application/json"});rs.end(JSON.stringify({id:"mock_"+inbox.length}))})});
 return new Promise(res=>srv.listen(0,"127.0.0.1",()=>res({srv,inbox,url:"http://127.0.0.1:"+srv.address().port+"/emails"})))}

const SERVERS=[];let br=null;
(async()=>{try{
 const L=await startApp();SERVERS.push(L);
 const H={Accept:"text/html"};
 const login=async(S,email,pw)=>sigCk(await req(S.port,"POST","/api/login",JH,J({email,password:pw||"sawyer-demo-2026"})));
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v61-shots-"));fs.mkdirSync(SH,{recursive:true});

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(4[4-9]|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.44.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(6[1-9]|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v61 or later")}

 // --- critical CSS in the first HTML
 const CRIT=["/post","/estimate","/signup","/pros","/jobs","/myhome"];
 const full=(await req(L.port,"GET","/",H)).body;const cssU=(/<link rel="stylesheet" href="(\/css\/app\.[0-9a-f]{10}\.css)">/.exec(full)||[])[1];
 ok(!!cssU&&!/crit61/.test(full),"/ keeps the one hashed stylesheet link and no inlined subset (v21)",cssU);
 const cssLen=cssU?(await req(L.port,"GET",cssU)).body.length:0;
 for(const u of CRIT){const r=await req(L.port,"GET",u,H);const b=r.body;const head=b.slice(0,b.indexOf("</head>"));
  const st=(/<style id="crit61">([\s\S]*?)<\/style>/.exec(b)||[])[1]||"";
  ok(r.status===200&&/<div id="pre11">/.test(b)&&st.length>5000&&st.length<60000&&st.length<cssLen/5,u+": the first HTML inlines a critical CSS subset ("+st.length+" of "+cssLen+" bytes)",st.length);
  ok(/@font-face\{/.test(st)&&/--bg:#F7F6F3/i.test(st)&&/#0F2A44/i.test(st),u+": the subset carries the fonts and the Linen & Navy tokens");
  const outside=head.replace(/<noscript>[\s\S]*?<\/noscript>/g,"");
  ok(!/<link rel="stylesheet"(?![^>]*media="print")[^>]*>/.test(outside)&&new RegExp('<link rel="stylesheet" href="'+cssU.replace(/\./g,"\\.")+'" media="print" id="css61"><noscript><link rel="stylesheet" href="'+cssU.replace(/\./g,"\\.")+'"></noscript>').test(head),u+": app.css is linked non-blocking (media=print) plus a <noscript> link, nothing render-blocking",head.match(/<link rel="stylesheet"[^>]*>/g));
  const fl=(/<script>(\(function\(\)\{var l=document\.getElementById\("css61"\)[\s\S]*?)<\/script>/.exec(b)||[])[1];const csp=String(r.headers["content-security-policy"]||"");
  ok(fl&&csp.includes("'sha256-"+require("crypto").createHash("sha256").update(fl).digest("base64")+"'")&&!/unsafe-inline'[^;]*script|script-src[^;]*unsafe-inline/.test(csp),u+": the stylesheet flip script is allowed by its CSP hash (no unsafe-inline scripts)")}
 for(const u of ["/","/prices","/find","/dash","/post?cat=Plumbing&title=Leak"]){const b=(await req(L.port,"GET",u,H)).body;ok(!/crit61|css61/.test(b)&&(/<link rel="stylesheet" href="\/css\/app\.[0-9a-f]{10}\.css">/.test(b)||/id="css44"/.test(b)),u+": unchanged (one blocking hashed stylesheet, no subset)")}
 const ck=await login(L,"demo-homeowner@sawyer.test");
 for(const u of ["/post","/estimate"]){const b=(await req(L.port,"GET",u,Object.assign({Cookie:ck},H))).body;ok(!/crit61/.test(b),"signed-in "+u+" is not given the guest subset")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,o)=>br.newContext(Object.assign({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"block"},o||{}));
 const SNAP=()=>{const out=[];let i=0;for(const e of document.querySelectorAll("body *")){i++;if(e.closest("script,style,noscript"))continue;const anim=e.getAnimations&&e.getAnimations().length;const cs=getComputedStyle(e);const o={};if(!anim)for(const k of cs)o[k]=cs.getPropertyValue(k);const r=e.getBoundingClientRect();out.push({k:e.tagName+"#"+e.id+"."+(typeof e.className==="string"?e.className:"")+"@"+i,o,r:anim?"":[r.x,r.y,r.width,r.height].map(Math.round).join(",")})}return out};

 // subset-only first paint === full sheet (app JS held back in both, so this is the prerendered page as first painted)
 for(const u of ["/post","/estimate","/signup","/jobs"])for(const w of [390,1440]){const res=[];
  for(const block of [true,false]){const c=await ctxOf(w);const p=await c.newPage();await p.route(/\/js\/a\d+\.[0-9a-f]{10}\.js$/,r=>r.abort());if(block)await p.route(/\/css\/app\.[0-9a-f]{10}\.css$/,r=>r.abort());
   await p.goto(L.B+u,{waitUntil:"load"});await p.waitForTimeout(500);await p.evaluate(()=>document.fonts.ready);res.push(await p.evaluate(SNAP));
   if(u==="/post"&&w===390)await p.screenshot({path:path.join(SH,"v61-post-"+(block?"subset":"full")+"-390.png")});await c.close()}
  const [a,f]=res;let d=[];if(a.length!==f.length)d.push("element count "+a.length+" vs "+f.length);else for(let i=0;i<a.length;i++){if(a[i].r!==f[i].r)d.push(a[i].k+" rect "+a[i].r+" vs "+f[i].r);for(const k in f[i].o)if(a[i].o[k]!==f[i].o[k])d.push(a[i].k+" "+k)}
  ok(a.length>100&&!d.length,w+" "+u+": the inlined subset alone styles the first paint exactly like app.css ("+a.length+" elements, every computed property and box)",J(d.slice(0,6)))}

 // JS off: the <noscript> link loads the full sheet
 for(const w of [390,1440]){const c=await ctxOf(w,{javaScriptEnabled:false});const p=await c.newPage();await p.goto(L.B+"/post",{waitUntil:"load"});
  const o=await p.evaluate(()=>{const h=document.querySelector("main h1"),r=h&&h.getBoundingClientRect();return{h:h&&h.textContent,vis:!!(r&&r.height>10&&r.top<innerHeight),cards:[...document.querySelectorAll("main [data-cat]")].filter(e=>e.getBoundingClientRect().height>20).length,
   full:[...document.styleSheets].some(s=>s.href&&/\/css\/app\./.test(s.href)&&s.media.mediaText!=="print"&&s.cssRules.length>1000)}});
  ok(o.vis&&o.h==="Let's find the right pro."&&o.cards>=8&&o.full,w+": JS off, /post paints the first step and gets the full stylesheet from <noscript>",J(o));await c.close()}

 // JS on: the app waits for the full sheet, then mounts without a shift
 {const c=await ctxOf(390);const p=await c.newPage();let release;const gate=new Promise(r=>release=r);
  await p.route(/\/css\/app\.[0-9a-f]{10}\.css$/,async r=>{await gate;await r.continue()});
  await p.goto(L.B+"/post",{waitUntil:"domcontentloaded"});await p.waitForTimeout(1500);
  const o1=await p.evaluate(()=>({app:typeof render==="function",pre:!!document.getElementById("pre11"),media:document.getElementById("css61").media}));
  release();await p.waitForFunction(()=>typeof render==="function"&&!!document.getElementById("w11F"),null,{timeout:15000});await p.waitForTimeout(500);
  const o2=await p.evaluate(()=>({app:typeof render==="function",media:document.getElementById("css61").media}));
  ok(!o1.app&&o1.pre&&o1.media==="print"&&o2.app&&o2.media==="all","the app JS waits for the full stylesheet (held 1.5 s: prerender only, no app), then mounts once it has loaded",J([o1,o2]));await c.close()}
 for(const u of ["/post","/signup","/estimate"])for(const w of [390,1440]){const c=await ctxOf(w);const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));
  await p.addInitScript(()=>{window.__cls61=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls61+=e.value}).observe({type:"layout-shift",buffered:true})}catch(e){}});
  await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(900);
  const o=await p.evaluate(()=>({app:typeof render==="function",media:(document.getElementById("css61")||{}).media,cls:window.__cls61}));
  ok(o.app&&o.media==="all"&&o.cls<0.02&&!errs.length,w+" "+u+": the app mounts on the full sheet with CLS < 0.02 and no page errors",J([o,errs]));await c.close()}

 // --- (1) wizard validation inline, (2) focused fields clear the phone tab bar
 const geo=()=>{const R=e=>e?e.getBoundingClientRect():null;const t=document.getElementById("mtabs"),hd=document.getElementById("top");const bar=t&&getComputedStyle(t).display!=="none"?R(t).top:innerHeight;
  const err=document.querySelector(".w61-err");const toasts=[...document.querySelectorAll("#toasts .toast")].filter(x=>x.offsetHeight).map(x=>x.textContent.trim());
  return{bar,hdr:hd&&getComputedStyle(hd).position==="sticky"?R(hd).bottom:0,err:err&&err.textContent.trim(),errR:err&&R(err).toJSON(),role:err&&err.getAttribute("role"),act:document.activeElement&&document.activeElement.id,toasts}};
 const fieldOk=(g,f)=>g.errR&&f&&g.errR.top>=f.bottom-1&&g.errR.bottom<=g.bar-4&&f.top>=g.hdr-1;
 for(const [w,signed] of [[390,false],[1440,false],[390,true],[1440,true]]){const c=await ctxOf(w);if(signed){await c.addCookies([{name:"swsid",value:ck.split("=")[1],url:L.B}])}
  const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));const tag=w+(signed?" signed-in":" signed-out");
  await p.goto(L.B+"/post",{waitUntil:"networkidle"});await p.waitForFunction(()=>typeof render==="function"&&!!document.getElementById("w11F"));await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";try{sessionStorage.removeItem("sw11post")}catch(e){}});
  await p.evaluate(()=>{const s=w11Get();s.step=0;s.cat="";w11Set(s);render()});await p.waitForTimeout(300);
  await p.click("#w11Next");await p.waitForTimeout(300);let g=await p.evaluate(geo);
  ok(g.err==="Pick a trade to continue"&&g.role==="alert"&&!g.toasts.length,tag+": Continue with no trade says so inline under the trade cards, no toast",J(g));
  await p.click('main [data-cat="Plumbing"]');await p.waitForSelector("#w11t");await p.evaluate(()=>{document.getElementById("w11t").value="";document.getElementById("w11d").value="";document.getElementById("w11F").dispatchEvent(new Event("input",{bubbles:true}));scrollTo(0,420)});
  ok(!(await p.$(".w61-err")),tag+": the message is gone on the next step");
  await p.click("#w11Next");await p.waitForTimeout(400);g=await p.evaluate(geo);
  const t=await p.evaluate(()=>{const f=document.getElementById("w11t"),tips=document.querySelector(".w11-tips");return{f:f.getBoundingClientRect().toJSON(),inv:f.getAttribute("aria-invalid"),db:f.getAttribute("aria-describedby"),tips:tips&&tips.getBoundingClientRect().toJSON(),lab:document.querySelector('label[for="w11t"]').getBoundingClientRect().toJSON()}});
  ok(g.err==="Add a short title (4+ characters)"&&g.act==="w11t"&&t.inv==="true"&&/\bw61e\b/.test(t.db||"")&&!g.toasts.length,tag+": an empty title is flagged inline (role=alert, aria-invalid, described-by), focused, no toast",J([g,t.inv,t.db]));
  ok(fieldOk(g,t.f)&&t.lab.top>=g.hdr-1&&(!t.tips||g.errR.bottom<=t.tips.top),tag+": the field, its label and the message sit between the sticky header and the tab bar, above 'Helpful to mention' (nothing covered)",J([g,t]));
  if(w===390&&!signed)await p.screenshot({path:path.join(SH,"v61-post-title-error-390.png")});
  await p.type("#w11t","Leaky water heater");ok(!(await p.$(".w61-err"))&&!(await p.$("#w11t[aria-invalid]")),tag+": typing in the title clears the message");
  await p.evaluate(()=>scrollTo(0,0));await p.click("#w11Next");await p.waitForTimeout(400);g=await p.evaluate(geo);
  const d=await p.evaluate(()=>document.getElementById("w11d").getBoundingClientRect().toJSON());
  ok(g.err==="Describe the job in a sentence or two"&&g.act==="w11d"&&fieldOk(g,d)&&!g.toasts.length,tag+": a missing description is flagged inline under the box, in view above the tab bar",J([g,d]));
  if(w===390&&!signed)await p.screenshot({path:path.join(SH,"v61-post-desc-error-390.png")});
  await p.fill("#w11d","The tank is dripping from the bottom and the floor is wet.");await p.click("#w11Next");await p.waitForSelector("#w11z");
  await p.evaluate(()=>{const r=document.querySelector('input[name="bud"][value="custom"]');if(r){r.click()}});await p.waitForTimeout(300);
  await p.evaluate(()=>{const b=document.getElementById("w11b");if(b)b.value="";document.getElementById("w11F").dispatchEvent(new Event("input",{bubbles:true}))});
  await p.click("#w11Next");await p.waitForTimeout(400);g=await p.evaluate(geo);const bb=await p.evaluate(()=>{const b=document.getElementById("w11b");return b&&b.getBoundingClientRect().toJSON()});
  ok(g.err==="Add your budget, or pick Not sure yet"&&g.act==="w11b"&&fieldOk(g,bb)&&!g.toasts.length,tag+": a custom budget left empty is flagged inline under the budget field",J([g,bb]));
  await p.fill("#w11b","$900");await p.click("#w11Next");await p.waitForTimeout(500);
  ok(await p.evaluate(()=>/Ready to send/.test((document.querySelector("main h1")||{}).textContent||"")&&!document.querySelector(".w61-err")),tag+": with everything filled the wizard moves on to the review step (nothing sent)");
  // toasts: above the tab bar on phones, unchanged on desktop
  const tp=await p.evaluate(async()=>{toast("v61 toast check");await new Promise(r=>setTimeout(r,450));const e=[...document.querySelectorAll("#toasts .toast")].pop();const t=document.getElementById("mtabs");return{b:e.getBoundingClientRect().bottom,bar:t&&getComputedStyle(t).display!=="none"?t.getBoundingClientRect().top:null,ih:innerHeight,cb:parseFloat(getComputedStyle(document.getElementById("toasts")).bottom)}});
  if(w===390)ok(tp.bar&&tp.b<=tp.bar-4,tag+": a toast sits above the floating tab bar",J(tp));else ok(tp.bar===null&&tp.cb===24,tag+": desktop toasts keep their place (24px up)",J(tp));
  ok(!errs.length,tag+": no page errors",J(errs));await c.close()}

 // (2) a field half under the tab bar: tapping it scrolls it fully above the bar; desktop never scrolls on focus
 {const c=await ctxOf(390);await c.addInitScript(()=>{try{sessionStorage.setItem("sw11post",JSON.stringify({cat:"Plumbing",sub:"",step:1,title:"Leaky water heater",desc:"",zip:"78704",urg:"soon"}))}catch(e){}});const p=await c.newPage();
  await p.goto(L.B+"/post",{waitUntil:"networkidle"});await p.waitForSelector("#w11d");await p.waitForTimeout(400);
  const before=await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";const d=document.getElementById("w11d"),t=document.getElementById("mtabs");const bar=t.getBoundingClientRect().top;scrollBy(0,d.getBoundingClientRect().top-(bar-50));const r=d.getBoundingClientRect();return{top:r.top,bottom:r.bottom,bar}});
  ok(before.bottom>before.bar+40,"390: set-up, the description box runs under the tab bar",J(before));
  await p.screenshot({path:path.join(SH,"v61-desc-under-bar-390.png")});
  await p.touchscreen.tap(120,before.top+20);await p.waitForTimeout(400);
  const after=await p.evaluate(()=>{const d=document.getElementById("w11d").getBoundingClientRect(),t=document.getElementById("mtabs").getBoundingClientRect(),h=document.getElementById("top").getBoundingClientRect();return{act:document.activeElement.id,top:d.top,bottom:d.bottom,bar:t.top,hdr:h.bottom}});
  ok(after.act==="w11d"&&after.bottom<=after.bar-8&&after.top>=after.hdr,"390: tapping the half-covered description box scrolls it fully above the tab bar (top stays under the header)",J(after));
  await p.screenshot({path:path.join(SH,"v61-desc-focused-390.png")});
  const tb=await p.evaluate(()=>{document.activeElement.blur();const t=document.getElementById("w11t");const bar=document.getElementById("mtabs").getBoundingClientRect().top;scrollBy(0,t.getBoundingClientRect().top-(bar-20));const y=scrollY;t.focus({preventScroll:true});return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const f=t.getBoundingClientRect();r({moved:scrollY-y,bottom:f.bottom,bar})})))});
  ok(tb.moved>0&&tb.bottom<=tb.bar-8,"390: a field focused from script or the keyboard while under the bar is brought above it too",J(tb));
  const hs=await p.evaluate(()=>{const i=document.querySelector("#top input:not([type=hidden])");if(!i)return{none:true};scrollTo(0,300);const y=scrollY;i.focus();return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r({moved:scrollY-y}))))});
  ok(hs.none||hs.moved===0,"390: focusing a field in the sticky header never scrolls the page",J(hs));await c.close()}
 {const c=await ctxOf(1440);await c.addInitScript(()=>{try{sessionStorage.setItem("sw11post",JSON.stringify({cat:"Plumbing",sub:"",step:1,title:"Leaky water heater",desc:"",zip:"78704",urg:"soon"}))}catch(e){}});const p=await c.newPage();
  await p.goto(L.B+"/post",{waitUntil:"networkidle"});await p.waitForSelector("#w11d");await p.waitForTimeout(300);
  const o=await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";const d=document.getElementById("w11d");scrollBy(0,d.getBoundingClientRect().top-(innerHeight-60));const y=scrollY;d.focus({preventScroll:true});return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r({moved:scrollY-y}))))});
  ok(o.moved===0,"1440: focusing a field never scrolls on desktop (no tab bar)",J(o));await c.close()}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v61-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
