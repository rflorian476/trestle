// v70 end-to-end. Self-contained. Covers the v70 round (Dec 30 2026, the overnight competitor upgrade):
// - Version 2.53.0-sawyer & SW cache sawyer-v70; app JS (a*.js) stays under the 1.12 MB budget; the new on-demand chunk lz70.*.js
//   is not preloaded by the page
// - Odd Jobs: /odd browse (category chips, distance and price filters, sort), header nav + signed-out phone tab entry, seeded demo
//   listings incl. Manistee, MI; posting (category, description, when incl. weekly, ZIP, flat price or make an offer) through the UI;
//   a helper's offer, the poster's Accept, Message between them, recurring "Mark this visit done", Close; claiming a demo listing;
//   server validation and privacy (other people never see who offered)
// - Booking a priced service from a pro's "Services & starting prices" into an arrival window -> /bookings/<id> status timeline;
//   the pro's On my way / Mark done steps
// - Review filters (star chips, sort, search) on /pro/<id>
// - Smoothness: /find results update while typing (no reload, focus kept), Back restores the scroll position
// - QA v69: SW-151 header at 1001-1279px, SW-152 malformed sawyer_pub69, saved copy expiry + dropped on sign-in, 1000w project hero
//   for 3x phones, offline photo placeholder, no "Showing what was already loaded" when no list is available, hero budget nowrap
// - axe-core WCAG A/AA on /odd, /odd/new, /odd/<id>, /bookings/<id> at 390
// Usage: node test/v70-e2e.js
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v70-"));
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
const J=o=>JSON.stringify(o);

const SERVERS=[];let br=null;
const JH={"Content-Type":"application/json"};
(async()=>{try{
 const L=await startApp();SERVERS.push(L);
 const AXE=fs.readFileSync(require.resolve("axe-core/axe.min.js"),"utf8");
 br=await chromium.launch();
 const axe=async(p,label)=>{await p.waitForTimeout(700);await p.addScriptTag({content:AXE});
  const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:["wcag2a","wcag2aa","wcag21aa"]})).violations.map(x=>x.id+":"+x.nodes.length));
  ok(!v.length,label+": axe-core finds no WCAG A/AA violations",J(v))};
 const signup=async(name,zip)=>{const su=await req(L.port,"POST","/api/signup",JH,J({kind:"customer",password:"v70-correct-horse",data:{name,email:"v70-"+name.split(" ")[0].toLowerCase()+"-"+Date.now()+"@example.com",zip}}));const ck=(String(su.headers["set-cookie"]||"").match(/swsid=[^;]+/)||[])[0];if(!ck)throw new Error("signup failed "+su.body.slice(0,200));return{ck,id:su.json&&su.json.state&&su.json.state.me}};
 const login=async(email)=>{const r=await req(L.port,"POST","/api/login",JH,J({email,password:"sawyer-demo-2026"}));return (String(r.headers["set-cookie"]||"").match(/swsid=[^;]+/)||[])[0]};
 const act=async(ck,name,args)=>{const r=await req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));return{s:r.status,res:(r.json||{}).res||{},state:(r.json||{}).state}};
 const state=async ck=>((await req(L.port,"GET","/api/state",ck?{Cookie:ck}:{})).json||{}).state||{};
 const ctxFor=async(ck,w,extra)=>{const c=await br.newContext(Object.assign({bypassCSP:true,viewport:{width:w,height:w<600?844:900},isMobile:w<600,hasTouch:w<600},extra||{}));if(ck){const [n,v]=ck.split("=");await c.addCookies([{name:n,value:v,url:L.B}])}return c};
 const ready=async p=>{await p.waitForFunction(()=>!!window.X70,null,{timeout:15000})};

 // --- Version, SW cache, budget
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));const sw=await req(L.port,"GET","/sw.js");
  ok(/^2\.(5[3-9]|[6-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports package.json Sawyer version >= 2.53.0-sawyer",J({hz:hz.v,pk:pk.version}));
  ok(sw.status===200&&/const C="sawyer-v(7\d|[8-9]\d)"/.test(sw.body),"service worker cache is sawyer-v70 or later",(sw.body.match(/const C="[^"]*"/)||[""])[0]);
  ok(/bookings\)\(\\\/\|\$\)/.test(sw.body)||/\|bookings\)/.test(sw.body),"SW treats /bookings as a private page");
  const files=fs.readdirSync(path.join(ROOT,"public/js"));const tot=files.filter(f=>/^a\d+\./.test(f)).reduce((n,f)=>n+fs.statSync(path.join(ROOT,"public/js",f)).size,0);
  ok(tot<1120000,"app JS stays under the 1.12 MB budget ("+tot+" bytes)",tot);
  const lz=files.filter(f=>/^lz70\.[0-9a-f]{10}\.js$/.test(f));const html=fs.readFileSync(path.join(ROOT,"public/index.html"),"utf8");
  ok(lz.length===1&&!html.includes(lz[0]),"the v70 chunk is a separate on-demand file, not preloaded by the page",J(lz));
  const al=fs.readFileSync(path.join(ROOT,"app-logic.js"),"utf8");ok(/odd70Post\(o\)/.test(al)&&!files.some(f=>/^a\d+\./.test(f)&&fs.readFileSync(path.join(ROOT,"public/js",f),"utf8").includes("odd70Seed")),"Odd Jobs server rules live in app-logic.js only, not in the browser bundles")}

 // --- Odd Jobs: public data and pages
 const pub=await state(null);
 {const xs=pub.odd70||[];ok(xs.length>=15,"seeded odd jobs ("+xs.length+")",xs.length);
  const man=xs.filter(x=>x.zip==="49660");ok(man.length>=4&&man.some(x=>x.cat==="Dog poop cleanup"&&x.when==="weekly")&&man.some(x=>x.cat==="Trash can cleaning"&&x.when==="biweekly"),"Manistee, MI listings incl. weekly dog poop cleanup and biweekly trash cans ("+man.length+")");
  ok(new Set(xs.map(x=>x.zip)).size>=6,"listings in several cities",[...new Set(xs.map(x=>x.zip))].join(","));
  ok(xs.every(x=>Array.isArray(x.offers)&&x.offers.length===0&&x.helper===null),"signed-out state never carries offers or helpers");
  ok(xs.some(x=>x.nOffers>0),"signed-out cards still get an offer count");
  const h=await req(L.port,"GET","/odd");ok(h.status===200&&/<title>Odd jobs · Sawyer<\/title>/.test(h.body),"GET /odd is a page titled Odd jobs",h.status);
  const d=await req(L.port,"GET","/odd/oj101");ok(d.status===200,"GET /odd/<id> serves the app",d.status);
  const b=await req(L.port,"GET","/bookings");ok(b.status===200&&/noindex/.test(String(b.headers["x-robots-tag"]||"")),"/bookings is private (noindex)",b.headers["x-robots-tag"])}

 // browse UI on a phone (signed out)
 {const c=await ctxFor(null,390);const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(String(e)));
  await p.goto(L.B+"/odd",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector(".x7-card");
  const o=await p.evaluate(()=>({cards:document.querySelectorAll(".x7-card").length,chips:document.querySelectorAll(".x7-chips .x7-chip").length,tab:[...document.querySelectorAll("#mtabs a")].map(a=>a.textContent.trim()),sw:document.documentElement.scrollWidth,h1:document.querySelector("h1").textContent}));
  ok(o.cards>=15&&o.chips>=10,"/odd at 390: "+o.cards+" cards, "+o.chips+" category chips",J(o));
  ok(o.tab.some(t=>/Odd jobs/.test(t)),"signed-out phone tab bar has Odd jobs",J(o.tab));
  ok(o.sw<=390,"/odd at 390: no sideways scroll",o.sw);
  await p.click(".x7-chips a:has-text('Snow shoveling')");await p.waitForTimeout(400);
  const s=await p.evaluate(()=>({u:location.pathname+location.search,cats:[...document.querySelectorAll(".x7-card .x7-cat")].map(e=>e.textContent)}));
  ok(/cat=Snow/.test(s.u)&&s.cats.length>0&&s.cats.every(x=>/Snow shoveling/i.test(x)),"category chip filters to Snow shoveling ("+s.cats.length+")",J(s));
  await p.goto(L.B+"/odd?near=49660",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector(".x7-card");
  await p.selectOption("#x7m","25");await p.waitForTimeout(400);
  const n=await p.evaluate(()=>({u:location.search,h1:document.querySelector("h1").textContent,towns:[...new Set([...document.querySelectorAll(".x7-card .x7-meta span:nth-child(2)")].map(e=>e.textContent.replace(/ ·.*/,"").trim()))],sel:document.activeElement&&document.activeElement.id}));
  ok(/near Manistee, MI/.test(n.h1)&&/mi=25/.test(n.u)&&n.towns.length&&n.towns.every(t=>/Manistee|Ludington/.test(t)),"near Manistee within 25 mi shows only Manistee/Ludington jobs",J(n));
  await p.selectOption("#x7p","offer");await p.waitForTimeout(300);
  const of=await p.evaluate(()=>[...document.querySelectorAll(".x7-card .x7-pr")].map(e=>e.textContent));
  ok(of.length>0&&of.every(t=>t==="Make an offer"),"price filter 'Open to offers' shows only make-an-offer jobs",J(of));
  await axe(p,"/odd browse at 390");ok(!errs.length,"no page errors on /odd",J(errs));await c.close()}
 // desktop header entry
 {const c=await ctxFor(null,1440);const p=await c.newPage();await p.goto(L.B+"/",{waitUntil:"networkidle"});
  const nv=await p.evaluate(()=>[...document.querySelectorAll("#top .mainnav a")].filter(a=>a.offsetParent).map(a=>a.textContent.trim()));
  ok(nv.includes("Odd jobs"),"desktop header nav has Odd jobs",J(nv));
  await p.click("#top .mainnav a:has-text('Odd jobs')");await p.waitForSelector(".x7-card",{timeout:15000});ok(/\/odd$/.test(new URL(p.url()).pathname),"header link opens /odd in the app");await c.close()}

 // --- Odd Jobs: post through the UI, offer, accept, message, recurring visit, close
 const Al=await signup("Alma Kessler","49660"),Bo=await signup("Beau Lindqvist","49660"),Cy=await signup("Cyra Moss","78704");
 let oid=null;
 {const c=await ctxFor(Al.ck,390);const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(String(e)));
  await p.goto(L.B+"/odd/new",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector("#x7post");
  await axe(p,"/odd/new at 390");
  await p.click("#x7go");const e1=await p.textContent("#x7err");ok(/Pick a category/.test(e1),"empty form says what's missing",e1);
  await p.click(".x7-cc:has-text('Dog poop cleanup')");await p.fill("#x7d","Fenced yard, one husky. Scoop and bag it by the side gate.");
  await p.click(".x7-seg label:has-text('Every week')");const dt=new Date(Date.now()+3*864e5).toISOString().slice(0,10);await p.fill("#x7dt",dt);
  ok(await p.evaluate(()=>document.querySelector(".x7-date label").textContent==="First visit"),"weekly asks for the first visit date");
  await p.fill("#x7z","49660");await p.fill("#x7pr","25");
  await p.click("#x7go");await p.waitForURL(/\/odd\/oj/,{timeout:10000});oid=new URL(p.url()).pathname.split("/").pop();
  const st=await state(Al.ck);const x=(st.odd70||[]).find(o=>o.id===oid);
  ok(x&&x.by===st.me&&x.cat==="Dog poop cleanup"&&x.when==="weekly"&&x.date===dt&&x.price===25&&!x.offer&&x.zip==="49660","posted through the UI: weekly dog poop cleanup, $25, Manistee",J(x));
  await p.waitForSelector(".x7-main");const d=await p.evaluate(()=>({h1:document.querySelector("h1").textContent,steps:document.querySelectorAll(".x7-steps li").length,act:document.querySelector(".x7-act").innerText}));
  ok(/Dog poop cleanup in Manistee, MI/.test(d.h1)&&d.steps===3&&/No offers yet/.test(d.act),"detail page: title, 3-step timeline, no offers yet",J(d));
  ok(!errs.length,"no page errors posting",J(errs));await c.close()}
 // validation and privacy on the server
 {const bad=await act(Al.ck,"odd70Post",[{cat:"Snow shoveling",desc:"short",when:"asap",zip:"49660",price:30}]);ok(bad.res.ok===false&&/10\+ characters/.test(bad.res.msg),"server: description too short",bad.res.msg);
  const bp=await act(Al.ck,"odd70Post",[{cat:"Snow shoveling",desc:"Clear the walk after the storm please.",when:"asap",zip:"49660",price:2}]);ok(bp.res.ok===false&&/\$5/.test(bp.res.msg),"server: price under $5 refused",bp.res.msg);
  const bc=await act(Al.ck,"odd70Post",[{cat:"Rocket repair",desc:"Clear the walk after the storm please.",when:"asap",zip:"49660",price:20}]);ok(bc.res.ok===false&&/category/.test(bc.res.msg),"server: unknown category refused",bc.res.msg);
  const ph=await act(Al.ck,"odd70Post",[{cat:"Junk hauling",desc:"Haul an old recliner to the curb.",when:"asap",zip:"49660",offer:true,photo:"/u/"+"a".repeat(32)+".jpg"}]);
  const st=await state(Al.ck);const px=(st.odd70||[]).find(o=>o.id===ph.res.id);ok(ph.res.ok&&px&&px.photo===""&&px.offer===true&&px.price===0,"server: a photo the poster didn't upload is dropped; make-an-offer post saved",J(px&&{photo:px.photo,offer:px.offer}));
  const own=await act(Al.ck,"odd70Claim",[oid,{}]);ok(own.res.ok===false,"can't claim your own post",own.res.msg);
  const un=await req(L.port,"POST","/api/act",JH,J({name:"odd70Post",args:[{}]}));ok(un.status===401,"signed-out post is refused (401)",un.status)}
 // helper offers through the UI
 {const c=await ctxFor(Bo.ck,390);const p=await c.newPage();await p.goto(L.B+"/odd/"+oid,{waitUntil:"networkidle"});await ready(p);await p.waitForSelector("#x7claim");
  const bar=await p.evaluate(()=>{const b=document.querySelector(".x7-bar");return b&&getComputedStyle(b).position});ok(bar==="fixed","phone: sticky action bar on the job page",bar);
  await axe(p,"/odd/<id> (helper view) at 390");
  await p.fill("#x7amt","30");await p.fill("#x7note","I can come Saturday mornings.");await p.click("#x7claim button[type=submit]");
  await p.waitForSelector(".x7-sent",{timeout:8000});ok(/Offer sent: \$30/.test(await p.textContent(".x7-sent")),"helper sees Offer sent: $30");await c.close()}
 {const sc=await state(Cy.ck);const x=(sc.odd70||[]).find(o=>o.id===oid);ok(x&&x.offers.length===0&&x.nOffers===1&&x.helper===null,"a third person sees 1 offer but not who sent it",J(x&&{offers:x.offers,n:x.nOffers}))}
 {const c=await ctxFor(Al.ck,1440);const p=await c.newPage();await p.goto(L.B+"/odd/"+oid,{waitUntil:"networkidle"});await ready(p);await p.waitForSelector(".x7-offers li");
  const li=await p.textContent(".x7-offers li");ok(/Beau/.test(li)&&/\$30/.test(li)&&/Saturday/.test(li),"poster sees Beau's $30 offer with the note",li.replace(/\s+/g," "));
  const mh=await p.getAttribute(".x7-offers a[href^='/msgs/']","href");ok(!!mh,"poster gets a Message button for the helper",mh);
  const ms=await act(Al.ck,"send",[Bo.id,"Gate code is on the fridge note, thanks!"]);ok(ms.res.ok!==false,"poster can message the helper (odd job connects them)",J(ms.res));
  const ms2=await act(Cy.ck,"send",[Al.id,"hi"]);ok(ms2.res.ok===false,"a stranger still can't message the poster",ms2.res.msg);
  await p.click("[data-x7acc]");await p.waitForSelector(".x7-helper",{timeout:8000});
  let st=await state(Al.ck);let x=st.odd70.find(o=>o.id===oid);ok(x.status==="assigned"&&x.helper===Bo.id&&x.agreed===30,"Accept: Beau is the helper at $30",J({s:x.status,a:x.agreed}));
  const bn=await state(Bo.ck);ok((bn.notifs||[]).some(n=>/accepted your \$30/.test(n.text)),"helper is notified of the accept");
  await p.click("#x7done");await p.waitForTimeout(700);st=await state(Al.ck);x=st.odd70.find(o=>o.id===oid);
  const exp=new Date(new Date(x.visits.length&&new Date(Date.now()+3*864e5).toISOString().slice(0,10)+"T12:00").getTime()+7*864e5).toISOString().slice(0,10);
  ok(x.status==="assigned"&&x.visits.length===1&&x.date===exp,"weekly job: Mark this visit done logs visit 1 and moves the next visit a week out",J({s:x.status,v:x.visits.length,date:x.date,exp}));
  p.once("dialog",d=>d.accept());await p.click("#x7end");await p.waitForTimeout(700);st=await state(Al.ck);x=st.odd70.find(o=>o.id===oid);
  ok(x.status==="done","ending the recurring job closes it as done",x.status);
  await p.screenshot({path:path.join(os.tmpdir(),"v70-odd-done-1440.png")});await c.close()}
 // claiming a seeded demo listing is accepted right away
 {const seed=pub.odd70.find(x=>x.zip==="49660"&&!x.offer&&x.status==="open");const r=await act(Bo.ck,"odd70Claim",[seed.id,{}]);
  const st=await state(Bo.ck);const x=st.odd70.find(o=>o.id===seed.id);ok(r.res.ok&&x.status==="assigned"&&x.helper===Bo.id&&x.agreed===seed.price,"claiming a demo listing at its price is accepted right away",J(r.res));
  const again=await act(Cy.ck,"odd70Claim",[seed.id,{}]);ok(again.res.ok===false&&/already has/.test(again.res.msg),"a taken job can't be claimed again",again.res.msg);
  const acc=await act(Cy.ck,"odd70Accept",[oid,"x"]);ok(acc.res.ok===false,"only the poster can accept offers",acc.res.msg)}

 // --- Booking a priced service
 let bid=null;
 {const c=await ctxFor(Cy.ck,390);const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(String(e)));
  await p.goto(L.B+"/pro/c1",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector("#prices .x7-bk");
  const nb=await p.evaluate(()=>document.querySelectorAll("#prices .x7-bk").length);ok(nb>=5,"Book buttons on the pro's priced services ("+nb+")",nb);
  await p.click("#prices .x7-bk[aria-label='Book Drain cleaning']");await p.waitForSelector("#modal .x7-svc");
  ok(await p.evaluate(()=>document.querySelector('input[name=x7svc]:checked').value==="Drain cleaning"),"the sheet opens on the service you tapped");
  await p.click("#modal .cs12-t:not([disabled])");const sum=await p.textContent(".x7-sum");ok(/Drain cleaning/.test(sum)&&/arrival/.test(sum)&&/From \$189/.test(sum),"summary: service, arrival window, from-price",sum.replace(/\s+/g," "));
  await p.click("#x7bgo");await p.waitForURL(/\/bookings\/cs/,{timeout:10000});bid=new URL(p.url()).pathname.split("/").pop();await p.waitForSelector(".x7-steps");
  const t=await p.evaluate(()=>({h1:document.querySelector("h1").textContent,done:document.querySelectorAll(".x7-steps li.done").length,cur:(document.querySelector(".x7-steps li[aria-current]")||{}).textContent}));
  ok(t.h1==="Drain cleaning"&&t.done===2&&/Confirmed/.test(t.cur),"booking lands on its timeline: Requested and Confirmed reached, Confirmed is the current step (demo pro)",J(t));
  const st=await state(Cy.ck);const x=(st.consults||[]).find(c=>c.id===bid);ok(x&&x.svc==="Drain cleaning"&&x.price===189&&x.status==="confirmed","booking stored with service and from-price",J(x&&{svc:x.svc,price:x.price,status:x.status}));
  await axe(p,"/bookings/<id> at 390");
  await p.goto(L.B+"/bookings",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector(".x7-bkl");ok(/Drain cleaning/.test(await p.textContent(".x7-bkls")),"/bookings lists it under Upcoming");
  ok(!errs.length,"no page errors booking",J(errs));await c.close()}
 {const ck=await login("demo-pro@sawyer.test");const pv=await state(Cy.ck);const pub2=await state(null);const px=(pub2.consults||[]).find(c=>c.id===bid);
  ok(px&&!px.svc&&!px.note&&!px.cu,"others see only that the slot is taken, not what was booked or by whom",J(px));
  const w=await act(ck,"consultSet",[bid,"onway"]);const d=await act(ck,"consultSet",[bid,"done"]);const st=await state(Cy.ck);const x=st.consults.find(c=>c.id===bid);
  ok(w.res.ok&&d.res.ok&&x.status==="done"&&x.step70==="done"&&(st.notifs||[]).some(n=>/on the way/.test(n.text)),"pro: On my way, then Mark done; customer notified",J({w:w.res,d:d.res,s:x.status}));
  const no=await act(Cy.ck,"consultSet",[bid,"done"]);ok(no.res.ok===false,"the customer can't mark the pro's job done")}

 // --- Review filters
 {const c=await ctxFor(null,1440);const p=await c.newPage();await p.goto(L.B+"/pro/c1",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector(".x7-rt");
  const all=await p.evaluate(()=>document.querySelectorAll(".px-revs article.review:not([hidden])").length);
  await p.click("[data-x7rf='4']");const four=await p.evaluate(()=>[...document.querySelectorAll(".px-revs article.review:not([hidden]) .stars")].map(s=>s.getAttribute("aria-label")));
  ok(all>=3&&four.length>=1&&four.every(s=>/^4/.test(s)),"review filter '4 stars' shows only 4-star reviews",J({all,four}));
  await p.click("[data-x7rf='all']");await p.fill("#x7rq","driveway");await p.waitForTimeout(400);
  const q=await p.evaluate(()=>[...document.querySelectorAll(".px-revs article.review:not([hidden])")].map(a=>a.textContent.toLowerCase().includes("driveway")));
  ok(q.length>=1&&q.length<all&&q.every(Boolean),"review search narrows to matching reviews",J(q));
  await p.fill("#x7rq","");await p.selectOption("#x7rs","lo");await p.waitForTimeout(300);
  const lo=await p.evaluate(()=>[...document.querySelectorAll(".px-revs article.review:not([hidden]) .stars")].map(s=>parseFloat(s.getAttribute("aria-label"))));
  ok(lo.length===all&&lo.every((v,i)=>!i||lo[i-1]<=v),"sort Lowest rated orders the reviews",J(lo));await c.close()}

 // --- Smoothness: live /find search, Back keeps your place
 {const c=await ctxFor(null,1440);const p=await c.newPage();await p.goto(L.B+"/find",{waitUntil:"networkidle"});await ready(p);
  const n0=await p.evaluate(()=>document.querySelectorAll("#app .progrid > *").length);
  await p.click("#fq");await p.keyboard.type("water",{delay:40});await p.waitForTimeout(900);
  const o=await p.evaluate(()=>({u:location.search,n:document.querySelectorAll("#app .progrid > *").length,f:document.activeElement&&document.activeElement.id,v:document.getElementById("fq").value,nav:performance.getEntriesByType("navigation").length}));
  ok(/q=water/.test(o.u)&&o.n>0&&o.n<n0&&o.f==="fq"&&o.v==="water","typing 'water' filters /find in place ("+n0+" -> "+o.n+"), focus stays in the box",J(o));
  await p.goto(L.B+"/find",{waitUntil:"networkidle"});await ready(p);await p.evaluate(()=>scrollTo(0,1400));await p.waitForTimeout(300);
  const y0=await p.evaluate(()=>scrollY);const link=await p.evaluateHandle(()=>[...document.querySelectorAll("#app .progrid .pc-link")].find(a=>a.getBoundingClientRect().top>0));
  await link.asElement().click();await p.waitForFunction(()=>location.pathname.startsWith("/pro/"),null,{timeout:8000});await p.waitForTimeout(500);
  await p.goBack();await p.waitForFunction(()=>location.pathname==="/find",null,{timeout:8000});await p.waitForTimeout(700);
  const y1=await p.evaluate(()=>scrollY);ok(y0>1000&&Math.abs(y1-y0)<80,"Back to /find returns to the same scroll position ("+y0+" -> "+y1+")",J({y0,y1}));await c.close()}

 // --- QA v69 SW-151: header at 1001-1279px
 for(const w of [1024,1080,1100,1279,1280]){const c=await ctxFor(null,w);const p=await c.newPage();await p.goto(L.B+"/find",{waitUntil:"networkidle"});
  const o=await p.evaluate(()=>{const j=[...document.querySelectorAll("#top a")].find(a=>/Join as a pro/.test(a.textContent)&&a.offsetParent);const m=document.getElementById("menuBtn");return{sw:document.documentElement.scrollWidth,jr:j?Math.round(j.getBoundingClientRect().right):null,menu:!!(m&&m.offsetParent),links:[...document.querySelectorAll("#top .mainnav a")].filter(a=>a.offsetParent).length}});
  ok(o.sw<=w&&o.jr!==null&&o.jr<=w,"SW-151 "+w+"px: Join as a pro fully visible, no sideways scroll",J(o));
  ok(w<1280?o.menu&&o.links===5:!o.menu&&o.links===8,"SW-151 "+w+"px: "+(w<1280?"Menu button plus 5 nav links":"all 8 nav links"),J(o));
  if(w===1100){await p.click("#menuBtn");await p.waitForTimeout(300);const mm=await p.evaluate(()=>{const m=document.getElementById("mmenu63");return m&&m.offsetParent?[...m.querySelectorAll("a")].map(a=>a.textContent.trim()):null});ok(mm&&mm.includes("Photo quote")&&mm.includes("For pros")&&mm.includes("Travel work"),"SW-151 1100px: the hidden links are in the Menu",J(mm))}
  await c.close()}

 // --- signed-in pro header (Odd jobs link + Office) fits 1280-1440px; review filter chips don't widen /pro/c1 at 320/390
 {const ck=await login("demo-pro@sawyer.test");for(const w of [1280,1300,1366,1440]){const c=await ctxFor(ck,w);const p=await c.newPage();await p.goto(L.B+"/find",{waitUntil:"networkidle"});await p.waitForTimeout(600);
  const o=await p.evaluate(()=>{const t=document.querySelector("#top .topact");return{sw:document.documentElement.scrollWidth,tr:t?Math.round(t.getBoundingClientRect().right):null,office:!!document.querySelector('#top .mainnav a[href*="office"]'),odd:[...document.querySelectorAll("#top .mainnav a")].some(a=>a.offsetParent&&/Odd jobs/.test(a.textContent))}});
  ok(o.sw<=w&&o.tr!==null&&o.tr<=w&&o.office&&o.odd,"signed-in pro "+w+"px: header with Odd jobs and Office fits, no sideways scroll",J(o));await c.close()}}
 for(const w of [320,390]){const c=await ctxFor(null,w);const p=await c.newPage();await p.goto(L.B+"/pro/c1",{waitUntil:"networkidle"});for(let i=0;i<30;i++){if(await p.evaluate(()=>!!document.querySelector("#app .x7-rchips")))break;await p.waitForTimeout(200)}
  const o=await p.evaluate(()=>({chips:!!document.querySelector("#app .x7-rchips"),sw:document.documentElement.scrollWidth,pm:Math.round((document.querySelector(".pmain")||{getBoundingClientRect:()=>({width:0})}).getBoundingClientRect().width)}));
  ok(o.chips&&o.sw<=w&&o.pm<=w,"/pro/c1 "+w+"px: review filter chips stay inside the page (no wider profile column)",J(o));await c.close()}

 // --- QA v69 SW-152 + saved copy rules
 {const c=await ctxFor(null,390);const p=await c.newPage();await p.goto(L.B+"/find",{waitUntil:"networkidle"});
  const r=await p.evaluate(()=>{const out={};const good=localStorage.getItem("sawyer_pub69");out.saved=!!good&&!!JSON.parse(good)._t70;
   for(const v of ['{"users":"bad"}','{"users":[null]}','{"users":[{}]}','{"users":[{"id":"c1","role":"contractor"}],"jobs":"x"}']){localStorage.setItem("sawyer_pub69",v);out[v]=[__pub69Get(),localStorage.getItem("sawyer_pub69")]}
   const o=JSON.parse(good);o._t70=Date.now()-8*864e5;localStorage.setItem("sawyer_pub69",JSON.stringify(o));out.old=[__pub69Get()===null,localStorage.getItem("sawyer_pub69")];
   localStorage.setItem("sawyer_pub69",good);out.ok=!!__pub69Get();return out});
  ok(r.saved,"the saved public state carries its save time (_t70)");
  ok(['{"users":"bad"}','{"users":[null]}','{"users":[{}]}','{"users":[{"id":"c1","role":"contractor"}],"jobs":"x"}'].every(k=>r[k][0]===null&&r[k][1]===null),"SW-152: malformed saved copies are rejected and removed",J(r));
  ok(r.old[0]&&r.old[1]===null&&r.ok,"a saved copy older than 7 days is discarded; a fresh one is used",J({old:r.old,ok:r.ok}));
  await p.evaluate(()=>navigator.serviceWorker&&navigator.serviceWorker.ready);for(let i=0;i<40;i++){if(await p.evaluate(()=>!!navigator.serviceWorker.controller))break;await p.waitForTimeout(150)}await p.waitForTimeout(800);
  const errs=[];p.on("pageerror",e=>errs.push(String(e)));
  await p.evaluate(()=>localStorage.setItem("sawyer_pub69",'{"users":[null]}'));await c.setOffline(true);await p.reload({waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(2500);
  const o=await p.evaluate(()=>({t:document.querySelector("#app").innerText,bar:(document.getElementById("off56b")||{}).textContent||"",path:location.pathname}));
  ok(/needs a connection/.test(o.t)&&o.path==="/find"&&!errs.length,"SW-152: offline /find with a malformed copy says 'This list needs a connection', no errors",J({bar:o.bar,errs}));
  ok(o.bar&&!/Showing what was already loaded/.test(o.bar),"no 'Showing what was already loaded' bar when no list is available",o.bar);
  await c.setOffline(false);await c.close()}
 {const c=await ctxFor(null,390);const p=await c.newPage();await p.goto(L.B+"/find",{waitUntil:"networkidle"});const before=await p.evaluate(()=>!!localStorage.getItem("sawyer_pub69"));
  await p.evaluate(()=>__xhr("POST","/api/login",{email:"demo-homeowner@sawyer.test",password:"sawyer-demo-2026"}).then(r=>__applyState(r.state)));
  const after=await p.evaluate(()=>localStorage.getItem("sawyer_pub69"));ok(before&&after===null,"the saved public copy is dropped on sign-in",J({before,after}));
  const t0=Date.now();await p.evaluate(()=>A.logout());await p.waitForTimeout(2500);const so=await p.evaluate(()=>{const v=localStorage.getItem("sawyer_pub69");if(!v)return null;const o=JSON.parse(v);return{me:o.me||null,t:o._t70}});ok(so===null||(!so.me&&so.t>=t0),"after sign-out nothing from before is kept (only a fresh public copy may be saved by the next page load)",J(so));await c.close()}

 // --- QA v69 polish: 1000w project hero for 3x phones; offline photo placeholder; hero budget stays together
 {const c=await ctxFor(null,390,{deviceScaleFactor:3});const p=await c.newPage();await p.goto(L.B+"/project/p1",{waitUntil:"networkidle"});
  const o=await p.evaluate(()=>{const i=document.querySelector(".upj-art img");const b=document.querySelector(".upj-in .nw70");const r=b&&b.getClientRects();return{src:i.currentSrc,set:i.getAttribute("srcset"),lines:r?r.length:0}});
  ok(/x-concrete-lg\.webp/.test(o.src)&&/1000w/.test(o.set),"390px at 3x loads the 1000w hero (not 1280w)",J(o));ok(o.lines===1,"p1 phone hero: dollar icon and budget on one line",o.lines);await c.close()}
 {const c=await ctxFor(null,412,{deviceScaleFactor:2.625});const p=await c.newPage();await p.goto(L.B+"/project/p1",{waitUntil:"networkidle"});
  const s=await p.evaluate(()=>document.querySelector(".upj-art img").currentSrc);ok(/-lg\.webp/.test(s),"412px at 2.625x loads the 1000w hero",s);await c.close()}
 {const c=await ctxFor(null,390);const p=await c.newPage();await p.route(/t-hvac/,r=>r.abort());await p.goto(L.B+"/find",{waitUntil:"networkidle"});await p.waitForTimeout(500);
  const o=await p.evaluate(()=>[...document.querySelectorAll("#app img")].filter(i=>/t-hvac/.test(i.getAttribute("src")||"")||i.dataset.x70).map(i=>({ph:/^data:image\/svg/.test(i.currentSrc||i.src),w:i.naturalWidth})));
  ok(o.length>0&&o.every(x=>x.ph&&x.w>0),"a photo that can't load shows a placeholder instead of a broken image",J(o));await c.close()}
}catch(e){ok(false,"suite crashed: "+(e&&e.stack||e))}
 finally{try{if(br)await br.close()}catch(e){}for(const s of SERVERS)await stopApp(s);console.log(failed?"\n"+failed+" FAILED":"\nALL PASS");process.exit(failed?1:0)}})();
