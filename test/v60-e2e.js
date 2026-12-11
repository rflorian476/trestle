// v60 end-to-end. Self-contained. Covers health 2.43.0-sawyer / SW cache sawyer-v60 (or later) and the v60 round:
// signed-out /post prerendered (first HTML has the request wizard's first step, no JS preloads, CSP-hashed draft check; a draft in
// progress gets the skeleton back before first paint; the app takes over without a shift and the wizard still works; signed-in
// and ?query /post unchanged), the phone footer clearance at 390 (navy footer to the page end, beta disclaimer well clear of the
// tab bar on /, /signup, /estimate, /post, /prices, /faq; none at 1440), and the QA v56 ideas 2-3 (done in v57) still in place.
// Usage: node test/v60-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v60-"));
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
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v60-shots-"));fs.mkdirSync(SH,{recursive:true});

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(4[3-9]|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.43.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(6\d|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v60 or later");
  // QA v56 idea 2 (done in v57): the worker still marks the offline public shell with the signed-in first name
  ok(/data-s57/.test(sw.body)&&/__s56/.test(sw.body),"QA v56 idea 2 still in place: the worker keeps the /__s56 session record and marks the offline shell (data-s57)")}

 // --- QA v56 idea 3 (done in v57): photo placeholder shimmer, off with prefers-reduced-motion
 {const ix=(await req(L.port,"GET","/",H)).body;const cssU=(/href="(\/css\/app\.[0-9a-f]{10}\.css)"/.exec(ix)||[])[1];const css=cssU?(await req(L.port,"GET",cssU)).body:"";
  ok(/prefers-reduced-motion:\s*no-preference\)\s*\{\s*\.ph56\.ph57\{[^}]*animation:ph57/.test(css)&&/@keyframes ph57/.test(css),"QA v56 idea 3 still in place: .ph57 shimmer only under prefers-reduced-motion: no-preference",cssU);
  ok(/@media\s*\(max-width:\s*760px\)\s*\{\s*#foot:has\(>\s*\.efoot\)\{padding-bottom:0;margin-bottom:calc\(-1 \* var\(--tab59,\s*96px\)\)\}/.test(css),"the footer clearance rule ships in app.css (phones only)")}

 // --- /post first HTML (signed out): the wizard's first step is prerendered
 const PH=await req(L.port,"GET","/post",H);const b=PH.body;
 {const main=(/<main id="app"[^>]*>([\s\S]*?)<\/main>/.exec(b)||[])[1]||"";
  ok(PH.status===200&&/<div id="pre11">/.test(main)&&/<h1>Let's find the right pro\.<\/h1>/.test(main)&&(main.match(/<h1[\s>]/g)||[]).length===1,"signed-out /post: the first HTML has the wizard heading (one h1) inside #pre11",main.slice(0,300));
  ok((main.match(/data-cat="/g)||[]).length>=8&&/id="w11F"/.test(main)&&/What kind of pro do you need\?/.test(main),"signed-out /post: the trade cards and the form are in the first HTML");
  ok(!/<link rel="preload" href="\/js\//.test(b)&&/<header class="top[^"]*" id="top">[\s\S]{40,}?<\/header>/.test(b),"signed-out /post: no app JS preloads (fetched after first paint) and the real site header");
  ok(!/sk11 wrap" aria-hidden="true"><i style="height:34px;width:42%"><\/i><i style="height:16px;width:64%"><\/i><i style="height:220px"><\/i><i/.test(main),"signed-out /post: no skeleton in the first HTML");
  const sc=(/<script>(try\{var d60=[\s\S]*?)<\/script>/.exec(b)||[])[1];const csp=String(PH.headers["content-security-policy"]||"");
  ok(sc&&csp.includes("'sha256-"+require("crypto").createHash("sha256").update(sc).digest("base64")+"'"),"the draft check script is allowed by the page's CSP hash");
  ok(!/demo-homeowner|@sawyer\.test/.test(main),"no account data in the prerender")}
 {const q=await req(L.port,"GET","/post?cat=Plumbing&title=Leak",H);ok(q.status===200&&!/<div id="pre11">/.test(q.body),"/post?query (the estimate's prefilled link) is not prerendered (the app fills the draft)")}
 const ck=await login(L,"demo-homeowner@sawyer.test");
 {const s=await req(L.port,"GET","/post",Object.assign({Cookie:ck},H));ok(s.status===200&&!/<div id="pre11">/.test(s.body)&&!/Let's find the right pro/.test(s.body),"signed-in /post is not served the guest prerender")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,o)=>br.newContext(Object.assign({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"block"},o||{}));

 // JS off: the wizard's first step paints from the HTML alone
 for(const w of [390,1440]){const c=await ctxOf(w,{javaScriptEnabled:false});const p=await c.newPage();await p.goto(L.B+"/post",{waitUntil:"load"});
  const o=await p.evaluate(()=>{const h=document.querySelector("main h1");const r=h&&h.getBoundingClientRect();const cards=[...document.querySelectorAll("main [data-cat]")].filter(e=>e.getBoundingClientRect().height>20).length;return{h:h&&h.textContent,top:r&&r.top,vis:!!(r&&r.height>10&&r.top<innerHeight),cards}});
  ok(o.vis&&o.h==="Let's find the right pro."&&o.cards>=8,w+": JS off, /post shows the heading and the trade cards",J(o));
  if(w===390)await p.screenshot({path:path.join(SH,"v60-post-nojs-390.png")});await c.close()}

 // JS on: the app takes over without moving anything, and the wizard works
 for(const w of [390,1440]){const c=await ctxOf(w);const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));
  await p.addInitScript(()=>{window.__cls60=0;try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls60+=e.value}).observe({type:"layout-shift",buffered:true})}catch(e){}});
  await p.goto(L.B+"/post",{waitUntil:"networkidle"});await p.waitForTimeout(900);
  const o=await p.evaluate(()=>({h:(document.querySelector("main h1")||{}).textContent,pre:!!document.getElementById("pre11"),app:typeof render==="function",cls:window.__cls60}));
  ok(o.h==="Let's find the right pro."&&o.app&&o.cls<0.02,w+": after the app mounts /post is the same first step and nothing shifted (CLS < 0.02)",J(o));
  await p.click('main [data-cat="Plumbing"]');await p.waitForTimeout(700);
  const o2=await p.evaluate(()=>({h:(document.querySelector("main h1")||{}).textContent,cat:(typeof w11Get==="function"&&w11Get().cat)||"",t:!!document.getElementById("w11t")}));
  ok(o2.h==="What's going on?"&&o2.cat==="Plumbing"&&o2.t,w+": picking Plumbing moves the wizard to the Details step",J(o2));
  if(w===390)await p.screenshot({path:path.join(SH,"v60-post-step2-390.png")});
  ok(!errs.length,w+": no page errors on /post",J(errs));await c.close()}

 // a draft in progress: the prerendered first step is swapped for the skeleton before first paint, and the app shows the draft's step
 {const c=await ctxOf(390);await c.addInitScript(()=>{try{sessionStorage.setItem("sw11post",JSON.stringify({cat:"Electrical",sub:"",step:1,title:"Outlet sparks",desc:"",zip:"78704",urg:"soon"}))}catch(e){}});
  const p=await c.newPage();await p.route(/\/js\/a\d+\.[0-9a-f]{10}\.js$/,r=>r.abort());await p.goto(L.B+"/post",{waitUntil:"load"});await p.waitForTimeout(300);
  let o=await p.evaluate(()=>({pre:!!document.getElementById("pre11"),sk:!!document.querySelector("main .sk11")}));
  ok(!o.pre&&o.sk,"a visitor with a draft in progress gets the skeleton, not the fresh first step (app JS held back)",J(o));await p.close();
  const p2=await c.newPage();await p2.goto(L.B+"/post",{waitUntil:"networkidle"});await p2.waitForTimeout(800);
  o=await p2.evaluate(()=>({h:(document.querySelector("main h1")||{}).textContent,t:(document.getElementById("w11t")||{}).value}));
  ok(o.h==="What's going on?"&&o.t==="Outlet sparks","...and the app then opens their draft on its step",J(o));await c.close()}
 {const c=await ctxOf(390);const p=await c.newPage();await p.route(/\/js\/a\d+\.[0-9a-f]{10}\.js$/,r=>r.abort());await p.goto(L.B+"/post",{waitUntil:"load"});await p.waitForTimeout(300);
  const o=await p.evaluate(()=>({pre:!!document.getElementById("pre11")}));ok(o.pre,"without a draft the prerendered first step stays (app JS held back)",J(o));await c.close()}

 // --- footer clearance above the phone tab bar (390), none at 1440
 for(const u of ["/","/signup","/estimate","/post","/prices","/faq"]){for(const w of [390,1440]){const c=await ctxOf(w);const p=await c.newPage();await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(600);
  const o=await p.evaluate(async()=>{document.documentElement.style.scrollBehavior="auto";
   for(let k=0;k<4;k++){scrollTo(0,document.documentElement.scrollHeight);await new Promise(r=>setTimeout(r,300))}
   const t=document.getElementById("mtabs"),vis=!!(t&&getComputedStyle(t).display!=="none"&&t.offsetHeight);const tabTop=vis?t.getBoundingClientRect().top:innerHeight;
   const fn=[...document.querySelectorAll("#foot .footnote")].filter(e=>e.offsetHeight).pop();const rg=document.createRange();if(fn)rg.selectNodeContents(fn);const rs=fn?[...rg.getClientRects()]:[];
   const txt=rs.length?Math.max(...rs.map(r=>r.bottom)):null;const ef=document.querySelector("#foot>.efoot");const efb=ef?ef.getBoundingClientRect().bottom+scrollY:null;
   return{vis,tabTop:Math.round(tabTop),fnBox:fn?Math.round(fn.getBoundingClientRect().bottom):null,txt:txt&&Math.round(txt),fnTxt:fn&&fn.textContent.trim().slice(0,30),efEnd:efb&&Math.round(document.documentElement.scrollHeight-efb),pb:parseFloat(getComputedStyle(document.body).paddingBottom),clear:vis?innerHeight-t.getBoundingClientRect().top:0,
    fmb:parseFloat(getComputedStyle(document.getElementById("foot")).marginBottom),efpb:ef?parseFloat(getComputedStyle(ef).paddingBottom):null}});
  if(w===390){ok(o.vis&&/^Beta test/.test(o.fnTxt||"")&&o.fnBox<=o.tabTop-40&&o.txt<=o.tabTop-80,"390 "+u+": the beta disclaimer ends at least 40px (its box) / 80px (its text) above the tab bar",J(o));
   ok(o.efEnd!==null&&Math.abs(o.efEnd)<=1&&o.pb>=o.clear,"390 "+u+": the navy footer runs to the page end (no linen strip) and the body keeps its tab bar padding",J(o));
   if(["/","/signup","/post"].includes(u))await p.screenshot({path:path.join(SH,"v60-footer"+(u==="/"?"-home":u.replace(/\//g,"-"))+"-390.png")})}
  else ok(!o.vis&&o.fmb===0&&o.efpb!==null&&o.efpb<90,"1440 "+u+": no tab bar and the footer is unchanged",J(o));
  await c.close()}}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v60-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
