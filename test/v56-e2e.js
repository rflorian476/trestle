// v56 end-to-end. Self-contained. Covers health 2.39.0-sawyer / SW cache sawyer-v56 (or later); SW-118 (after a warm signed-in
// load, an offline hard reload of /bills or /invoice/<id> shows the "You're offline" card with the signed-in header, never the
// guest "Sign in or join free" wall; an offline reload of / shows the cached home marked with a "You're offline" bar; sign-out
// drops the worker's signed-in flag); QA v55 ideas: a slim offline bar when the app draws from memory during in-app navigation,
// descriptive alt text and color placeholders on the home "What it looks like when it works" photos, and a "Dates not set" chip
// on the PM board for projects posted with flexible or empty dates.
// Usage: node test/v56-e2e.js [shots dir]
// Usage: node test/v54-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v56-"));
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
 const run=Math.random().toString(36).slice(2,8);
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v56-shots-"));fs.mkdirSync(SH,{recursive:true});
 const L=await startApp();SERVERS.push(L);
 const H={Accept:"text/html"};
 const login=async(S,email,pw)=>sigCk(await req(S.port,"POST","/api/login",JH,J({email,password:pw||"sawyer-demo-2026"})));
 const act=(ck,name,args)=>req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));

 // --- version / SW cache / SW logic
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(39|[4-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.39.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(5[6-9]|[6-9]\d)"/.test(sw.body),"service worker cache is sawyer-v56 or later");
  ok(/sawyer-session/.test(sw.body)&&/offNav56/.test(sw.body)&&!/\.catch\(\(\)=>caches\.match\("\/"\)\)\);return\}/.test(sw.body),"SW-118: a failed navigation goes through offNav56 (no bare fallback to the public shell)");
  ok(/You're offline · Sawyer/.test(sw.body)&&/Content-Security-Policy/.test(sw.body),"the worker carries the themed offline page with its own CSP")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,ck,sw)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:sw?"allow":"block"});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:L.B}])}return c};
 const look=p=>p.evaluate(()=>({t:document.title,h:((document.querySelector("#app h1")||document.querySelector("h1")||{}).textContent||"").trim(),off:!!document.getElementById("off56"),bar:!!document.getElementById("off56b"),mark:document.documentElement.hasAttribute("data-off56"),who:((document.querySelector(".who")||{}).textContent||"").trim(),wall:/Sign in or join free/.test(document.body.innerText)}));
 const flag=p=>p.evaluate(()=>caches.keys().then(ks=>Promise.all(ks.map(k=>caches.open(k).then(c=>c.match("/__s56")).then(x=>x?x.json():null)))).then(a=>a.find(Boolean)||null));

 // --- SW-118: warm signed-in load, then offline hard reloads
 {const ck=await login(L,"demo-homeowner@sawyer.test");ok(!!ck,"demo homeowner signs in (local test mode)");
  const st=stateOf(await req(L.port,"GET","/api/state",{Cookie:ck}));const inv=(st.bills||[]).find(b=>b.cuid===st.me&&b.type==="inv");ok(!!inv,"the homeowner has an invoice to open",J((st.bills||[]).length));
  const c=await ctxOf(390,ck,true);let p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));
  await p.goto(L.B+"/bills",{waitUntil:"networkidle"});await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload({waitUntil:"networkidle"});
  let f=null;for(let i=0;i<40&&!(f&&f.on);i++){await p.waitForTimeout(150);f=await flag(p)}
  ok(f&&f.on===1&&f.n==="Pat","the app tells the worker someone is signed in, first name only",J(f));
  ok(!(await look(p)).bar,"online, no offline bar");
  await c.setOffline(true);
  await p.reload({waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(600);let x=await look(p);
  ok(x.t==="You're offline · Sawyer"&&x.off&&x.h==="You're offline"&&!x.wall,"SW-118: offline reload of /bills shows the You're offline card, not the guest sign-in wall",J(x));
  ok(/Pat/.test(x.who)&&/Signed in/.test(x.who),"the offline card keeps the signed-in header (first name)",J(x.who));
  await p.screenshot({path:path.join(SH,"v56-offline-bills-390.png")});
  await p.goto(L.B+"/invoice/"+inv.id,{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(500);x=await look(p);
  ok(x.t==="You're offline · Sawyer"&&x.off&&!x.wall&&/Pat/.test(x.who),"SW-118: offline /invoice/<id> shows the You're offline card with the signed-in header",J(x));
  // a fresh tab opening / while offline is the same request as a hard reload of /
  await p.close();p=await c.newPage();p.on("pageerror",e=>errs.push(e.message));
  await p.goto(L.B+"/",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(1200);x=await look(p);x.url=p.url();
  ok(x.bar&&x.mark,"offline reload of / shows the cached home with a You're offline bar",J(x)+" cache: "+J(await p.evaluate(()=>caches.keys().then(ks=>Promise.all(ks.map(k=>caches.open(k).then(c=>c.keys()).then(rs=>k+": "+rs.map(r=>new URL(r.url).pathname).join(" "))))))));
  ok(/You're offline/.test(await p.evaluate(()=>document.getElementById("off56b").textContent)),"the bar says You're offline");
  await p.screenshot({path:path.join(SH,"v56-offline-home-390.png")});
  // back online: the marked shell reloads by itself and the bar goes away
  await c.setOffline(false);await p.waitForLoadState("load").catch(()=>{});await p.waitForTimeout(2000);x=await look(p);
  ok(!x.bar&&!x.mark,"back online, the home reloads without the bar",J(x));
  // offline card on /bills recovers by itself too
  await c.setOffline(true);await p.goto(L.B+"/bills",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(400);ok((await look(p)).off,"offline /bills card again");
  await c.setOffline(false);await p.waitForTimeout(2500);x=await look(p);ok(!x.off&&!x.wall&&/bills|invoice/i.test(x.t+" "+x.h),"back online, /bills reloads into the real page",J(x));
  // QA idea 1: in-app navigation while offline keeps drawing from memory, with a slim bar
  await p.goto(L.B+"/bills",{waitUntil:"networkidle"});await p.waitForTimeout(500);
  await c.setOffline(true);await p.evaluate(()=>go("dash"));await p.waitForTimeout(800);x=await look(p);
  ok(x.bar&&!x.wall&&!x.off,"in-app navigation while offline: the page draws from memory with the You're offline bar",J(x));
  await p.screenshot({path:path.join(SH,"v56-offline-nav-bar-390.png")});
  await c.setOffline(false);await p.waitForTimeout(600);x=await look(p);ok(!x.bar,"back online, the bar goes away without a reload",J(x));
  ok(errs.length===0,"no page errors in the offline checks",J(errs));
  // sign-out drops the worker's flag; an offline reload of /bills then is the honest signed-out wall
  await p.evaluate(()=>A.logout());await p.waitForTimeout(1500);f=await flag(p);ok(!f,"sign-out removes the worker's signed-in flag",J(f));
  await c.setOffline(true);await p.goto(L.B+"/bills",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(1500);x=await look(p);
  ok(x.wall&&!x.off,"after sign-out, offline /bills is the sign-in card (nobody is signed in)",J(x));
  await c.close()}

 // --- signed out offline /dash keeps the v52 sign-in title, now with the bar
 {const c=await ctxOf(390,null,true);const p=await c.newPage();await p.goto(L.B+"/",{waitUntil:"networkidle"});await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload({waitUntil:"networkidle"});await p.waitForTimeout(500);
  await c.setOffline(true);await p.goto(L.B+"/dash",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(1500);const x=await look(p);
  ok(x.t==="Sign in or join free · Sawyer"&&x.bar,"signed out, offline /dash is the sign-in card with the offline bar",J(x));await c.close()}

 // --- QA idea 2/3: home photo alts and placeholders
 {
  const c=await ctxOf(390);const p=await c.newPage();await p.route(/\/img\/(pro-1|tr-panel|home-ext|tr-wire)/,rt=>setTimeout(()=>rt.continue().catch(()=>{}),4000));
  await p.goto(L.B+"/",{waitUntil:"domcontentloaded"});await p.waitForSelector("#homeProof img");
  await p.evaluate(()=>document.getElementById("homeProof").scrollIntoView());await p.waitForTimeout(400);
  const im=await p.evaluate(()=>[...document.querySelectorAll("#homeProof img, .t5home-img img")].map(e=>({alt:e.alt,st:e.getAttribute("style")||"",h:Math.round(e.getBoundingClientRect().height),bg:getComputedStyle(e).backgroundImage.slice(0,30),done:e.complete&&e.naturalWidth>0})));
  ok(im.length===4&&im.every(o=>o.alt.length>=12),"the 'What it looks like when it works' photos (and the travel photo) have descriptive alt text",J(im.map(o=>o.alt)));
  ok(im.every(o=>/^background:linear-gradient\(#[0-9a-f]{6},#[0-9a-f]{6}\)$/.test(o.st)),"each photo carries its own two-color placeholder",J(im.map(o=>o.st)));
  ok(im.length===4&&im.every(o=>o.h>=150&&/gradient/.test(o.bg)&&o.alt),"phone: before the photos arrive, each tile keeps its space and shows its color placeholder",J(im));
  await p.screenshot({path:path.join(SH,"v56-home-placeholders-390.png")});await c.close()}

 // --- QA idea 4: "Dates not set" on the PM board
 {const su=await req(L.port,"POST","/api/signup",JH,J({kind:"pm",password:"v56-correct-horse",data:{name:"Nora Pike",email:"v56pm-"+run+"@example.com",zip:"78704",biz:"Pike Build "+run,phone:"5125550143"}}));const pm=sigCk(su);
  let r=await act(pm,"postProject",[{title:"Flexible patio "+run,type:"custom",zip:"78704",start:"Flexible",end:"",when:"Flexible",roles:[{trade:"Siding & Exterior",need:1}]}]);ok(r.json&&r.json.res&&r.json.res.id,"a PM posts a project with flexible dates",J(r.json&&r.json.res));
  const d0=new Date(Date.now()+20*864e5).toISOString().slice(0,10),d1=new Date(Date.now()+50*864e5).toISOString().slice(0,10);
  r=await act(pm,"postProject",[{title:"Dated garage "+run,type:"custom",zip:"78704",start:d0,end:d1,roles:[{trade:"Siding & Exterior",need:1}]}]);ok(r.json&&r.json.res&&r.json.res.id,"and one with real dates",J(r.json&&r.json.res));
  for(const w of [390,1440]){const c=await ctxOf(w,pm);const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));await p.goto(L.B+"/board",{waitUntil:"networkidle"});await p.waitForTimeout(1200);
   const o=await p.evaluate(()=>[...document.querySelectorAll(".b12-proj")].map(e=>({t:(e.querySelector(".b12-pt b")||{}).textContent,nd:!!e.querySelector(".b12-nd"),flex:e.classList.contains("b12-flex"),txt:(e.querySelector(".b12-nd")||{}).textContent||""})));
   const fx=o.find(x=>/Flexible patio/.test(x.t)),dt=o.find(x=>/Dated garage/.test(x.t));
   ok(fx&&fx.nd&&fx.flex&&/Dates not set/.test(fx.txt)&&dt&&!dt.nd&&!dt.flex&&errs.length===0,w+" /board: the flexible project shows 'Dates not set' with faded bars; the dated one doesn't",J(o)+J(errs));
   if(w===390)await p.screenshot({path:path.join(SH,"v56-board-dates-not-set-390.png"),fullPage:false});await c.close()}}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v56-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
