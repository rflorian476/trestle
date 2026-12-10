// v52 end-to-end. Self-contained: starts its own Sawyer server (local test mode, no real email or SMS, payments in test
// mode). Covers health 2.35.0-sawyer / SW cache sawyer-v52 (or later); SW-109 (sign-out tears down the signed-in screen
// and reloads the public "/", from the API and from the account menu); SW-110 (a guest or customer sees a live project
// whose PM is withheld as open, never "deleted their account"; a really deleted PM still closes it); the signed-in /dash
// for a new founding pro who posted a project (it used to stay on gray skeleton cards: "reading 'filled'"); offline
// /i/<token> says "You're offline" with Try again and recovers online; signed-out (and offline) private pages carry the
// sign-in title; /project/<id>?tab=punch on a phone opens with the tabs in view; the JS budget.
// Usage: node test/v52-e2e.js [shots dir]
"use strict";
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v52-"));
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
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v52-shots-"));fs.mkdirSync(SH,{recursive:true});
 const L=await startApp();SERVERS.push(L);
 const act=async(ck,name,args)=>{const r=await req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));return{status:r.status,res:r.json&&r.json.res,st:stateOf(r)}};

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(3[5-9]|[4-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.35.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(5[2-9]|[6-9]\d)"/.test(sw.body),"service worker cache is sawyer-v52 or later")}

 // --- source and bundle
 {const js=fs.readdirSync(path.join(ROOT,"public/js")).filter(f=>/^a\d+\./.test(f)).map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");
  const post=fs.readFileSync(path.join(ROOT,"client-post.js"),"utf8"),srv=fs.readFileSync(path.join(ROOT,"server.js"),"utf8"),v34=fs.readFileSync(path.join(ROOT,"src/v34.js"),"utf8");
  ok(/A\.logout=[^\n]*v52Out\(/.test(post)&&/sawyer-clear/.test(post),"A.logout clears the caches and then tears the signed-in screen down (v52Out)");
  ok(/function v52Out/.test(js)&&/location\.replace\("\/"\)/.test(js),"the built app has v52Out, which reloads the public /");
  ok(/pmHid52=true/.test(srv)&&/ownerGone34:true/.test(srv),"server: a guest's project copy says the PM is withheld (pmHid52); a gone owner is flagged ownerGone34");
  ok(/!p\.pm\)return !p\.demo&&!p\.pmHid52/.test(v34),"v34Gone: a withheld PM id is not a deleted PM");
  ok(/You're offline (—|\\u2014) try again when you're back/.test(js),"the built app has the offline /i copy");
  ok(/function v52Role/.test(js),"the dash's project rows handle a project the pro manages (v52Role)");
  const tot=fs.readdirSync(path.join(ROOT,"public/js")).filter(f=>/^a\d+\./.test(f)).reduce((n,f)=>n+fs.statSync(path.join(ROOT,"public/js",f)).size,0);
  ok(tot<1120000,"app JS stays under the 1.12 MB budget",tot);
  const all=js+"\n"+fs.readdirSync(path.join(ROOT,"public/js")).filter(f=>/^lz/.test(f)).map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");
  for(const n of ["v16Gl","v39IsNeg","v40DayOk","ap46BilledOn","v28NoteText","c11Sync","v35Iso","v19S"]){const c=(all.match(new RegExp("(?<![\\w$])"+n+"(?![\\w$])","g"))||[]).length;ok(c===1&&new RegExp("function "+n+"\\([^)]*\\)\\{return null\\}").test(all),"server-only helper "+n+" is a stub in the browser copy",c)}}

 // --- accounts
 const signup=async(tag,extra,kind)=>{const email="v52-"+tag+"-"+run+"@example.com";const data=Object.assign(kind==="customer"?{name:"Dana "+tag,email,zip:"78704"}:{name:"Avery Lang",email,zip:"78704",biz:"Alderbrook Mechanical "+tag+" "+run,trade:"Siding & Exterior",phone:"5125550199",plan:"founding"},extra||{});
  const r=await req(L.port,"POST","/api/signup",JH,J({kind:kind||"pro",password:"v52-correct-horse",data}));return{status:r.status,error:r.json&&r.json.error,ck:sigCk(r),id:stateOf(r).me,email,biz:data.biz,name:data.name}};
 const PRO=await signup("pm");ok(PRO.ck&&PRO.status===200,"a new founding pro signs up",J({status:PRO.status,error:PRO.error}));
 const pj=await act(PRO.ck,"postProject",[{title:"Lakeview siding "+run,type:"custom",zip:"78704",roles:[{trade:"Siding & Exterior",need:2},{trade:"Solar & Energy",need:1}]}]);
 const PID=pj.res&&pj.res.id;ok(pj.res&&pj.res.ok&&PID,"the pro posts a two-trade project",J(pj.res));
 const CU=await signup("cu",null,"customer");ok(CU.ck,"a customer signs up",J({status:CU.status,error:CU.error}));

 // --- SW-110 data: guests and customers get the project with the PM withheld, not as orphaned
 {const g=stateOf(await req(L.port,"GET","/api/state")),p=(g.projects||[]).find(x=>x.id===PID);
  ok(p&&p.pm===null&&p.pmHid52===true&&!p.ownerGone34,"signed out: the project comes with pm withheld (pmHid52) and no ownerGone34",J(p&&{pm:p.pm,pmHid52:p.pmHid52,og:p.ownerGone34}));
  const c=stateOf(await req(L.port,"GET","/api/state",{Cookie:CU.ck})),pc=(c.projects||[]).find(x=>x.id===PID);
  ok(pc&&pc.pmHid52===true&&!pc.ownerGone34,"a signed-in customer gets the same open copy",J(pc&&{pm:pc.pm,pmHid52:pc.pmHid52}));
  const s=stateOf(await req(L.port,"GET","/api/state",{Cookie:PRO.ck})),ps=(s.projects||[]).find(x=>x.id===PID);
  ok(ps&&ps.pm===PRO.id&&!ps.pmHid52&&!ps.ownerGone34,"the PM's own copy has the PM id",J(ps&&{pm:ps.pm,pmHid52:ps.pmHid52}))}

 // --- an invoice link for the offline /i check
 const cust=(await act(PRO.ck,"saveCust",[{name:"Dana Whitfield",email:"dana-"+run+"@example.com",phone:"(512) 555-0111",addr:"1402 Elm St, Austin, TX"}])).res.id;
 const bid=(await act(PRO.ck,"saveBill",[{type:"inv",cust,title:"Siding repair",site:"1402 Elm St, Austin, TX",lines:[{d:"Replace 3 siding boards",q:1,r:480}],tax:0}])).res.id;
 const snt=await act(PRO.ck,"sendBill",[bid]);const TOK=((snt.st.bills||[]).find(b=>b.id===bid)||{}).tk48;
 ok(/^[A-Za-z0-9_-]{24}$/.test(TOK||""),"the pro sends the invoice and gets a customer link",J(snt.res));

 br=await chromium.launch();
 const page=async(w,ck,opt)=>{const c=await br.newContext(Object.assign({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:w<500?2:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"allow"},opt||{}));
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:L.B}])}
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("dialog",d=>d.accept().catch(()=>{}));return{c,p,errs}};
 const ready=async p=>{await p.waitForFunction(()=>typeof __PART!=="undefined"&&!__PART&&typeof render==="function",null,{timeout:30000,polling:100}).catch(()=>{});await p.waitForTimeout(500)};
 const txt=p=>p.evaluate(()=>(document.getElementById("app")||document.body).innerText.replace(/\s+/g," "));

 // --- /dash for a brand-new founding pro who posted a project (QA v51 idea 4)
 for(const w of [390,1300]){const {c,p,errs}=await page(w,PRO.ck);await p.goto(L.B+"/dash",{waitUntil:"networkidle"});await ready(p);
  const d=await p.evaluate(()=>({sk:document.querySelectorAll("#app .sk11").length,h:(document.querySelector("#app h1")||{}).textContent||"",row:([...document.querySelectorAll("#app a")].find(a=>/Lakeview siding/.test(a.textContent))||{}).innerText||""}));
  ok(d.sk===0&&d.h&&/You manage this/.test(d.row)&&/Managing/.test(d.row)&&!errs.some(e=>/filled/.test(e)),w+": /dash renders for a new pro who posted a project (no skeleton, the project reads 'You manage this', no 'filled' TypeError)",J([d,errs]));
  if(w===390){await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";const a=[...document.querySelectorAll("#app a")].find(a=>/Lakeview siding/.test(a.textContent));if(a)a.scrollIntoView({block:"center"})});await p.waitForTimeout(200);await p.screenshot({path:path.join(SH,"v52-dash-new-pro-project-390.png")})}
  await c.close()}
 {const r=await req(L.port,"GET","/dash",{Cookie:PRO.ck,Accept:"text/html"});ok(r.status===200&&/id="pre11"/.test(r.body)&&r.body.includes("Lakeview siding "+run),"signed-in /dash arrives prerendered for that pro (the server view no longer throws)",r.status)}

 // --- SW-110 page: a guest and a customer see the project open, not "deleted their account"
 for(const [who,ck] of [["guest",null],["customer",CU.ck]]){const {c,p,errs}=await page(390,ck);await p.goto(L.B+"/project/"+PID,{waitUntil:"networkidle"});await ready(p);const t=await txt(p);
  ok(!/deleted their/i.test(t)&&!/\bCLOSED\b/i.test(t.slice(0,400))&&!document_has_gone(t)&&/Hiring crew/i.test(t)&&/Apply for this slot/.test(t),who+": /project/<id> shows the project open, with no 'deleted their account' note",t.slice(0,300));
  if(who==="guest")await p.screenshot({path:path.join(SH,"v52-project-guest-390.png")});await c.close()}
 function document_has_gone(t){return /no longer takes applications/i.test(t)}
 {const {c,p}=await page(390,null);await p.goto(L.B+"/",{waitUntil:"networkidle"});await ready(p);
  const u=await p.evaluate(()=>[v34Gone({pm:null,pmHid52:true,roles:[]}),v34Gone({pm:null,roles:[]}),v34Gone({pm:null,pmHid52:true,ownerGone34:true}),v34Gone({pm:null,demo:true})]);
  ok(J(u)===J([false,true,true,false]),"v34Gone: withheld PM -> open; no PM and no flag -> closed; ownerGone34 -> closed; demo -> open",J(u));await c.close()}

 // --- SW-109: sign-out from the app (A.logout, the QA repro) and from the account menu
 {const {c,p,errs}=await page(390,PRO.ck);await p.goto(L.B+"/office/reports",{waitUntil:"networkidle"});await ready(p);
  ok((await txt(p)).includes(PRO.biz),"signed in, /office/reports shows the pro's business");
  await p.evaluate(async biz=>{await A.logout();const a=document.getElementById("app");window.name=J52({path:location.pathname,me:me(),has:document.body.innerText.includes(biz),title:document.title});function J52(o){return JSON.stringify(o)}},PRO.biz).catch(()=>{});
  await p.waitForURL(u=>new URL(u).pathname==="/",{timeout:10000}).catch(()=>{});await p.waitForLoadState("networkidle").catch(()=>{});await ready(p);
  const imm=JSON.parse(await p.evaluate(()=>window.name).catch(()=>"{}")||"{}");
  ok(imm.path==="/"&&imm.me===null&&imm.has===false,"right after A.logout resolves, the screen is the public / (no business name, me() is null)",J(imm));
  const a=await p.evaluate(biz=>({path:location.pathname,me:me(),has:document.body.innerText.includes(biz),title:document.title,toast:(document.getElementById("toasts")||{}).innerText||"",nav:performance.getEntriesByType("navigation").length}),PRO.biz);
  ok(a.path==="/"&&a.me===null&&!a.has&&/Sawyer/.test(a.title)&&!/Office/.test(a.title),"after sign-out the tab has reloaded the public home: no Office, no business name",J(a));
  ok(/Signed out/.test(a.toast),"the reloaded home says 'Signed out'",a.toast);
  await p.screenshot({path:path.join(SH,"v52-after-sign-out-390.png")});await c.close()}
 {const lg=await req(L.port,"POST","/api/login",JH,J({email:PRO.email,password:"v52-correct-horse"}));const ck2=sigCk(lg);ok(ck2,"the pro signs in again",lg.status);
  const {c,p}=await page(1300,ck2);await p.goto(L.B+"/office",{waitUntil:"networkidle"});await ready(p);
  const btn=await p.$("#acctBtn");ok(!!btn,"the account menu is there");if(btn){await btn.click();await p.click("#logoutBtn")}
  await p.waitForURL(u=>new URL(u).pathname==="/",{timeout:10000}).catch(()=>{});await p.waitForTimeout(1500);await p.waitForLoadState("networkidle").catch(()=>{});
  const a=await p.evaluate(biz=>({path:location.pathname,me:typeof me==="function"?me():"?",has:document.body.innerText.includes(biz)}),PRO.biz);
  ok(a.path==="/"&&a.me===null&&!a.has,"Sign out from the account menu ends on the public / with nothing from the account",J(a));
  const st=await p.evaluate(()=>fetch("/api/state",{credentials:"same-origin"}).then(r=>r.json()).then(s=>s.me||null));ok(st===null,"and the session is really gone",st);await c.close()}

 // --- signed-out private pages say "Sign in" in the tab (online and offline); signed-in Office keeps its title
 {const {c,p}=await page(390,null);for(const u of ["/office/reports","/dash","/invoice/x"]){await p.goto(L.B+u,{waitUntil:"networkidle"});await ready(p);
   const d=await p.evaluate(()=>({t:document.title,h:(document.querySelector("#app h1")||{}).textContent}));ok(d.t==="Sign in or join free · Sawyer"&&/Sign in or join free/.test(d.h),"signed out "+u+": the title matches the sign-in card",J(d))}
  await c.close()}
 {const lg=await req(L.port,"POST","/api/login",JH,J({email:PRO.email,password:"v52-correct-horse"}));const {c,p}=await page(390,sigCk(lg));await p.goto(L.B+"/office/reports",{waitUntil:"networkidle"});await ready(p);
  ok(/The Office · Sawyer/.test(await p.title()),"signed in, /office keeps 'The Office · Sawyer'",await p.title());await c.close()}

 // --- offline: /office and /dash titles, /i/<token> says offline and recovers
 {const {c,p}=await page(390,null);await p.goto(L.B+"/",{waitUntil:"networkidle"});
  await p.evaluate(async()=>{try{await navigator.serviceWorker.register("/sw.js")}catch(e){}try{await navigator.serviceWorker.ready}catch(e){}});
  await p.reload({waitUntil:"networkidle"});await p.waitForTimeout(800);
  const ctl=await p.evaluate(()=>!!(navigator.serviceWorker&&navigator.serviceWorker.controller));ok(ctl,"the service worker controls the page");
  await c.setOffline(true);
  for(const u of ["/office/reports","/dash"]){await p.goto(L.B+u,{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(2500);
   const d=await p.evaluate(()=>({t:document.title,h:(document.querySelector("#app h1")||{}).textContent}));ok(d.t==="Sign in or join free · Sawyer","offline "+u+": the title matches the sign-in card on screen",J(d))}
  // Under a loaded box the offline navigation can be aborted or time out (the error is swallowed) and leave the previous
  // /dash card on screen; retry the navigation until the link's own page is up, then check the same text as before.
  for(let k=0;k<3;k++){await p.goto(L.B+"/i/"+TOK,{waitUntil:"load",timeout:20000}).catch(()=>{});
   if(await p.waitForSelector("#i52Go",{timeout:10000}).then(()=>true,()=>false))break}
  await p.waitForTimeout(300);
  const t=await txt(p);ok(/You're offline — try again when you're back/.test(t)&&!/Opening the link/.test(t)&&!/Siding repair|480/.test(t),"offline /i/<token>: 'You're offline — try again when you're back' with Try again, not an endless 'Opening the link…' (and no invoice data)",t.slice(0,200));
  await p.screenshot({path:path.join(SH,"v52-invoice-link-offline-390.png")});
  await c.setOffline(false);await p.waitForSelector("#i48Go",{timeout:15000}).catch(()=>{});await p.waitForTimeout(500);
  const t2=await txt(p);ok(/Pay \$480/.test(t2)&&!/offline/i.test(t2),"back online, the link opens the invoice by itself",t2.slice(0,200));await c.close()}
 {const {c,p,errs}=await page(390,null);await p.goto(L.B+"/i/"+TOK,{waitUntil:"networkidle"});await p.waitForSelector("#i48Go",{timeout:15000}).catch(()=>{});
  ok(!!(await p.$("#i48Go"))&&!(await p.$("#i52")),"online, /i/<token> opens the invoice as before",errs);await c.close()}

 // --- /project/<id>?tab=punch on a phone opens with the punch list in view (QA v50 idea 1)
 {const lg=await req(L.port,"POST","/api/login",JH,J({email:"demo-pm@sawyer.test",password:"sawyer-demo-2026"}));const ck=sigCk(lg);ok(ck,"demo PM signs in (local test mode)",lg.status);
  {const {c,p}=await page(390,ck);await p.goto(L.B+"/project/p3?tab=punch",{waitUntil:"networkidle"});await ready(p);await p.waitForTimeout(400);
   const d=await p.evaluate(()=>{const t=document.querySelector("#app .utabs"),on=document.querySelector(".utabs a.on"),pl=document.querySelector(".pl50");return{y:scrollY,top:t?Math.round(t.getBoundingClientRect().top):null,on:on&&on.textContent,pl:pl?Math.round(pl.getBoundingClientRect().top):null,h:innerHeight}});
   ok(d.y>0&&d.top!==null&&d.top>=40&&d.top<=140&&d.pl!==null&&d.pl<d.h*0.6&&/Punch/i.test(d.on||""),"390: /project/p3?tab=punch scrolls the tabs under the header and the punch list into view",J(d));
   await p.screenshot({path:path.join(SH,"v52-punch-deep-link-390.png")});
   await p.goto(L.B+"/project/p3",{waitUntil:"networkidle"});await ready(p);ok((await p.evaluate(()=>scrollY))===0,"390: the plain project page still opens at the top");await c.close()}
  {const {c,p}=await page(1300,ck);await p.goto(L.B+"/project/p3?tab=punch",{waitUntil:"networkidle"});await ready(p);ok((await p.evaluate(()=>scrollY))===0,"1300: desktop keeps its layout (no jump)");await c.close()}}

 // --- SW-110 still holds for a PM who really deleted their account: guests no longer get the project
 {const ck3=sigCk(await req(L.port,"POST","/api/login",JH,J({email:PRO.email,password:"v52-correct-horse"})));const del=await req(L.port,"POST","/api/account/delete",Object.assign({Cookie:ck3},JH),J({confirm:"DELETE"}));ok(del.status===200,"the PM deletes their account",del.status);
  const g=stateOf(await req(L.port,"GET","/api/state"));ok(!(g.projects||[]).some(x=>x.id===PID),"after a real deletion the project is not a public listing any more")}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v52-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
