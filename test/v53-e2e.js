// v53 end-to-end. Self-contained: starts its own Sawyer server (local test mode, no real email or SMS, payments in test
// mode). Covers health 2.36.0-sawyer / SW cache sawyer-v53 (or later); a bookmarked /project/<id> after its PM deleted
// their account is a friendly, noindex 410 "This project is closed" page (unstaffed projects that were deleted and staffed
// ones kept as a closed record), while crew and staff keep the project and unknown ids stay a plain not-found; signing out
// sends no authed request after it starts (no 401 in the console, waits for an in-flight /api/account); the Terms and
// Privacy pages, their footer and sign-up links; the JS budget and the browser-copy stubs.
// Usage: node test/v53-e2e.js [shots dir]
"use strict";
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v53-"));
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

const SERVERS=[];let br=null,PA_GONE=null;
(async()=>{try{
 const run=Math.random().toString(36).slice(2,8);
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v53-shots-"));fs.mkdirSync(SH,{recursive:true});
 const L=await startApp();SERVERS.push(L);
 const act=async(ck,name,args)=>{const r=await req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));return{status:r.status,res:r.json&&r.json.res,st:stateOf(r)}};
 const H={Accept:"text/html"};

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(3[6-9]|[4-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.36.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(5[3-9]|[6-9]\d)"/.test(sw.body),"service worker cache is sawyer-v53 or later")}

 // --- accounts
 const signup=async(tag,extra,kind)=>{const email="v53-"+tag+"-"+run+"@example.com";const data=Object.assign(kind==="customer"?{name:"Dana "+tag,email,zip:"78704"}:{name:"Avery Lang",email,zip:"78704",biz:"Alderbrook Mechanical "+tag+" "+run,trade:"Siding & Exterior",phone:"5125550199",plan:"founding"},extra||{});
  const r=await req(L.port,"POST","/api/signup",JH,J({kind:kind||"pro",password:"v53-correct-horse",data}));return{status:r.status,error:r.json&&r.json.error,ck:sigCk(r),id:stateOf(r).me,email,biz:data.biz,name:data.name}};
 const login=async email=>sigCk(await req(L.port,"POST","/api/login",JH,J({email,password:"v53-correct-horse"})));
 const del=async ck=>(await req(L.port,"POST","/api/account/delete",Object.assign({Cookie:ck},JH),J({confirm:"DELETE"}))).status;

 br=await chromium.launch();
 const page=async(w,ck,opt)=>{const c=await br.newContext(Object.assign({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:w<500?2:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"allow"},opt||{}));
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:L.B}])}
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("dialog",d=>d.accept().catch(()=>{}));return{c,p,errs}};
 const ready=async p=>{await p.waitForFunction(()=>typeof __PART!=="undefined"&&!__PART&&typeof render==="function",null,{timeout:30000,polling:100}).catch(()=>{});await p.waitForTimeout(500)};
 const txt=p=>p.evaluate(()=>(document.getElementById("app")||document.body).innerText.replace(/\s+/g," "));


 // --- bundle: JS budget, browser-copy stubs for the server-only constants, the sign-out guard is in the build
 {const files=fs.readdirSync(path.join(ROOT,"public/js"));const js=files.filter(f=>/^a\d+\./.test(f)).map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");
  const all=js+"\n"+files.filter(f=>/^lz/.test(f)).map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");
  const tot=files.filter(f=>/^a\d+\./.test(f)).reduce((n,f)=>n+fs.statSync(path.join(ROOT,"public/js",f)).size,0);ok(tot<1120000,"app JS stays under the 1.12 MB budget",tot);
  for(const n of ["LOGO","badgeChips","respLine","v7Lines","v37Who","v19St","v8T","tStr","c11Hrs","T_STAGES","mineJob","V10SIGPATH","v11Esc","v12E"]){const c=(all.match(new RegExp("(?<![\\w$])"+n+"(?![\\w$])","g"))||[]).length;ok(c===1&&new RegExp("(?<![\\w$])"+n+"=null[,;]").test(all),"server-only constant "+n+" is null in the browser copy and nothing there uses it",c)}
  const lg=fs.readFileSync(path.join(ROOT,"app-logic.js"),"utf8");ok(/LOGO=`<svg/.test(lg)&&/T_STAGES=\["pending"/.test(lg),"app-logic.js (the server copy) keeps the real values");
  ok(/__out53/.test(js)&&/__FL53/.test(js)&&/V53T/.test(js),"the built app has the sign-out guard and the consent line")}

 // --- QA v52 idea 1: a bookmarked project whose PM deleted their account is a friendly closed page, not a generic 404
 {const PM=await signup("pm");const PM2=await signup("pm2");const CREW=await signup("crew",{trade:"Siding & Exterior"});const CU=await signup("cu",null,"customer");
  ok(PM.ck&&PM2.ck&&CREW.ck&&CU.ck,"a PM, a second PM, a crew pro and a customer sign up",J([PM.error,PM2.error,CREW.error,CU.error]));
  const a=await act(PM.ck,"postProject",[{title:"Cedar siding "+run,type:"custom",zip:"78704",roles:[{trade:"Siding & Exterior",need:2}]}]);const PA=a.res&&a.res.id;
  const b=await act(PM2.ck,"postProject",[{title:"Bayview porch "+run,type:"custom",zip:"78704",roles:[{trade:"Siding & Exterior",need:1}]}]);const PB=b.res&&b.res.id;
  ok(PA&&PB,"each PM posts a project",J([a.res,b.res]));
  // project B gets a hired crew member, so it stays as a closed record for that crew after its PM leaves
  const rid=((b.st.projects||[]).find(x=>x.id===PB)||{roles:[{}]}).roles[0].id;
  const ap=await act(CREW.ck,"applyRole",[PB,rid,"I can start Monday"]);const acc=await act(PM2.ck,"acceptApp",[PB,rid,CREW.id]);
  const hired=(((acc.st.projects||[]).find(x=>x.id===PB)||{}).roles||[]).some(r=>(r.filled||[]).includes(CREW.id));
  ok(ap.res&&ap.res.ok!==false&&hired,"the crew pro applies to project B and is hired",J([ap.res,acc.res]));
  // before deletion: an open project page (200, the app), not the closed page
  {const r=await req(L.port,"GET","/project/"+PA,H);ok(r.status===200&&!/This project is closed/.test(r.body),"while the PM exists, /project/<id> is the normal page (200)",r.status)}
  ok((await del(await login(PM.email)))===200&&(await del(await login(PM2.email)))===200,"both PMs delete their accounts");
  const g=stateOf(await req(L.port,"GET","/api/state"));ok(!(g.projects||[]).some(x=>x.id===PA||x.id===PB),"neither project is in the public listing");
  for(const [nm,id,ck] of [["deleted (unstaffed) project, guest",PA,null],["closed (staffed) project, guest",PB,null],["deleted project, signed-in customer",PA,CU.ck],["closed project, signed-in customer",PB,CU.ck]]){
   const r=await req(L.port,"GET","/project/"+id,Object.assign({},H,ck?{Cookie:ck}:{}));
   ok(r.status===410&&/<h1>This project is closed<\/h1>/.test(r.body)&&/project manager deleted their Sawyer account/.test(r.body)&&/<meta name="robots" content="noindex, nofollow">/.test(r.body)&&/noindex/.test(r.headers["x-robots-tag"]||"")&&/no-store/.test(r.headers["cache-control"]||"")&&/href="\/projects"/.test(r.body)&&!r.body.includes(run),nm+": 410 'This project is closed', noindex, no-store, a link to other projects, no project title or owner",J({s:r.status,x:r.headers["x-robots-tag"]}))}
  {const r=await req(L.port,"GET","/project/"+PA+"/",H);ok(r.status===410,"a trailing slash gets the same page",r.status)}
  {const r=await req(L.port,"GET","/project/pzz"+run,H);ok(r.status!==410&&!/This project is closed/.test(r.body),"an id that never existed is not called closed",r.status)}
  {const r=await req(L.port,"GET","/project/p3",H);ok(r.status===200&&!/This project is closed/.test(r.body),"a demo project is unaffected",r.status)}
  // the crew member still opens project B (their record), and the app says it's closed
  {const r=await req(L.port,"GET","/project/"+PB,Object.assign({Cookie:CREW.ck},H));ok(r.status===200&&!/<h1>This project is closed<\/h1>/.test(r.body),"the hired crew pro still gets project B's page (200)",r.status);
   const {c,p}=await page(390,CREW.ck);await p.goto(L.B+"/project/"+PB,{waitUntil:"networkidle"});await ready(p);const t=await txt(p);
   ok(/Bayview porch/.test(t)&&/no longer takes applications/.test(t),"in the app the crew sees the project with the 'deleted their account' note",t.slice(0,200));await c.close()}
  {const r=await req(L.port,"GET","/sitemap.xml");ok(!r.body.includes(PA)&&!r.body.includes(PB),"neither id is in the sitemap")}
  // the page at phone and desktop width
  for(const w of [390,1300]){const {c,p}=await page(w,null);const resp=await p.goto(L.B+"/project/"+PA,{waitUntil:"load"});
   const d=await p.evaluate(()=>({h:(document.querySelector("h1")||{}).textContent,t:document.title,sw:document.documentElement.scrollWidth,iw:innerWidth,font:getComputedStyle(document.body).fontFamily,bg:getComputedStyle(document.body).backgroundColor,logo:!!document.querySelector("a.brand svg")}));
   ok(resp.status()===410&&d.h==="This project is closed"&&d.t==="This project is closed · Sawyer"&&d.sw<=d.iw&&/Plus Jakarta Sans/.test(d.font)&&d.bg==="rgb(247, 246, 243)"&&d.logo,w+": the closed page fits, uses the Sawyer look (house logo, linen background, Plus Jakarta Sans) and its title says closed",J(d));
   await p.screenshot({path:path.join(SH,"v53-project-closed-"+w+".png")});await c.close()}
  PA_GONE=PA}


 // --- QA v52 idea 2: once sign-out starts, no authed request goes out after the session ends (no 401 in the console)
 {const PRO=await signup("out");ok(PRO.ck,"a pro signs up for the sign-out checks",PRO.error);
  const watch=p=>{const ev=[];p.on("request",q=>{const u=new URL(q.url());if(u.pathname.startsWith("/api/"))ev.push(["req",q.method(),u.pathname,Date.now()])});
   p.on("response",r=>{const u=new URL(r.url());if(u.pathname.startsWith("/api/"))ev.push(["res",r.status(),u.pathname,Date.now()])});
   p.on("console",m=>{if(m.type()==="error")ev.push(["console",m.text()])});return ev};
  for(const [w,path_] of [[1300,"/office/reports"],[1300,"/dash"],[390,"/office"]]){
   const ck=await login(PRO.email);const {c,p,errs}=await page(w,ck);const ev=watch(p);
   // the account button warms GET /api/account; hold it 0.6 s on the way (Playwright sends it on, with the page's cookie, the
   // way a slow network would) so it reaches the server after a quick Sign out ended the session unless sign-out waits for it
   const acc=[];await p.route("**/api/account",async r=>{await new Promise(z=>setTimeout(z,600));try{const resp=await r.fetch();acc.push([resp.status(),Date.now()]);await r.fulfill({response:resp}).catch(()=>{})}catch(e){acc.push(["err",String(e).slice(0,80),0])}});
   await p.goto(L.B+path_,{waitUntil:"load"});await p.waitForTimeout(300);
   if(w>=1000){await p.click("#acctBtn");await p.click("#logoutBtn")}else{await p.evaluate(()=>{__xhr("GET","/api/account");A.logout()})}
   await p.waitForURL(u=>new URL(u).pathname==="/",{timeout:10000}).catch(()=>{});await p.waitForTimeout(2500);
   const bad=acc.filter(e=>e[0]!==200).concat(ev.filter(e=>(e[0]==="res"&&e[1]>=400)||(e[0]==="console"&&/401|Failed to load/.test(e[1]))));
   const lo=ev.find(e=>e[0]==="req"&&e[2]==="/api/logout"),loRes=ev.find(e=>e[0]==="res"&&e[2]==="/api/logout");
   const accRes=acc;
   const after=lo?ev.slice(ev.indexOf(lo)+1).filter(e=>e[0]==="req"&&e[2]!=="/api/logout"&&ev.indexOf(e)<ev.indexOf(loRes)):[];
   ok(lo&&loRes&&loRes[1]===200&&!bad.length,w+" "+path_+": signing out shows no 401 (or other failed API call) in the console",J(bad));
   ok(accRes.length>=1&&accRes.every(e=>e[0]===200&&e[1]<=lo[3]),w+" "+path_+": the /api/account call already on the way finished (200) before the session ended",J(accRes.map(e=>[e[0],e[1]-(lo||[0,0,0,0])[3]])));
   ok(!after.length,w+" "+path_+": no other API request goes out while sign-out is running",J(after));
   const a=await p.evaluate(biz=>({path:location.pathname,me:typeof me==="function"?me():"?",has:document.body.innerText.includes(biz)}),PRO.biz);
   ok(a.path==="/"&&a.me===null&&!a.has&&!errs.length,w+" "+path_+": it still ends on the public / with nothing from the account (v52)",J([a,errs]));
   await c.close()}
  // sign-out that fails (no connection) leaves the page working: the flag is cleared and API calls go out again
  {const ck=await login(PRO.email);const {c,p}=await page(390,ck);await p.goto(L.B+"/dash",{waitUntil:"networkidle"});await ready(p);
   await p.route("**/api/logout",r=>r.abort());const r=await p.evaluate(async()=>{await A.logout();const s=await __xhr("GET","/api/state");return{flag:!!window.__out53,me:!!(s&&s.state&&s.state.me)}});
   ok(!r.flag&&r.me,"when the sign-out request fails, API calls work again and the session is still there",J(r));await c.close()}
  // the poller and alerts calls respect the flag (source)
  {const post=fs.readFileSync(path.join(ROOT,"client-post.js"),"utf8"),pre=fs.readFileSync(path.join(ROOT,"client-pre.js"),"utf8"),v32=fs.readFileSync(path.join(ROOT,"src/v32.js"),"utf8");
   ok(/setInterval\(\(\)=>\{if\(busy\|\|document\.hidden\|\|window\.__out53\)return/.test(post)&&/A\.logout=\(\)=>\{window\.__out53=1/.test(post)&&/if\(window\.__out53&&url!=="\/api\/logout"\)/.test(pre)&&/v32Post\(p,o\)\{if\(window\.__out53\)/.test(v32),"the 4-second state poll, __xhr and the alerts calls stop once sign-out starts")}}


 // --- Terms of Service and Privacy Policy: static pages, footer links, sign-up consent
 for(const k of ["terms","privacy"]){const r=await req(L.port,"GET","/"+k,H),b=r.body||"";
  const T=k==="terms"?"Terms of Service":"Privacy Policy";
  ok(r.status===200&&new RegExp("<h1>"+T+"</h1>").test(b)&&/Last updated December [0-9]+, 2026/.test(b)&&new RegExp("<title>"+T+" · Sawyer</title>").test(b)&&/<meta name="description" content="[^"]{60,}">/.test(b)&&b.includes('<link rel="canonical" href="http://127.0.0.1:'+L.port+"/"+k+'">'),"/"+k+": 200 with its heading, date, title, description and canonical",r.status);
  ok(!/<script/i.test(b)&&/default-src 'none'/.test(r.headers["content-security-policy"]||"")&&!/script-src/.test(r.headers["content-security-policy"]||""),"/"+k+": no scripts at all, strict CSP");
  ok(/noindex/.test(r.headers["x-robots-tag"]||"")&&/<meta name="robots" content="noindex, nofollow">/.test(b),"/"+k+": noindex while the beta isn't indexable");
  ok(/href="\/terms"/.test(b)&&/href="\/privacy"/.test(b)&&/href="\/"/.test(b)&&/test mode/.test(b),"/"+k+": links home, to both policies and says payments are in test mode");
  const ids=[...b.matchAll(/<a href="#([a-z0-9-]+)">/g)].map(m=>m[1]);ok(ids.length>=8&&ids.every(i=>b.includes('id="'+i+'"')),"/"+k+": every table-of-contents link has its section",ids.length);
  {const r2=await req(L.port,"GET","/"+k+"/",H);ok(r2.status===200,"/"+k+"/ (trailing slash) works too",r2.status);const r3=await req(L.port,"GET","/"+k+"/x",H);ok(r3.status===404,"/"+k+"/x is a 404",r3.status);const r4=await req(L.port,"HEAD","/"+k);ok(r4.status===200,"HEAD /"+k+" is 200",r4.status)}}
 {const t=(await req(L.port,"GET","/terms",H)).body;
  for(const [re,nm] of [[/Sawyer does not do the work/,"Sawyer is a marketplace, not the contractor"],[/isn't responsible for the work itself/,"not liable for the work"],[/\$20 a month, or \$199 a year/,"the flat plan price"],[/no lead fees, click fees or commissions/,"no lead fees"],[/Customers use Sawyer free/,"free for customers"],[/Cancel any time in one click/,"one-click cancel"],[/don't remove a review just because it's negative/,"the review-moderation policy"],[/Only a customer who hired a pro through Sawyer can review/,"verified-review rule"],[/Payments are in test mode/,"payments in test mode"],[/State of Michigan/,"governing law"],[/at least 18/,"age"],[/not tax, legal or accounting advice/i,"business tools disclaimer"]])ok(re.test(t),"terms: "+nm)}
 {const t=(await req(L.port,"GET","/privacy",H)).body;
  for(const [re,nm] of [[/never sell your personal information/,"no selling"],[/one cookie<\/b>,? to keep you signed in/,"one sign-in cookie"],[/don't use advertising cookies or third-party trackers/,"no trackers"],[/scrypt/,"password hashing"],[/download/,"data export"],[/Former Sawyer member/,"what deletion keeps"],[/data may be reset/,"beta resets"],[/under 18/,"children"]])ok(re.test(t),"privacy: "+nm)}
 {const I2=await startApp({SAWYER_INDEXABLE:"1",SAWYER_BASE_URL:"https://sawyer.example"});SERVERS.push(I2);
  const r=await req(I2.port,"GET","/terms",H);ok(r.status===200&&!/noindex/.test(r.headers["x-robots-tag"]||"")&&!/name="robots"/.test(r.body)&&/<link rel="canonical" href="https:\/\/sawyer\.example\/terms">/.test(r.body),"indexing on: /terms is indexable with the canonical origin",J(r.headers["x-robots-tag"]));
  const sm=(await req(I2.port,"GET","/sitemap.xml")).body;ok(/<loc>https:\/\/sawyer\.example\/terms<\/loc>/.test(sm)&&/<loc>https:\/\/sawyer\.example\/privacy<\/loc>/.test(sm),"indexing on: both pages are in the sitemap");await stopApp(I2);SERVERS.pop()}
 for(const w of [390,1300])for(const k of ["terms","privacy"]){const {c,p}=await page(w,null);await p.goto(L.B+"/"+k,{waitUntil:"load"});
  const d=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,font:getComputedStyle(document.body).fontFamily,bg:getComputedStyle(document.body).backgroundColor,logo:!!document.querySelector(".brand svg"),h1:getComputedStyle(document.querySelector("h1")).fontSize}));
  ok(d.sw<=d.iw&&/Plus Jakarta Sans/.test(d.font)&&d.bg==="rgb(247, 246, 243)"&&d.logo,w+" /"+k+": fits the width, Linen background, Plus Jakarta Sans, house logo",J(d));
  await p.click('.toc a[href="#reviews"], .toc a[href="#who-can-see-what"]');await p.waitForTimeout(300);const y=await p.evaluate(()=>{const e=document.querySelector(location.hash);return e?Math.round(e.getBoundingClientRect().top):-1});
  ok(y>=0&&y<120,w+" /"+k+": a table-of-contents link scrolls to its section",y);
  await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(SH,"v53-"+k+"-"+w+".png")});await c.close()}
 // footer and sign-up
 {const {c,p}=await page(1300,null);await p.goto(L.B+"/",{waitUntil:"networkidle"});await ready(p);
  const f=await p.evaluate(()=>[...document.querySelectorAll("footer a")].map(a=>a.getAttribute("href")));ok(f.includes("/terms")&&f.includes("/privacy"),"the site footer links Terms and Privacy",J(f));
  await p.evaluate(()=>document.querySelector('footer a[href="/terms"]').scrollIntoView());await p.click('footer a[href="/terms"]');await p.waitForURL(u=>new URL(u).pathname==="/terms",{timeout:8000}).catch(()=>{});
  ok(/Terms of Service/.test(await p.title()),"clicking Terms in the footer opens the Terms page",await p.title());await c.close()}
 for(const w of [390,1300]){const {c,p,errs}=await page(w,null);await p.goto(L.B+"/signup",{waitUntil:"networkidle"});await ready(p);
  const d=await p.evaluate(()=>[...document.querySelectorAll("#app .v53t")].map(e=>({t:e.textContent,in:(e.closest("form")||e.closest("#authBox")||{}).id||"",oa:!!(e.previousElementSibling&&e.previousElementSibling.matches(".v3oauth")),links:[...e.querySelectorAll("a")].map(a=>a.getAttribute("href")).join(" ")})));
  ok(d.length===3&&d.every(x=>/By continuing you agree to Sawyer's Terms and Privacy Policy/.test(x.t)&&x.links==="/terms /privacy")&&J(d.map(x=>x.in).sort())===J(["authBox","cuf","pmsf"])&&d.find(x=>x.in==="authBox").oa,w+" /signup: the consent line sits under the Continue with Google/Apple/... buttons (before the one-time code), Create free account and Create PM account",J(d));
  if(w===390){await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";document.querySelector("#authBox .v53t").scrollIntoView({block:"center"})});await p.waitForTimeout(400);await p.screenshot({path:path.join(SH,"v53-signup-consent-390.png")})}
  await p.goto(L.B+"/join",{waitUntil:"networkidle"});await ready(p);const j=await p.evaluate(()=>{const e=document.querySelector("#app .v53t");const b=document.getElementById("obNext");return e&&b?{t:e.textContent,below:e.getBoundingClientRect().top>=b.getBoundingClientRect().bottom-1}:null});
  ok(j&&/Terms and Privacy Policy/.test(j.t)&&j.below&&!errs.length,w+" /join: the pro wizard shows the line under Continue",J([j,errs]));await c.close()}
 {const r=await req(L.port,"GET","/signup",H);ok((r.body.match(/class="muted small v53t"/g)||[]).length===3,"the prerendered /signup already has the consent lines")}



 // --- v53 closed project: survives a restart (the ids are kept in the database)
 {await stopApp(L,true);const L2=await startApp(null,L.dir);SERVERS.push(L2);const r=await req(L2.port,"GET","/project/"+PA_GONE,H);ok(r.status===410,"after a restart the deleted project's link still says closed",r.status)}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v53-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
