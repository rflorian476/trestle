// v55 end-to-end. Self-contained. Covers health 2.38.0-sawyer / SW cache sawyer-v55 (or later); /contact moves focus to the
// error (#cfErr, autofocus, aria-invalid on the field) after a 400 and to the thanks box after a send; phones get 44 px small
// buttons and tabs (coarse pointers only, desktop unchanged); offline pages the app can't draw say "You're offline" with a public
// title (the /i/ link says "Invoice link"); the PM Office kicker says free; My home shows an unknown ZIP once.
// Usage: node test/v55-e2e.js [shots dir]
// Usage: node test/v54-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v55-"));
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
 const L=await startApp();SERVERS.push(L);
 const H={Accept:"text/html"};
 const post=(S,p,body,extra)=>req(S.port,"POST",p,Object.assign({},FH,{Origin:S.B},extra||{}),body);
 const login=async(S,email,pw)=>sigCk(await req(S.port,"POST","/api/login",JH,J({email,password:pw||"sawyer-demo-2026"})));

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(3[8-9]|[4-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.38.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(5[5-9]|[6-9]\d)"/.test(sw.body),"service worker cache is sawyer-v55 or later")}

 // --- /contact errors: focus target and field marking (server HTML)
 {let r=await post(L,"/contact",form({topic:"",email:"",msg:""}));
  ok(r.status===400&&/<p class="err" role="alert" id="cfErr" tabindex="-1" autofocus>/.test(r.body),"a 400 puts autofocus and tabindex=-1 on #cfErr",r.body.slice(0,200));
  ok(/<select id="cf-topic" name="topic" aria-invalid="true" aria-describedby="cfErr"/.test(r.body)&&!/id="cf-email"[^>]*aria-invalid/.test(r.body),"no topic: only the topic select is aria-invalid and points at the error");
  r=await post(L,"/contact",form({topic:"bug",email:"nope",msg:"this is long enough"}));
  ok(r.status===400&&/<input id="cf-email" name="email" aria-invalid="true" aria-describedby="cfErr"/.test(r.body)&&!/<select id="cf-topic"[^>]*aria-invalid/.test(r.body),"bad email: the email field is aria-invalid");
  r=await post(L,"/contact",form({topic:"bug",email:"v55-"+run+"@example.com",msg:"short"}));
  ok(r.status===400&&/<textarea id="cf-msg" name="msg" aria-invalid="true" aria-describedby="cfErr"/.test(r.body),"short message: the message box is aria-invalid");
  r=await req(L.port,"GET","/contact",H);ok(r.status===200&&!/id="cfErr"/.test(r.body)&&!/aria-invalid/.test(r.body)&&!/autofocus/.test(r.body),"a fresh /contact has no error, no aria-invalid and no autofocus")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,ck,sw)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:sw?"allow":"block"});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:L.B}])}return c};

 // --- /contact in a browser: focus lands on the error, then on the thanks box
 {const c=await ctxOf(390);const p=await c.newPage();await p.goto(L.B+"/contact",{waitUntil:"load"});
  await p.click("#cfSend");await p.waitForLoadState("load");await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.activeElement&&document.activeElement.id)==="cfErr","after an empty send, focus is on the error message");
  await p.selectOption("#cf-topic","bug");await p.fill("#cf-email","v55b-"+run+"@example.com");await p.fill("#cf-msg","The v55 check says hello from a test.");
  await Promise.all([p.waitForURL(u=>/sent=/.test(u)||/#sent/.test(u),{timeout:10000}).catch(()=>{}),p.click("#cfSend")]);await p.waitForLoadState("load");await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.activeElement&&document.activeElement.id)==="sent","after a good send, focus is on the thanks box",await p.evaluate(()=>document.activeElement&&document.activeElement.outerHTML.slice(0,80)));
  await c.close()}

 // --- touch targets: 44 px small buttons and inbox tabs on phones, unchanged on desktop
 {const ck=await login(L,"demo-pro@sawyer.test");
  const c=await ctxOf(390,ck);const p=await c.newPage();await p.goto(L.B+"/dash",{waitUntil:"networkidle"});await p.waitForTimeout(500);
  const hs=await p.evaluate(()=>[...document.querySelectorAll("#app .btn.sm")].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().height)));
  ok(hs.length>0&&Math.min(...hs)>=44,"phone /dash: every small button is at least 44 px tall",J(hs));
  await p.goto(L.B+"/inbox",{waitUntil:"networkidle"});await p.waitForTimeout(500);
  const th=await p.evaluate(()=>[...document.querySelectorAll(".n11-tab,.n11-un")].map(e=>Math.round(e.getBoundingClientRect().height)));
  ok(th.length>0&&Math.min(...th)>=44,"phone /inbox: filter tabs are at least 44 px tall",J(th));
  const fl=await p.evaluate(()=>[...document.querySelectorAll(".footin a")].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().height)));
  ok(fl.length>0&&Math.min(...fl)>=44,"SW-116: phone footer links are at least 44 px tall",J(fl.slice(0,5)));
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"phone /inbox still fits the width");
  await c.close();
  const d=await ctxOf(1440,ck);const q=await d.newPage();await q.goto(L.B+"/dash",{waitUntil:"networkidle"});await q.waitForTimeout(500);
  const dh=await q.evaluate(()=>[...document.querySelectorAll("#app .btn.sm")].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().height)));
  ok(dh.length>0&&dh.filter(h=>h<44).length>dh.length/2&&Math.min(...dh)<44,"desktop /dash: small buttons keep their compact size",J(dh));await d.close()}

 // --- SW-117: hero search fields show a focus ring
 {const c=await ctxOf(1440);const p=await c.newPage();await p.goto(L.B+"/",{waitUntil:"networkidle"});await p.focus("#hq");await p.keyboard.press("Shift+Tab");await p.keyboard.press("Tab");
  const o=await p.evaluate(()=>{const e=document.activeElement,s=getComputedStyle(e);return e.id+" | "+s.boxShadow});ok(/^hq \| (rgb|color)/.test(o)&&!/none/.test(o),"SW-117: the hero search field shows the app's focus ring",o);await c.close()}

 // --- PM Office kicker and My home's ZIP
 {const pm=await login(L,"demo-pm@sawyer.test");let r=await req(L.port,"GET","/office",Object.assign({Cookie:pm},H));
  const c=await ctxOf(1440,pm);const p=await c.newPage();await p.goto(L.B+"/office",{waitUntil:"networkidle"});await p.waitForTimeout(400);
  const k=await p.evaluate(()=>(document.querySelector(".o7-hd .eyebrow")||{}).textContent||"");ok(/free for project managers/i.test(k)&&!/\$20/.test(k),"a PM's Office says it's free for project managers",k);await c.close();
  const pr=await login(L,"demo-pro@sawyer.test");const c2=await ctxOf(1440,pr);const p2=await c2.newPage();await p2.goto(L.B+"/office",{waitUntil:"networkidle"});await p2.waitForTimeout(400);
  const k2=await p2.evaluate(()=>(document.querySelector(".o7-hd .eyebrow")||{}).textContent||"");ok(/included in your \$20\/mo/i.test(k2),"a pro's Office still says included in your $20/mo",k2);await c2.close();
  const su=await req(L.port,"POST","/api/signup",JH,J({kind:"customer",password:"v55-correct-horse",data:{name:"Jamie Cole",email:"v55h-"+run+"@example.com",zip:"49660"}}));const hc=sigCk(su);
  const c3=await ctxOf(390,hc);const p3=await c3.newPage();await p3.goto(L.B+"/myhome",{waitUntil:"networkidle"});await p3.waitForTimeout(400);
  const t=await p3.evaluate(()=>document.querySelector("#v37home").innerText);ok(su.status===200&&!/49660 49660/.test(t)&&/49660/.test(t),"My home shows an unknown ZIP once, not twice",t.slice(0,120));await c3.close()}

 // --- SW-112: a project with flexible (unparsable) dates doesn't break the PM board; SW-114: a 1-character job title is refused
 {const act=(ck,name,args)=>req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));
  const su=await req(L.port,"POST","/api/signup",JH,J({kind:"pm",password:"v55-correct-horse",data:{name:"Eden Cole",email:"v55pm-"+run+"@example.com",zip:"78704",biz:"Cole Build "+run,phone:"5125550142"}}));const pm=sigCk(su);
  let r=await act(pm,"postProject",[{title:"Flexible porch "+run,type:"custom",zip:"78704",start:"Flexible",end:"",when:"Flexible",roles:[{trade:"Siding & Exterior",need:1}]}]);
  const pid=r.json&&r.json.res&&r.json.res.id;ok(su.status===200&&!!pid,"a new PM posts a project with start: Flexible",J(r.json&&r.json.res));
  const P=(stateOf(r).projects||[]).find(x=>x.id===pid)||{};ok(P.start===""&&P.end==="","a non-date start/end is stored empty, not as \"Flexible\"",J([P.start,P.end]));
  for(const w of [1440,390]){const c=await ctxOf(w,pm);const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));
   await p.goto(L.B+"/board",{waitUntil:"networkidle"});await p.waitForTimeout(1200);
   const t=await p.evaluate(()=>document.querySelector("#app").innerText);ok(errs.length===0&&t.includes("Flexible porch")&&!/Loading/.test(t),w+" /board renders the flexible-date project with no page error",J(errs)+" "+t.slice(0,120));await c.close()}
  const ho=sigCk(await req(L.port,"POST","/api/signup",JH,J({kind:"customer",password:"v55-correct-horse",data:{name:"Maya Trent",email:"v55ho-"+run+"@example.com",zip:"78704"}})));
  r=await act(ho,"postJob",[{title:"x",cat:"Plumbing",sub:"Drain cleaning",desc:"x",zip:"78704"}]);ok(r.json&&r.json.res&&r.json.res.ok===false&&/at least 4 characters/.test(r.json.res.msg),"a 1-character job title is refused",J(r.json&&r.json.res));
  r=await act(ho,"postJob",[{title:"Leak",cat:"Plumbing",sub:"Drain cleaning",desc:"Under the sink.",zip:"78704"}]);ok(r.json&&r.json.res&&r.json.res.ok===true,"a 4-character title still posts",J(r.json&&r.json.res))}

 // --- offline: public titles and an honest card instead of "Page not found"
 {const c=await ctxOf(390,null,true);const p=await c.newPage();await p.goto(L.B+"/",{waitUntil:"networkidle"});await p.evaluate(()=>navigator.serviceWorker.ready);await p.reload({waitUntil:"networkidle"});await p.waitForTimeout(800);
  await p.goto(L.B+"/project/nope55",{waitUntil:"networkidle"});await p.waitForTimeout(500);{const tt=await p.title();ok(/Page not found/.test(tt)||/Page not found/.test(await p.evaluate(()=>document.body.innerText)),"online, an unknown project is still Page not found",tt)}
  await c.setOffline(true);
  const look=async u=>{await p.goto(L.B+u,{waitUntil:"load"});await p.waitForTimeout(1200);return p.evaluate(()=>({t:document.title,h:((document.querySelector("#app h1")||{}).textContent||"").trim(),off:!!document.getElementById("off55"),i52:!!document.getElementById("i52"),nf:/Page not found/.test(document.body.innerText)}))};
  let x=await look("/contact");ok(x.t==="You're offline · Sawyer"&&x.h==="You're offline"&&x.off&&!x.nf,"offline /contact: You're offline card and title, not Page not found",J(x));
  x=await look("/project/p3");ok(x.t==="You're offline · Sawyer"&&x.off&&!x.nf,"offline /project/<id>: You're offline, not Page not found",J(x));
  x=await look("/dash");ok((x.t==="Sign in or join free · Sawyer"&&!x.off)||(x.t==="You're offline · Sawyer"&&x.off),"offline signed-out /dash shows the sign-in card or the offline card, each with its own title",J(x));
  x=await look("/i/v55tok"+run);ok(((x.t==="Invoice link · Sawyer"&&x.i52)||(x.t==="You're offline · Sawyer"&&x.off))&&!/Hire pros/.test(x.t),"offline /i/<token>: an offline card titled Invoice link (or You're offline when the view code isn't cached), never the home title",J(x));
  await p.close();await c.setOffline(false);const p2=await c.newPage();await p2.goto(L.B+"/contact",{waitUntil:"load"});ok(/Contact Sawyer/.test(await p2.title()),"back online, /contact is the real form");
  await c.close()}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v55-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
