// v50 end-to-end. Self-contained: starts its own Sawyer server (local test mode, no real email or SMS, payments in test
// mode). Covers health 2.33.0-sawyer / SW cache sawyer-v50 (or later), and: QA v49 idea (scroll-padding on html, so
// anchors and focused links clear the sticky header and, on phones, the fixed #mtabs bar), the project Punch list
// (who sees it, who can do what, notices, the last phase waits for a clear list, the tab at 390/1300, Mark fixed,
// CSV), and Estimated taxes in Office > Reports (due dates and weekend shifts, the math, the bracket picker, the
// overview alert two weeks out, a pro with no profit), plus the app JS budget and what stays out of the main bundle.
// Usage: node test/v50-e2e.js [shots dir]
"use strict";
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib");
const {DatabaseSync}=require("node:sqlite");
const {chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v50-"));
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
function readBills(dir){const db=new DatabaseSync(path.join(dir,"sawyer.db"),{readOnly:true});try{const row=db.prepare("SELECT v FROM appdata WHERE k=?").get("bills");return JSON.parse(row.v)}finally{db.close()}}
function writeBills(dir,bills){const db=new DatabaseSync(path.join(dir,"sawyer.db"));try{db.prepare("INSERT INTO appdata(k,v,updated) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v,updated=excluded.updated").run("bills",JSON.stringify(bills),Date.now())}finally{db.close()}}
function uniquePairs(bills,by){const seen=new Set(),dups=[];for(const b of bills||[]){if(!b||(by&&b.by!==by)||!b.type||!b.no)continue;const k=b.by+"|"+b.type+"|"+b.no;if(seen.has(k))dups.push(k);else seen.add(k)}return dups}

const SERVERS=[];let br=null;
(async()=>{try{
 const run=Math.random().toString(36).slice(2,8);
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v50-shots-"));fs.mkdirSync(SH,{recursive:true});
 const L=await startApp();SERVERS.push(L);
 const act=async(S,ck,name,args)=>{const r=await req(S.port,"POST","/api/act",Object.assign(ck?{Cookie:ck}:{},JH),J({name,args}));return {res:(r.json&&r.json.res)||{},st:stateOf(r),status:r.status,error:r.json&&r.json.error}};
 const stateFor=async(S,ck)=>stateOf(await req(S.port,"GET","/api/state",ck?{Cookie:ck}:{}));
 const signup=async(S,kind,tag,zip,extra)=>{const email="v50-"+tag+"-"+run+"@example.com";const data=Object.assign({name:(kind==="pro"?"Val ":"Hana ")+tag,email,zip},kind==="pro"?{biz:"V50 "+tag+" "+run,trade:"Plumbing",phone:"5125550100",plan:"founding"}:{},extra||{});
  const r=await req(S.port,"POST","/api/signup",JH,J({kind,password:"v50-correct-horse",data}));return{status:r.status,error:r.json&&r.json.error,ck:sigCk(r),id:stateOf(r).me,st:stateOf(r),email}};
 const login=async(S,email)=>{const r=await req(S.port,"POST","/api/login",JH,J({email,password:"sawyer-demo-2026"}));return sigCk(r)};
 br=await chromium.launch();
 const page=async(S,w,ck)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:w<500?2:1,bypassCSP:true,hasTouch:w<500});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:S.B}])}
  const p=await c.newPage();p.on("dialog",d=>d.accept().catch(()=>{}));return{c,p}};
 const go=async(S,p,u,sel)=>{await p.goto(S.B+u,{waitUntil:"networkidle"});await p.waitForFunction(()=>typeof __PART!=="undefined"&&!__PART&&typeof me==="function",null,{timeout:60000,polling:100});if(sel)await p.waitForSelector(sel,{timeout:20000}).catch(()=>{})};
 const ymd=d=>new Date(Date.now()+d*864e5).toISOString().slice(0,10);
 const addD=(iso,n)=>{const d=new Date(iso+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
 const today=ymd(0),dow=(new Date(today+"T00:00:00Z").getUTCDay()+6)%7,thisMon=addD(today,-dow),lastMon=addD(thisMon,-7);
 const meta=b=>{const g=re=>((b.match(re)||[])[1]||"").replace(/&amp;/g,"&").replace(/&#39;/g,"'").replace(/&quot;/g,'"');return{title:g(/<title>([^<]*)<\/title>/),desc:g(/<meta name="description" content="([^"]*)">/),canon:g(/<link rel="canonical" href="([^"]*)">/),robots:g(/<meta name="robots" content="([^"]*)"/)}};

 const pageCSP=async(S,w,ck)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:w<500?2:1,hasTouch:w<500});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:S.B}])}
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push("pageerror: "+e.message));p.on("console",m=>{if(m.type()==="error"&&!/status of 4\d\d/.test(m.text()))errs.push("console: "+m.text())});
  await p.addInitScript(()=>{window.__csp=[];document.addEventListener("securitypolicyviolation",e=>window.__csp.push(e.violatedDirective+" "+(e.blockedURI||"")))});p.on("dialog",d=>d.accept().catch(()=>{}));return{c,p,errs}};

 // --- release
 {const hz=(await req(L.port,"GET","/healthz")).json||{};ok(/^2\.(3[3-9]|[4-9]\d)\.\d+-sawyer$/.test(hz.v||""),"healthz reports a Sawyer version from 2.33.0 on",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v([5-9]\d)"/.test(sw.body),"service worker cache is sawyer-v50 or later")}

 // --- QA v49 idea: scroll-padding keeps targets clear of the sticky header and the phone's bottom bar
 const PRO=await login(L,"demo-pro@sawyer.test"),PM=await login(L,"demo-pm@sawyer.test"),STAFF=await login(L,"demo-trust@sawyer.test");
 ok(PRO&&PM&&STAFF,"demo pro, demo PM and the trust account sign in locally");
 for(const [u,ck] of [["/",null],["/pricing",null],["/dash",PRO],["/office",PRO]])for(const w of [390,1300]){const {c,p}=await page(L,w,ck);await go(L,p,u,"footer");
  const r=await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";const cs=getComputedStyle(document.documentElement),mt=document.getElementById("mtabs"),mts=mt&&getComputedStyle(mt).display!=="none"?mt.getBoundingClientRect().top:innerHeight;
   const links=[...document.querySelectorAll("footer a[href]")];const a=links[links.length-1];scrollTo(0,0);a.scrollIntoView({block:"end"});const b=a.getBoundingClientRect();
   const f=links[0];scrollTo(0,document.documentElement.scrollHeight);f.scrollIntoView({block:"start"});const t=f.getBoundingClientRect(),hd=document.querySelector(".top").getBoundingClientRect();
   return{pt:cs.scrollPaddingTop,pb:cs.scrollPaddingBottom,bot:b.bottom,mts,top:t.top,hdb:hd.bottom,n:links.length}});
  if(w<500)ok(r.pt==="84px"&&r.pb==="96px"&&r.bot<=r.mts-4,w+" "+u+": scroll-padding 84px top / 96px bottom, and a footer link scrolled into view ends above the bottom bar",J(r));
  else ok(r.pt==="84px"&&(r.pb==="auto"||r.pb==="0px"),w+" "+u+": scroll-padding-top 84px on desktop, no bottom padding",J(r));
  ok(r.top>=r.hdb-1,w+" "+u+": a link scrolled to the top lands below the sticky header",J(r));
  if(u==="/dash"&&w<500){await p.evaluate(()=>{const a=[...document.querySelectorAll("footer a[href]")].find(x=>/About/.test(x.textContent));scrollTo(0,0);a.scrollIntoView({block:"end"})});await p.waitForTimeout(200);await p.screenshot({path:path.join(SH,"v50-scrollpad-dash-390.png")})}
  await c.close()}

 // --- Punch list: data, visibility, permissions
 const pjS=async(S,ck)=>((await stateFor(S,ck)).projects||[]).find(x=>x.id==="p3"),pj=ck=>pjS(L,ck);
 {const p=await pj(PM);ok(p&&Array.isArray(p.pl50)&&p.pl50.length===4&&p.pl50.map(i=>i.st).join()==="open,open,fixed,ok","demo: the Chicago kitchen remodel starts with four punch-list items (2 to fix, 1 fixed, 1 signed off)",J(p&&p.pl50));
  const r2=p.roles.find(r=>r.trade==="Plumbing");ok(r2&&r2.filled.includes("c1")&&p.pl50[0].rid===r2.id,"demo-pro (the plumber on that crew) has the dishwasher item")}
 const OUT=await signup(L,"pro","outsider","60614",{trade:"Drywall & Plaster",biz:"Outsider Drywall "+run});const HO=await signup(L,"customer","home","60614");
 {const ap=await act(L,OUT.ck,"applyRole",["p3",(await pj(PM)).roles.find(r=>r.trade==="Drywall & Plaster").id,"Can start Monday"]);ok(ap.res&&ap.res.ok!==false,"an outside pro applies to an open slot on the project",J(ap.res));
  for(const [n,ck] of [["demo-pro (crew)",PRO],["the trust team",STAFF]]){const p=await pj(ck);ok(p&&Array.isArray(p.pl50)&&p.pl50.length===4,n+" gets the punch list in /api/state")}
  for(const [n,ck] of [["an applicant pro",OUT.ck],["a homeowner",HO.ck],["a signed-out visitor",null]]){const p=await pj(ck);ok(p&&!("pl50" in p),n+" gets the project but not its punch list",J(p&&Object.keys(p)))}}
 const I_=async ck=>(await pj(ck)).pl50;
 {let r=await act(L,PRO,"pl50Fix",["p3","pl50b","done"]);ok(r.res.ok===false&&/another trade/.test(r.res.msg),"a crew pro can't mark another trade's item fixed",J(r.res));
  for(const [n,a] of [["pl50Add",["p3","Hi",""]],["pl50Ok",["p3","pl50c"]],["pl50Open",["p3","pl50d",""]],["pl50Del",["p3","pl50d"]]]){r=await act(L,PRO,n,a);ok(r.res.ok===false&&/Only the project manager/.test(r.res.msg),"a crew pro can't "+n,J(r.res))}
  for(const n of ["pl50Fix","pl50Add","pl50Ok"]){r=await act(L,OUT.ck,n,["p3","pl50a","x"]);ok(r.res.ok===false&&/Not found/.test(r.res.msg),"an applicant pro gets Not found for "+n,J(r.res))}
  r=await act(L,HO.ck,"pl50Add",["p3","Fix it",""]);ok(r.res.ok===false&&/Not found/.test(r.res.msg),"a homeowner gets Not found",J(r.res));
  r=await req(L.port,"POST","/api/act",JH,J({name:"pl50Add",args:["p3","x",""]}));ok(r.status===401,"signed out is 401",r.status);
  r=await act(L,PM,"pl50Fix",[{x:1},"pl50a"]);ok(r.res.ok===false&&/Not found/.test(r.res.msg),"non-string arguments are coerced and refused",J(r.res));
  r=await act(L,PM,"pl50Add",["p3","   ",""]);ok(r.res.ok===false&&/Describe/.test(r.res.msg),"an empty item is refused",J(r.res));
  r=await act(L,PM,"pl50Add",["p3","x".repeat(201),""]);ok(r.status===400&&/200/.test(r.error||""),"an item over 200 characters is refused by the server limits",J([r.status,r.error]));
  r=await act(L,PM,"pl50Add",["p3","Patch the ceiling","nope"]);ok(r.res.ok===false&&/Pick a trade/.test(r.res.msg),"an unknown trade is refused",J(r.res));
  r=await act(L,PM,"pl50Fix",["p3","zzz",""]);ok(r.res.ok===false&&/removed/.test(r.res.msg),"an unknown item says it was removed",J(r.res));
  const crew=[...new Set((await pj(PM)).roles.flatMap(x=>x.filled))];
  r=await act(L,PM,"pl50Add",["p3","Caulk the backsplash seam  "+run,""]);ok(r.res.ok&&/whole crew got a notice/i.test(r.res.msg),"the PM adds a whole-crew item",J(r.res));
  const st=await stateFor(L,PRO);ok((st.notifs||[]).some(n=>n.text.includes("Punch list")&&n.text.includes("Caulk the backsplash seam")&&n.link==="project:p3"),"the crew gets a notice that links to the project");
  const added=(await I_(PM)).find(i=>i.t==="Caulk the backsplash seam "+run);ok(added&&added.rid===""&&added.st==="open","the item is stored trimmed, open, for the whole crew",J(added));
  r=await act(L,PRO,"pl50Fix",["p3","pl50a","Added the high loop and a new clamp."]);ok(r.res.ok&&/project manager will check/.test(r.res.msg),"demo-pro marks the plumbing item fixed with a note",J(r.res));
  const a=(await I_(PM)).find(i=>i.id==="pl50a");ok(a.st==="fixed"&&a.fb==="c1"&&a.fn==="Added the high loop and a new clamp."&&a.fat>0,"fixed by, when and the note are kept",J(a));
  ok(((await stateFor(L,PM)).notifs||[]).some(n=>/fixed a punch-list item/.test(n.text)&&/dishwasher/.test(n.text)),"the PM is told it's ready to check");
  r=await act(L,PRO,"pl50Fix",["p3","pl50a",""]);ok(r.res.ok&&/Already marked fixed/.test(r.res.msg),"marking it fixed twice is a friendly no-op",J(r.res));
  r=await act(L,PRO,"pl50Fix",["p3",added.id,""]);ok(r.res.ok,"a crew pro can fix a whole-crew item",J(r.res));
  r=await act(L,PM,"pl50Open",["p3","pl50a","Loop is below the counter line"]);ok(r.res.ok,"the PM reopens it with a reason",J(r.res));
  const a2=(await I_(PRO)).find(i=>i.id==="pl50a");ok(a2.st==="open"&&a2.ro===1&&a2.rn==="Loop is below the counter line","reopened: open again, count and reason kept",J(a2));
  ok(((await stateFor(L,PRO)).notifs||[]).some(n=>/Reopened/.test(n.text)&&/below the counter/.test(n.text)),"the plumber is told it was reopened and why");
  await act(L,PRO,"pl50Fix",["p3","pl50a","Raised it."]);r=await act(L,PM,"pl50Ok",["p3","pl50a"]);ok(r.res.ok&&/Signed off\. \d+ left/.test(r.res.msg),"the PM signs it off",J(r.res));
  ok(((await stateFor(L,PRO)).notifs||[]).some(n=>/^Signed off on/.test(n.text)&&/dishwasher/.test(n.text)),"the fixer is told it was signed off");
  // the last phase needs a clear list
  let p=await pj(PM);let guard=0;while(p.phase<p.phases.length-1&&guard++<6){await act(L,PM,"advancePhase",["p3"]);p=await pj(PM)}
  ok(p.phase===p.phases.length-1,"the project is on its last phase",p.phase);
  r=await act(L,PM,"advancePhase",["p3"]);ok(r.res.ok===false&&/punch-list items? (isn't|aren't) signed off/.test(r.res.msg)&&(await pj(PM)).status!=="completed","marking the project complete is refused while items aren't signed off",J(r.res));
  await page(L,1300,PM).then(async({c,p:pg})=>{await go(L,pg,"/project/p3?tab=punch",".pl50");await pg.waitForSelector(".pl50-i",{timeout:20000}).catch(()=>{});await pg.screenshot({path:path.join(SH,"v50-punch-pm-1300.png"),fullPage:false});await c.close()});
  for(const i of await I_(PM)){if(i.st==="ok")continue;r=await act(L,PM,i.id===added.id?"pl50Del":"pl50Ok",["p3",i.id]);ok(r.res.ok,(i.id===added.id?"delete ":"sign off ")+i.id,J(r.res))}
  r=await act(L,PM,"advancePhase",["p3"]);ok(r.res.ok&&(await pj(PM)).status==="completed","with every item signed off the project can be marked complete",J(r.res));
  r=await act(L,PM,"pl50Add",["p3","One more",""]);ok(r.res.ok===false&&/already complete/.test(r.res.msg),"no new items on a completed project",J(r.res))}

 // --- Punch list UI (fresh server so the demo list is back)
 const L2=await startApp();SERVERS.push(L2);const PM2=await login(L2,"demo-pm@sawyer.test"),PRO2=await login(L2,"demo-pro@sawyer.test");
 const OUT2=await signup(L2,"pro","out2","60614",{trade:"Painting",biz:"Out2 Painting "+run});
 for(const w of [390,1300]){const {c,p}=await pageCSP(L2,w,PM2);await go(L2,p,"/project/p3?tab=punch",".utabs");await p.waitForSelector(".pl50-i",{timeout:20000}).catch(()=>{});
  const d=await p.evaluate(()=>{const t=[...document.querySelectorAll(".utabs a")];const on=t.find(a=>a.classList.contains("on"));return{tabs:t.map(a=>a.textContent.trim()),on:on&&on.textContent.trim(),sel:t.filter(a=>a.getAttribute("aria-selected")==="true").length,rows:document.querySelectorAll(".pl50-i").length,form:!!document.getElementById("pl50f"),csv:!!document.getElementById("pl50csv"),pg:(document.querySelector(".pl50-pg")||{}).textContent,sw:document.documentElement.scrollWidth,
   st:[...document.querySelectorAll(".pl50-st")].map(x=>x.textContent.trim()),del:[...document.querySelectorAll("[data-pldel]")].every(b=>/^Delete item: /.test(b.getAttribute("aria-label")||"")),inView:on?(()=>{const r=on.getBoundingClientRect(),u=on.parentNode.getBoundingClientRect();return r.left>=u.left-1&&r.right<=u.right+1})():false}});
  ok(d.on&&/^Punch list\s*3$/.test(d.on)&&d.sel===1&&d.rows===4&&d.form&&d.csv&&/1\s*\/4\s*signed off/.test(d.pg)&&d.sw<=w,w+": PM's Punch list tab is selected (badge 3), 4 rows, add form, 1/4 progress, CSV, no sideways scroll",J(d));
  ok(d.st.join("|")==="To fix|To fix|Fixed, check it|Signed off"&&d.del&&d.inView,w+": open items first, then fixed, then signed off; delete buttons are labeled; the selected tab is scrolled into view",J(d));
  if(w===1300){await p.fill("#pl50t","Touch up the paint on the hallway trim");await p.selectOption("#pl50r",{label:/Painter/.test(await p.textContent("#pl50r"))?(await p.$$eval("#pl50r option",o=>o.find(x=>/Painter/.test(x.textContent)).textContent)):"Whole crew"});await p.click("#pl50f button[type=submit]");
   await p.waitForFunction(()=>document.querySelectorAll(".pl50-i").length===5,null,{timeout:10000}).catch(()=>{});
   const n=await p.evaluate(()=>({rows:document.querySelectorAll(".pl50-i").length,first:(document.querySelector(".pl50-i .pl50-b b")||{}).textContent,focus:document.activeElement&&document.activeElement.id,toast:(document.querySelector("#toasts,.toasts,#toast")||{}).textContent||""}));
   ok(n.rows===5&&n.focus==="pl50t","1300: adding an item from the form shows it and keeps the cursor in the box for the next one",J(n));
   const [dl]=await Promise.all([p.waitForEvent("download",{timeout:10000}).catch(()=>null),p.click("#pl50csv")]);let csv="";if(dl){const fp=path.join(os.tmpdir(),"v50pl-"+run+".csv");await dl.saveAs(fp);csv=fs.readFileSync(fp,"utf8");fs.rmSync(fp,{force:true})}
   ok(dl&&/^sawyer-punch-list-demo-lakeview-kitchen-remodel-chicago\.csv$/.test(dl.suggestedFilename())&&/^\ufeffItem,Trade,Status,Added,Fixed by,Fixed on,Fix note,Signed off/.test(csv)&&csv.split("\r\n").length===6&&/Installed a white Decora plate/.test(csv),"the CSV has a header and one row per item, with fix notes",J([dl&&dl.suggestedFilename(),csv.slice(0,300)]))}
  else await p.screenshot({path:path.join(SH,"v50-punch-pm-390.png"),fullPage:false});
  ok(!d.errs&&!(await p.evaluate(()=>window.__csp||[])).length,w+": no CSP violations");await c.close()}
 {const {c,p,errs}=await pageCSP(L2,390,PRO2);await go(L2,p,"/project/p3",".utabs");
  const d=await p.evaluate(()=>({co:(document.querySelector(".pl50-co")||{}).textContent||"",tab:[...document.querySelectorAll(".utabs a")].map(a=>a.textContent.trim())}));
  ok(/You have 1 punch-list item to fix/.test(d.co)&&d.tab.some(t=>/^Punch list\s*1$/.test(t)),"390 crew: a callout and a badge say demo-pro has 1 item to fix",J(d));
  await go(L2,p,"/project/p3?tab=punch",".utabs");await p.waitForSelector("[data-plfix]",{timeout:20000}).catch(()=>{});
  const b=await p.evaluate(()=>({fix:[...document.querySelectorAll("[data-plfix]")].map(x=>x.dataset.plfix),ok:document.querySelectorAll("[data-plok],[data-pldel],[data-plre]").length,form:!!document.getElementById("pl50f"),you:/Plumber \(you\)/.test(document.body.textContent),sw:document.documentElement.scrollWidth}));
  ok(b.fix.join()==="pl50a"&&b.ok===0&&!b.form&&b.you&&b.sw<=390,"390 crew: only their own item has Mark fixed; no add form, sign-off, reopen or delete",J(b));
  await p.screenshot({path:path.join(SH,"v50-punch-crew-390.png"),fullPage:false});
  await p.click("[data-plfix]");await p.waitForSelector("#pl50nt",{timeout:5000}).catch(()=>{});await p.fill("#pl50nt","Raised the loop to the underside of the counter.");await p.click("#pl50go");
  await p.waitForFunction(()=>!document.querySelector("[data-plfix]"),null,{timeout:10000}).catch(()=>{});
  const s=(await pjS(L2,PRO2)).pl50.find(i=>i.id==="pl50a");ok(s&&s.st==="fixed"&&s.fn==="Raised the loop to the underside of the counter.","390 crew: Mark fixed (with a note) from the dialog saves it",J(s));
  ok(await p.evaluate(()=>/Fixed, waiting on the PM/.test(document.body.textContent)),"390 crew: the row now says it's waiting on the PM");
  ok(!errs.length&&!(await p.evaluate(()=>window.__csp||[])).length,"390 crew: no page errors or CSP violations",J(errs));await c.close()}
 {const {c,p}=await page(L2,1300,OUT2.ck);await go(L2,p,"/project/p3?tab=punch");await p.waitForTimeout(600);
  const d=await p.evaluate(()=>({tab:[...document.querySelectorAll(".utabs a")].some(a=>/Punch list/.test(a.textContent)),pl:!!document.querySelector(".pl50,.pl50-i,#pl50f"),txt:/dishwasher/i.test(document.body.textContent)}));
  ok(!d.tab&&!d.pl&&!d.txt,"a pro who isn't on the crew sees no Punch list tab and none of its items",J(d));await c.close()}

 // --- Estimated taxes
 const et50Due_ok=ds=>ds.every(x=>{const w=new Date(x+"T00:00:00Z").getUTCDay();return w>0&&w<6&&(x.slice(8)==="15"||w===1)});
 {const {c,p,errs}=await pageCSP(L2,1300,PRO2);await go(L2,p,"/office/reports","#taxYear");await p.waitForSelector("#et50 .et50-t",{timeout:20000}).catch(()=>{});
  const d=await p.evaluate(()=>{const y=String(new Date().getFullYear()),e=et50(me(),y),t=v9Tax(me(),y);const b=t.net*.9235,se=b<400?0:Math.min(b,184500)*.124+b*.029,inc=Math.max(0,t.net-se/2)*.12;
   return{y,due:et50Due(y),d27:et50Due("2027"),d28:et50Due("2028"),d29:et50Due("2029"),tot:e.tot,want:Math.max(0,se+inc),sum:e.q.reduce((a,x)=>a+x.tax,0),rows:document.querySelectorAll("#et50 tbody tr").length,r:document.getElementById("et50r").value,
    pos:[...document.querySelectorAll("#app .card")].map(x=>x.id||x.className.split(" ")[1]).join(","),txt:document.getElementById("et50").textContent,lone:typeof et50Card==="function"}});
  ok(new RegExp("^"+d.y+"-04-1[5-7],"+d.y+"-06-1[5-7],"+d.y+"-09-1[5-7],"+(+d.y+1)+"-01-1[5-7]$").test(d.due.join())&&et50Due_ok(d.due),"this year's due dates are Apr 15, Jun 15, Sep 15 and Jan 15 of next year (or the Monday after)",J(d.due));
  ok(d.d27[3]==="2028-01-17"&&d.d28[0]==="2028-04-17"&&d.d29[0]==="2029-04-16"&&d.d29[2]==="2029-09-17","a due date on a Saturday or Sunday moves to Monday",J([d.d27,d.d28,d.d29]));
  ok(d.rows===4&&d.r==="12"&&Math.abs(d.tot-d.want)<0.01&&Math.abs(d.sum-d.tot)<0.01&&d.tot>0,"the card shows four payments; the total is SE tax on 92.35% of net plus 12% income tax, and the quarters add up to it",J(d));
  ok(/taxYear,et50/.test(d.pos)&&/Planning help, not tax advice/.test(d.txt)&&/Direct Pay/.test(d.txt)&&/about \d+%/.test(d.txt),"it sits right after the Tax year card, with the set-aside %, the not-tax-advice note and the IRS link",J(d.pos));
  const href_=await p.getAttribute("#et50 a[href*='irs.gov']","href"),rel=await p.getAttribute("#et50 a[href*='irs.gov']","rel");ok(href_==="https://www.irs.gov/payments/direct-pay"&&/noopener/.test(rel),"the IRS link opens irs.gov safely",J([href_,rel]));
  await p.screenshot({path:path.join(SH,"v50-esttax-1300.png"),fullPage:false,clip:await p.evaluate(()=>{const r=document.getElementById("et50").getBoundingClientRect();return{x:0,y:Math.max(0,r.top-10),width:1300,height:Math.min(900-Math.max(0,r.top-10),r.height+20)}})}).catch(()=>{});
  await p.selectOption("#et50r","22");await p.waitForFunction(()=>document.getElementById("et50r")&&document.getElementById("et50r").value==="22",null,{timeout:5000}).catch(()=>{});
  const d2=await p.evaluate(()=>({tot:et50(me(),String(new Date().getFullYear())).tot,ls:localStorage.getItem("et50r")}));ok(d2.ls==="22"&&d2.tot>d.tot,"picking the 22% bracket raises the estimate and is saved on this device",J([d.tot,d2]));
  await p.reload({waitUntil:"networkidle"});await p.waitForSelector("#et50r",{timeout:20000}).catch(()=>{});ok(await p.$eval("#et50r",s=>s.value).catch(()=>"")==="22","the bracket is still 22% after a reload");
  await p.evaluate(()=>localStorage.removeItem("et50r"));ok(!errs.length&&!(await p.evaluate(()=>window.__csp||[])).length,"no page errors or CSP violations on Reports",J(errs));await c.close()}
 {const {c,p}=await page(L2,390,PRO2);await go(L2,p,"/office/reports","#taxYear");await p.waitForSelector("#et50 .et50-t",{timeout:20000}).catch(()=>{});
  const sw=await p.evaluate(()=>document.documentElement.scrollWidth);ok(sw<=390,"390: the card fits the phone (no sideways scroll)",sw);
  await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";document.getElementById("et50").scrollIntoView({block:"start"})});await p.waitForTimeout(200);await p.screenshot({path:path.join(SH,"v50-esttax-390.png"),fullPage:false});await c.close()}
 // overview alert two weeks before a due date: the browser clock moves to 10 days before a quarter that has tax on it
 {const y=new Date().getFullYear(),c=await br.newContext({viewport:{width:1300,height:900}});const [k,v]=PRO2.split("=");await c.addCookies([{name:k,value:v,url:L2.B}]);const p=await c.newPage();
  await go(L2,p,"/office",".o7-al");const pick=await p.evaluate(y=>{for(const Y of [y,y-1])for(const x of et50(me(),Y).q.slice().reverse())if(x.tax>=1)return{Y,n:x.n,due:x.due};return null},y);
  ok(!!pick,"the demo pro has a quarter with estimated tax on it",J(pick));
  if(pick){const at=t=>new Date(new Date(pick.due+"T12:00:00Z").getTime()+t*864e5);await p.clock.setFixedTime(at(-10));await go(L2,p,"/office",".o7-al");
   const t=await p.evaluate(()=>[...document.querySelectorAll(".o7-al li")].map(x=>x.textContent).find(x=>/Estimated tax/.test(x))||"");
   ok(new RegExp("Estimated tax for Q"+pick.n+" "+pick.Y+" is due [A-Z][a-z]{2} \\d+.*\\(in 10 days\\)\\. About \\$[\\d,.]+ on what you earned").test(t),"the Office overview lists the Q"+pick.n+" payment 10 days out",J([pick,t]));
   await p.clock.setFixedTime(at(20));await go(L2,p,"/office",".o7-al");
   ok(!(await p.evaluate(()=>/Estimated tax for/.test(document.body.textContent))),"no estimated-tax alert when nothing is due in the next 14 days")}
  await c.close()}
 {const {c,p}=await page(L2,1300,OUT2.ck);await go(L2,p,"/office/reports","#taxYear");await p.waitForSelector("#et50 .et50-t",{timeout:20000}).catch(()=>{});
  const t=await p.evaluate(()=>(document.getElementById("et50")||{}).textContent||"");ok(/\$0\.00/.test(t)&&/no profit yet this year/.test(t),"a new pro with no profit sees $0.00 and 'no profit yet'",t.slice(0,300));await c.close()}

 // --- budget: the tab body and the card are on-demand; server-only helpers stay out of the browser bundle
 {const html=(await req(L.port,"GET","/")).body;const files=[...html.matchAll(/\/js\/(a\d+\.[0-9a-f]{10}\.js)/g)].map(m=>m[1]);const js=files.map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");
  const lz=fs.readdirSync(path.join(ROOT,"public/js")).filter(f=>/^lz12\./.test(f)).map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");const logic=fs.readFileSync(path.join(ROOT,"app-logic.js"),"utf8");
  ok(!/function pl50Body/.test(js)&&/function pl50Body/.test(lz)&&!/function et50Card/.test(js)&&/function et50Card/.test(lz),"the Punch list tab body and the Estimated taxes card are in the on-demand chunk");
  ok(/function pl50Get\(\w+,\w+,\w+\)\{return null\}/.test(js)&&/This item is for another trade/.test(logic)&&!/This item is for another trade/.test(js),"punch-list permission checks and action bodies run on the server only");
  const all=js+"\n"+lz;for(const n of ["travSan","lf45Apply","v42Terms","v36StaffUnlink","ap46AddMonth","v38FixNotes","v38JobOrphans","v35Guess","v42Today","v38ApplyZipZone","v42AddDays"])ok((all.match(new RegExp("\\b"+n+"\\b","g"))||[]).length===1&&new RegExp("function "+n+"\\([^)]*\\)\\{return null\\}").test(js)&&new RegExp("function "+n+"\\(").test(logic),n+" is server-only (declared once in the browser copy, never called there)");
  const tot=fs.readdirSync(path.join(ROOT,"public/js")).filter(f=>/^a\d+\./.test(f)).reduce((n,f)=>n+fs.statSync(path.join(ROOT,"public/js",f)).size,0);ok(tot<1120000,"app JS stays under the 1.12 MB budget",tot)}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v50-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
