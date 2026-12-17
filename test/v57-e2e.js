// v57 end-to-end. Self-contained. Covers health 2.40.0-sawyer / SW cache sawyer-v57 (or later) and the v57 round:
// QA v56 ideas (no old offline toast next to the navy bar; an offline reload of / while signed in keeps signed-in chrome; a light
// shimmer on the home photo placeholders, off with reduced motion); QA deep batch 2 (tighter photo-to-quote ranges, /estimate
// prerendered signed out and signed in, traveler profile states/availability marked required and flagged together); QA deep
// batch 1 quick fixes (one house linen #F7F6F3, /login and /signin -> /signup, /jobs/new -> /post).
// Usage: node test/v57-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v57-"));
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
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v57-shots-"));fs.mkdirSync(SH,{recursive:true});
 const L=await startApp();SERVERS.push(L);
 const H={Accept:"text/html"};
 const login=async(S,email,pw)=>sigCk(await req(S.port,"POST","/api/login",JH,J({email,password:pw||"sawyer-demo-2026"})));
 const act=(ck,name,args)=>req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));

 // --- version / SW cache / SW logic
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.([4-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.40.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(5[7-9]|[6-9]\d)"/.test(sw.body),"service worker cache is sawyer-v57 or later");
  ok(/data-s57/.test(sw.body)&&/mark56\(x,s\)/.test(sw.body),"the worker marks the offline public shell with the signed-in first name");
  ok(/sawyer-session/.test(sw.body)&&/offNav56/.test(sw.body)&&!/\.catch\(\(\)=>caches\.match\("\/"\)\)\);return\}/.test(sw.body),"SW-118: a failed navigation goes through offNav56 (no bare fallback to the public shell)");
  ok(/You're offline · Sawyer/.test(sw.body)&&/Content-Security-Policy/.test(sw.body),"the worker carries the themed offline page with its own CSP")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,ck,sw)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:sw?"allow":"block"});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:L.B}])}return c};

 const look=p=>p.evaluate(()=>({t:document.title,off:!!document.getElementById("off56"),bar:!!document.getElementById("off56b"),mark:document.documentElement.hasAttribute("data-off56"),s57:document.documentElement.getAttribute("data-s57"),chip:((document.querySelector("#top .s57who")||{}).textContent||"").trim(),signin:[...document.querySelectorAll('#top a[href="/signup"], #mtabs a[href="/signup"]')].map(a=>a.textContent.trim()),tabs:((document.getElementById("mtabs")||{}).innerText||"").replace(/\s+/g," ").trim(),toasts:((document.getElementById("toasts")||{}).innerText||"").trim()}));
 const flag=p=>p.evaluate(()=>caches.keys().then(ks=>Promise.all(ks.map(k=>caches.open(k).then(c=>c.match("/__s56")).then(x=>x?x.json():null)))).then(a=>a.find(Boolean)||null));

 // --- QA v56 ideas 1 and 2: no old offline toast; an offline reload of / while signed in keeps signed-in chrome
 {const ck=await login(L,"demo-homeowner@sawyer.test");ok(!!ck,"demo homeowner signs in (local test mode)");
  const c=await ctxOf(390,ck,true);let p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));
  await p.goto(L.B+"/bills",{waitUntil:"networkidle"});await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload({waitUntil:"networkidle"});
  let f=null;for(let i=0;i<40&&!(f&&f.on);i++){await p.waitForTimeout(150);f=await flag(p)}ok(f&&f.on===1&&f.n==="Pat","the worker knows Pat is signed in",J(f));
  // in-app navigation while offline: the bar, and no old toast next to it
  await c.setOffline(true);await p.evaluate(()=>go("dash"));await p.waitForTimeout(900);let x=await look(p);
  ok(x.bar&&!/Saved pages still open/.test(x.toasts),"QA v56 idea 1: offline in-app navigation shows only the navy bar, not the old toast",J(x));
  await p.screenshot({path:path.join(SH,"v57-offline-nav-390.png")});
  await c.setOffline(false);await p.waitForTimeout(700);x=await look(p);ok(!x.bar,"back online, the bar goes away",J(x));
  // a fresh tab opening / offline is the same request as a hard reload of /
  await c.setOffline(true);await p.close();p=await c.newPage();p.on("pageerror",e=>errs.push(e.message));
  await p.goto(L.B+"/",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(1500);x=await look(p);
  ok(x.mark&&x.bar&&x.s57==="Pat","offline / is the cached home, marked with the signed-in first name",J(x));
  ok(/Pat/.test(x.chip)&&x.signin.length===0,"QA v56 idea 2: the header shows Pat's signed-in chip, no Sign in / Join links",J(x));
  ok(/You/.test(x.tabs)&&!/Sign in/.test(x.tabs),"the phone tabs say You, not Sign in",J(x.tabs));
  await p.screenshot({path:path.join(SH,"v57-offline-home-signedin-390.png")});
  await c.setOffline(false);await p.waitForLoadState("load").catch(()=>{});await p.waitForTimeout(2500);x=await look(p);
  ok(!x.mark&&!x.bar&&!x.chip,"back online, / reloads into the real signed-in page",J(x));
  ok(errs.length===0,"no page errors in the offline checks",J(errs));
  // sign-out: an offline / is the guest home again
  await p.evaluate(()=>A.logout());await p.waitForTimeout(1500);await c.setOffline(true);await p.close();p=await c.newPage();
  await p.goto(L.B+"/",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(1500);x=await look(p);
  ok(x.mark&&x.s57===null&&!x.chip,"after sign-out, offline / is the plain guest home (no name)",J(x));
  await c.close()}

 // --- QA v56 idea 3: shimmer on the photo placeholders while loading, none with reduced motion, none once loaded
 for(const rm of ["no-preference","reduce"]){
  const c=await ctxOf(390);const p=await c.newPage();await p.emulateMedia({reducedMotion:rm});
  let release;const gate=new Promise(r=>release=r);await p.route(/\/img\/(pro-1|tr-panel|home-ext|tr-wire)/,rt=>gate.then(()=>rt.continue().catch(()=>{})));
  await p.goto(L.B+"/",{waitUntil:"domcontentloaded"});await p.waitForSelector("#homeProof img");await p.waitForFunction(()=>typeof window.__ph57==="function");
  await p.evaluate(()=>document.getElementById("homeProof").scrollIntoView());await p.waitForTimeout(500);
  const im=()=>p.evaluate(()=>[...document.querySelectorAll("#homeProof img")].map(e=>({c:e.className,an:getComputedStyle(e).animationName,st:e.getAttribute("style")||""})));
  let a=await im();
  if(rm==="no-preference"){ok(a.length===3&&a.every(o=>/ph57/.test(o.c)&&o.an==="ph57"&&/^background:linear-gradient/.test(o.st)),"loading photos shimmer over their own color placeholder",J(a));await p.screenshot({path:path.join(SH,"v57-shimmer-390.png")})}
  else ok(a.length===3&&a.every(o=>o.an==="none"),"prefers-reduced-motion: no shimmer",J(a));
  release();await p.waitForFunction(()=>[...document.querySelectorAll("#homeProof img")].every(i=>i.complete&&i.naturalWidth>0),null,{timeout:15000});await p.waitForTimeout(300);a=await im();
  ok(a.every(o=>!/ph57/.test(o.c)&&o.an==="none"),rm+": once the photos arrive, no shimmer",J(a));await c.close()}


 // --- QA deep batch 2 idea 2: tighter photo-to-quote ranges
 {const ck=await login(L,"demo-homeowner@sawyer.test");
  const r=await act(ck,"saveEstimate",[{cat:"Siding & Exterior",size:"medium",urg:"soon",zip:"78704",desc:"Fascia board pulling away from the roof edge over the garage"}]);const id=r.json&&r.json.res&&r.json.res.id;
  const e=(stateOf(await req(L.port,"GET","/api/state",{Cookie:ck})).estimates||[]).find(x=>x.id===id);
  ok(e&&e.low>=500&&e.high<=2500&&e.high/e.low<=2.6,"a medium fascia job gets a fascia-sized range, at most 2.6x wide (was $1,450–$8,650)",J(e&&{low:e.low,high:e.high}));
  const c=await ctxOf(390,ck);const p=await c.newPage();await p.goto(L.B+"/estimate/"+id,{waitUntil:"networkidle"});await p.waitForTimeout(600);
  const tx=await p.evaluate(()=>(document.getElementById("estOut")||document.body).innerText);
  ok(/fascia and soffit repair/i.test(tx)&&/Usual spread for a medium job/.test(tx),"the breakdown names the matched job and the size spread",tx.slice(0,300));
  await p.screenshot({path:path.join(SH,"v57-estimate-fascia-390.png")});
  const g=await p.evaluate(()=>{const o=[];for(const cat of Object.keys(EST_BASE))for(const size of ["small","medium","large","major"]){const r=estimateRange({cat,size,urg:"soon",zip:"78704"});o.push([cat,size,r.low,r.high])}return o});
  ok(g.every(([,,l,h])=>l>0&&h>=l&&h/l<=2.7),"every trade and size gives a range about 2.6x wide at most (rounding)",J(g.filter(([,,l,h])=>!(l>0&&h/l<=2.7)).slice(0,5)));
  await c.close()}

 // --- QA deep batch 2 idea 1: /estimate paints from the first HTML (signed out and signed in), and the form still works
 {let r=await req(L.port,"GET","/estimate",H);ok(r.status===200&&/<div id="pre11"><section class="v2page">/.test(r.body)&&/Snap it\. Describe it\. Get a ballpark\./.test(r.body)&&/id="estf"/.test(r.body),"signed-out /estimate arrives prerendered (heading and form in the first HTML)");
  const ck=await login(L,"demo-homeowner@sawyer.test");const st=stateOf(await req(L.port,"GET","/api/state",{Cookie:ck}));const e=(st.estimates||[]).find(x=>x.uid===st.me);
  r=await req(L.port,"GET","/estimate/"+e.id,Object.assign({Cookie:ck},H));ok(r.status===200&&/<div id="pre11">/.test(r.body)&&/Your ballpark estimate/.test(r.body)&&/id="estOut"/.test(r.body)&&/no-store/.test(r.headers["cache-control"]||""),"signed-in /estimate/<id> arrives prerendered from that person's data, no-store",r.headers["cache-control"]);
  // the form's default ZIP is each person's own (the server's form state is reset per page)
  const su=await req(L.port,"POST","/api/signup",JH,J({kind:"customer",password:"v57-correct-horse",data:{name:"Sea Tull",email:"v57ho-"+run+"@example.com",zip:"98101"}}));const ck2=sigCk(su);
  const sel=b=>(/<select id="es-zip"[\s\S]*?<\/select>/.exec(b)||[""])[0].match(/<option[^>]*selected[^>]*value="(\d+)"|<option[^>]*value="(\d+)"[^>]*selected/)||[];
  const z2=sel((await req(L.port,"GET","/estimate",Object.assign({Cookie:ck2},H))).body),z1=sel((await req(L.port,"GET","/estimate",Object.assign({Cookie:ck},H))).body);
  ok(ck2&&(z2[1]||z2[2])==="98101"&&(z1[1]||z1[2])==="78704","each signed-in prerender picks that person's own ZIP",J([z2,z1]));
  const c=await ctxOf(390,ck);const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));await p.goto(L.B+"/estimate",{waitUntil:"networkidle"});await p.waitForTimeout(800);
  await p.selectOption("#es-cat","Siding & Exterior");await p.fill("#es-desc","Fascia board pulling away over the garage");await p.waitForTimeout(900);
  const tx=await p.evaluate(()=>(document.getElementById("estOut")||{}).innerText||"");ok(/fascia and soffit repair/i.test(tx)&&!errs.length,"after the app takes over, the form updates the live estimate",tx.slice(0,200)+J(errs));
  await c.close()}

 // --- QA deep batch 2 idea 3: traveler profile states and availability are marked required and flagged together on submit
 {const su=await req(L.port,"POST","/api/signup",JH,J({kind:"customer",password:"v57-correct-horse",data:{name:"Tess Volt",email:"v57tr-"+run+"@example.com",zip:"78704"}}));const ck=sigCk(su);
  const c=await ctxOf(390,ck);const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));await p.goto(L.B+"/travme",{waitUntil:"networkidle"});await p.waitForTimeout(700);
  let o=await p.evaluate(()=>[...document.querySelectorAll("#tmf .req57")].map(e=>e.closest("fieldset").getAttribute("data-field")));
  ok(o.includes("states")&&o.includes("avail57"),"states and availability groups are labeled Required with a hint",J(o));
  await p.selectOption("#tm-ls0","TX").catch(()=>{});
  await p.click("#tmGo");await p.waitForTimeout(500);
  o=await p.evaluate(()=>({errs:[...document.querySelectorAll("#tmf .e57")].map(e=>e.textContent),inv:[...document.querySelectorAll('#tmf fieldset[aria-invalid="true"]')].map(e=>e.getAttribute("data-field")),focus:document.activeElement&&document.activeElement.name,listed:!!(typeof me==="function"&&me()&&me().trav)}));
  ok(o.errs.length===2&&o.inv.join()==="states,avail57"&&o.focus==="states"&&!o.listed,"a first submit flags both missing groups inline, focuses the states grid and sends nothing",J(o));
  await p.screenshot({path:path.join(SH,"v57-traveler-required-390.png")});
  await p.check('#tmf input[name="states"][value="TX"]',{force:true});await p.check('#tmf input[name="availNow"]',{force:true});await p.waitForTimeout(200);
  o=await p.evaluate(()=>document.querySelectorAll("#tmf .e57").length);ok(o===0,"picking a state and Available now clears both messages",o);
  await p.click("#tmGo");await p.waitForTimeout(1500);o=await p.evaluate(()=>({u:location.pathname,trav:!!(me()&&me().trav)}));
  ok(o.trav&&/\/traveler\//.test(o.u)&&!errs.length,"then the profile saves",J(o)+J(errs));await c.close()}

 // --- QA deep batch 1 ideas 5, 8, 9: one house linen; /login and /jobs/new go somewhere useful
 {for(const [u,to] of [["/login","/signup?mode=signin"],["/login?next=/bills","/signup?mode=signin&next=/bills"],["/signin","/signup?mode=signin"],["/jobs/new","/post"]]){const r=await req(L.port,"GET",u,H);ok(r.status===301&&r.headers.location===to,u+" -> 301 "+to,r.status+" "+r.headers.location)}
  ok((await req(L.port,"GET","/jobs",H)).status===200,"/jobs is still the job board");
  const html=(await req(L.port,"GET","/",H)).body;const cssf=(/\/css\/app\.[0-9a-f]{10}\.css/.exec(html)||[])[0];const css=(await req(L.port,"GET",cssf)).body;
  ok(/--bg:#F7F6F3/i.test(css)&&!/#F8F6F1/i.test(css),"the app CSS uses the one house linen #F7F6F3 (no #F8F6F1 left)");
  const c=await ctxOf(390);const p=await c.newPage();const bg=[];for(const u of ["/","/contact","/terms"]){await p.goto(L.B+u,{waitUntil:"domcontentloaded"});await p.waitForTimeout(300);bg.push(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor))}
  ok(bg.every(x=>x==="rgb(247, 246, 243)"),"home, contact and terms share the same linen background",J(bg));await c.close()}
 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v57-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
