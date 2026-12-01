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

const SERVERS=[];let br=null;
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
  // survives a restart (ids kept in the database)
  {await stopApp(L,true);const L2=await startApp(null,L.dir);SERVERS.push(L2);const r=await req(L2.port,"GET","/project/"+PA,H);ok(r.status===410,"after a restart the deleted project's link still says closed",r.status);
   Object.assign(L,{child:L2.child,port:L2.port,B:L2.B,log:L2.log});SERVERS.pop()}}

 //@@F2@@
 //@@F3@@

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v53-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
