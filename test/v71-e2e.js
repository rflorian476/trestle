// v71 end-to-end. Self-contained. Privacy, SW-153 to SW-156, QA polish, Odd Jobs search and repost.
// Usage: node test/v71-e2e.js
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v71-"));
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
 const signup=async(name,zip)=>{const su=await req(L.port,"POST","/api/signup",JH,J({kind:"customer",password:"v71-correct-horse",data:{name,email:"v71-"+name.split(" ")[0].toLowerCase()+"-"+Date.now()+"@example.com",zip}}));const ck=(String(su.headers["set-cookie"]||"").match(/swsid=[^;]+/)||[])[0];if(!ck)throw new Error("signup failed "+su.body.slice(0,200));return{ck,id:su.json&&su.json.state&&su.json.state.me}};
 const login=async(email)=>{const r=await req(L.port,"POST","/api/login",JH,J({email,password:"sawyer-demo-2026"}));return (String(r.headers["set-cookie"]||"").match(/swsid=[^;]+/)||[])[0]};
 const act=async(ck,name,args)=>{const r=await req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));return{s:r.status,res:(r.json||{}).res||{},state:(r.json||{}).state}};
 const state=async ck=>((await req(L.port,"GET","/api/state",ck?{Cookie:ck}:{})).json||{}).state||{};
 const ctxFor=async(ck,w,extra)=>{const c=await br.newContext(Object.assign({bypassCSP:true,viewport:{width:w,height:w<600?844:900},isMobile:w<600,hasTouch:w<600},extra||{}));if(ck){const [n,v]=ck.split("=");await c.addCookies([{name:n,value:v,url:L.B}])}return c};
 const ready=async p=>{await p.waitForFunction(()=>!!window.X70,null,{timeout:15000})};


 // --- Version
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));const sw=await req(L.port,"GET","/sw.js");
  ok(hz.v==="2.54.0-sawyer"&&pk.version==="2.54.0","healthz and package.json report 2.54.0",J({hz:hz.v,pk:pk.version}));
  ok(/const C="sawyer-v71"/.test(sw.body),"service worker cache is sawyer-v71");
  const files=fs.readdirSync(path.join(ROOT,"public/js"));const tot=files.filter(f=>/^a\d+\./.test(f)).reduce((n,f)=>n+fs.statSync(path.join(ROOT,"public/js",f)).size,0);
  ok(tot<1120000,"app JS stays under the 1.12 MB budget ("+tot+" bytes)",tot)}

 const A1=await signup("Alvyna Privateperson","49660"),B1=await signup("Bertram Helperperson","49431"),C1=await signup("Clement Unrelated","78704");
 const post=async(u,extra)=>act(u.ck,"odd70Post",[Object.assign({cat:"Yard cleanup",desc:"Clear the side yard and bag the branches.",when:"asap",zip:"49431",price:"35"},extra||{})]);
 const find=(st,id)=>(st.odd70||[]).find(x=>x.id===id);
 const del=async u=>req(L.port,"POST","/api/account/delete",Object.assign({Cookie:u.ck},JH),J({confirm:"DELETE"}));
 const errs=[];
 const page=async(ck,w,p,extra)=>{const c=await ctxFor(ck,w,extra);const pg=await c.newPage();pg.setDefaultTimeout(15000);pg.on("pageerror",e=>errs.push(p+": "+e));await pg.goto(L.B+p,{waitUntil:"networkidle"});return{c,p:pg}};

 // --- Privacy
 const job=(await post(A1)).res.id;
 {const pu=await state(null),s=J(pu);
  ok(!/Alvyna|Bertram|Clement/.test(s),"public state does not expose real customers' names");
  const us=pu.users.filter(u=>[A1.id,B1.id,C1.id].includes(u.id));
  ok(us.length===3&&us.every(u=>!u.zip&&["A neighbor","Project manager"].includes(u.name)&&!u.bio&&!u.photo&&!u.biz),"public customer records contain only anonymous fields",J(us));
  ok(pu.users.some(u=>u.id==="u1"&&u.demo&&u.name&&u.zip)&&pu.users.some(u=>u.id==="c1"&&u.biz),"demo customers and public pro profiles remain");
  const own=(await state(A1.ck)).users.find(u=>u.id===A1.id);ok(own.name==="Alvyna Privateperson"&&own.zip==="49660","the customer still sees their own name and ZIP");
  const un=(await state(C1.ck)).users.find(u=>u.id===A1.id);ok(un&&un.name==="A neighbor"&&!un.zip,"an unrelated signed-in customer does not see those details",J(un));
 }

 // --- SW-154
 {const bads=["-5","1e9","4.5","abc","","$40"," 40","40 ","+40",[40],true,4.5,-5];
  let all=true,detail=[];
  for(const v of bads){const r=await post(A1,{price:v});if(r.res.ok!==false){all=false;detail.push(v)}}
  ok(all,"SW-154 server: posting rejects prices that are not whole dollars",J(detail));
  all=true;detail=[];
  for(const v of bads.concat([null])){const r=await act(B1.ck,"odd70Claim",[job,{amt:v}]);if(r.res.ok!==false){all=false;detail.push(v)}}
  ok(all&&find(await state(A1.ck),job).offers.length===0,"SW-154 server: offers reject invalid prices and save nothing",J(detail));
  const oo=await post(A1,{offer:true,price:0});ok(oo.res.ok,"make-an-offer posts still need no price",J(oo.res));await act(A1.ck,"odd70End",[oo.res.id]);

  const {c,p}=await page(A1.ck,390,"/odd/new");await ready(p);await p.waitForSelector("#x7post");
  await p.click(".x7-cc:has-text('Yard cleanup')");await p.fill("#x7d","Clear the side yard and bag the branches.");await p.fill("#x7z","49660");
  const before=(await state(A1.ck)).odd70.filter(x=>x.by===A1.id).length;
  for(const v of ["-5","1e9","4.5","0","99999"]){await p.fill("#x7pr",v);await p.click("#x7go");await p.waitForTimeout(150);
   const e=await p.textContent("#x7err");ok(/whole dollars|at least \$5|\$5 to \$5,000/.test(e)&&await p.inputValue("#x7pr")===v,"SW-154 posting form rejects "+v+" and keeps what was typed",e)}
  ok((await state(A1.ck)).odd70.filter(x=>x.by===A1.id).length===before,"SW-154: invalid form prices create no posts");
  await p.fill("#x7pr","40");await p.click("#x7go");await p.waitForURL(/\/odd\/oj/);ok(true,"valid whole-dollar price posts through the form");await c.close()}
 {const {c,p}=await page(B1.ck,390,"/odd/"+job);await ready(p);await p.waitForSelector("#x7amt");
  ok(/Posted by A neighbor/.test(await p.textContent(".x7-main")),"odd-job detail shows an anonymous poster to unrelated viewers");
  for(const v of ["-5","1e9","4.5",""]){await p.fill("#x7amt",v);await p.click("#x7claim button[type=submit]");await p.waitForTimeout(120);
   const e=await p.textContent("#x7amterr");ok(/whole dollars/.test(e),"SW-154 offer form rejects "+J(v),e)}
  ok(find(await state(A1.ck),job).offers.length===0,"SW-154: invalid offer form creates no offers");
  await p.fill("#x7amt","30");await p.click("#x7claim button[type=submit]");await p.waitForSelector(".x7-sent");
  const x=find(await state(A1.ck),job);ok(x.offers.length===1&&x.offers[0].amt===30,"valid offer is saved",J(x.offers));
  ok((await state(A1.ck)).users.find(u=>u.id===B1.id).name==="Bertram Helperperson","the poster can see who made an offer");await c.close()}

 // --- Booking: SW-153 and location
 {const c=await ctxFor(A1.ck,390);const p=await c.newPage();p.on("pageerror",e=>errs.push(String(e)));
  await p.goto(L.B+"/pro/c1",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector("#prices .x7-bk");
  await p.click("#prices .x7-bk[aria-label='Book Drain cleaning']");await p.waitForSelector("#modal .x7-svc");await p.click("#modal .cs12-t:not([disabled])");
  await p.click("#x7bgo");await p.waitForURL(/\/bookings\/cs/);await p.waitForSelector("[data-x7ics]");
  const facts=await p.textContent(".x7-facts");ok(/Manistee, MI 49660 · on site/.test(facts)&&!/Austin/.test(facts),"booking Where shows the customer's job location",facts);
  const x=(await state(A1.ck)).consults.find(c=>c.svc==="Drain cleaning");ok(x&&x.zip==="49660","booking stores the customer's ZIP",J(x));
  let dl=p.waitForEvent("download");await p.click("[data-x7ics]");let d=await dl;let ics=fs.readFileSync(await d.path(),"utf8");
  ok(/SUMMARY:Drain cleaning with Bluebonnet Plumbing & Drain\r\n/.test(ics),"SW-153: service calendar event names the service and pro",ics);
  const slots=await p.evaluate(()=>{const out=[];for(const s of cs12Slots(U("c1")))for(const t of s.times)if(t.free)out.push({date:s.date,time:t.t});return out});
  let cr=null;for(const s of slots){cr=await act(A1.ck,"consultBook",["c1",Object.assign({mode:"onsite",note:""},s)]);if(cr.res.ok)break}
  ok(cr&&cr.res.ok,"a free consult can still be booked",J(cr&&cr.res));
  if(cr&&cr.res.ok){const cx=(await state(A1.ck)).consults.find(c=>c.id===cr.res.id);ok(cx&&cx.zip==="49660","consult also stores the customer's ZIP");
   await p.reload({waitUntil:"networkidle"});await ready(p);dl=p.waitForEvent("download");await p.evaluate(id=>cs12Ics(DB.consults.find(c=>c.id===id)),cr.res.id);d=await dl;ics=fs.readFileSync(await d.path(),"utf8");
   ok(/SUMMARY:On-site estimate with Bluebonnet Plumbing & Drain/.test(ics),"free consult calendar event keeps its estimate title",ics)}
  const pro=await login("demo-pro@sawyer.test");const ps=await state(pro);ok(ps.users.find(u=>u.id===A1.id).name==="Alvyna Privateperson","the booked pro sees the customer's details");
  await c.close()}

 // --- SW-155 and review borders
 for(const w of [390,1440]){const c=await ctxFor(null,w);const p=await c.newPage();await p.goto(L.B+"/pro/c1",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector("#x7rs");
  const order=()=>p.evaluate(()=>[...document.querySelectorAll(".px-revs article.review")].map(a=>+a.dataset.x7i));
  const orig=await order();let good=true;const seen=[];
  for(const s of ["lo","hi","new","lo","new","hi","lo"]){await p.selectOption("#x7rs",s);const o=await p.evaluate(()=>[...document.querySelectorAll(".px-revs article.review")].map(a=>({i:+a.dataset.x7i,s:+a.dataset.x7s})));
   const ex=o.slice().sort((a,b)=>s==="hi"?b.s-a.s||a.i-b.i:s==="lo"?a.s-b.s||a.i-b.i:a.i-b.i);
   seen.push(o.map(a=>a.i));if(J(o.map(a=>a.i))!==J(ex.map(a=>a.i)))good=false}
  ok(good&&orig.length>=3,"SW-155 "+w+"px: review Sort works on every change",J(seen));
  const borders=await p.evaluate(()=>["#x7rs","#x7rq"].map(s=>{const c=getComputedStyle(document.querySelector(s));return c.borderTopStyle+" "+parseFloat(c.borderTopWidth)}));
  ok(borders.every(b=>b.startsWith("solid")&&parseFloat(b.split(" ")[1])>=1),w+"px: review Sort and Search have visible borders",J(borders));await c.close()}

 // --- Polish
 for(const w of [320,390,1024,1440]){const c=await ctxFor(null,w);const p=await c.newPage();await p.goto(L.B+"/find",{waitUntil:"networkidle"});await p.evaluate(()=>document.fonts.ready);
  const o=await p.evaluate(()=>{const i=document.getElementById("fq"),s=getComputedStyle(i),ph=getComputedStyle(i,"::placeholder"),cv=document.createElement("canvas").getContext("2d");cv.font=ph.fontSize+" "+s.fontFamily;return{w:i.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight),t:cv.measureText(i.placeholder).width,over:document.documentElement.scrollWidth-innerWidth}});
  ok(o.t<=o.w&&o.over<=0,"/find "+w+"px: What placeholder fits",J(o));await c.close()}
 {const c=await ctxFor(null,1440);const p=await c.newPage();await p.setViewportSize({width:1440,height:1100});
  await p.addInitScript(()=>{window.__cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls+=e.value}).observe({type:"layout-shift",buffered:true})});
  await p.route("**/js/lz70.*.js",async r=>{await new Promise(z=>setTimeout(z,400));await r.continue()});
  await p.goto(L.B+"/odd/oj101",{waitUntil:"networkidle"});await p.waitForSelector(".x7-dh");await p.waitForTimeout(500);
  const cls=await p.evaluate(()=>window.__cls);ok(cls<0.01,"/odd/oj101 at 1440: layout shift stays below 0.01 ("+cls.toFixed(4)+")",cls);
  const ic=await p.evaluate(()=>({svg:document.querySelector(".x7-dh .x7-ic").innerHTML,paw:IP.paw71,sparkle:IP.sparkle}));
  ok(ic.paw&&(ic.svg.match(/<ellipse/g)||[]).length===5,"Dog poop cleanup shows a paw icon",J(ic));await c.close()}
 {const c=await ctxFor(null,390,{deviceScaleFactor:3});const p=await c.newPage();await p.goto(L.B+"/project/p3",{waitUntil:"networkidle"});
  await p.waitForSelector(".upj-art img");const o=await p.evaluate(()=>{const i=document.querySelector(".upj-art img");return{src:i.currentSrc,set:i.srcset}});
  ok(/t-remodel-lg\.webp$/.test(o.src)&&/t-remodel-lg\.webp 1000w/.test(o.set),"p3 at 390px and 3x loads the 1000w hero",J(o));await c.close()}

 // --- Odd Jobs search
 {const {c,p}=await page(null,390,"/odd");await ready(p);await p.waitForSelector("#x71q");
  await p.click("#x71q");await p.keyboard.type("driveway",{delay:20});await p.waitForTimeout(400);
  const o=await p.evaluate(()=>({n:document.querySelectorAll(".x7-card").length,t:[...document.querySelectorAll(".x7-card")].map(a=>a.innerText.toLowerCase()),f:document.activeElement.id,u:location.search}));
  ok(o.n>=2&&o.n<18&&o.t.every(t=>t.includes("driveway"))&&o.f==="x71q"&&/q=driveway/.test(o.u),"Odd Jobs search filters as you type and keeps focus",J(o));
  await p.selectOption("#x7s","price");await p.waitForTimeout(300);ok(await p.inputValue("#x71q")==="driveway","Odd Jobs search stays when another filter changes");
  await p.fill("#x71q","zzzzqqq");await p.waitForTimeout(300);ok(/No odd jobs match/.test(await p.textContent(".x7-res")),"Odd Jobs search shows an empty state");
  await p.fill("#x71q","");await p.waitForTimeout(300);const expected=(await state(null)).odd70.length;ok(await p.locator(".x7-card").count()===expected,"clearing Odd Jobs search restores all listings");await c.close()}

 // --- Repost
 {const {c,p}=await page(A1.ck,1440,"/odd/"+job);await ready(p);await p.click("#x71again");await p.waitForURL(/\/odd\/new/);await p.waitForSelector("#x7d");
  const o=await p.evaluate(()=>({cat:(document.querySelector("#x7post input[name=cat]:checked")||{}).value,d:document.getElementById("x7d").value,z:document.getElementById("x7z").value,p:document.getElementById("x7pr").value}));
  ok(o.cat==="Yard cleanup"&&o.d==="Clear the side yard and bag the branches."&&o.z==="49431"&&o.p==="35","Post this job again opens a prefilled draft",J(o));await c.close()}

 // --- Closed jobs
 {const done=(await post(A1,{when:"asap",price:35})).res.id;
  const f=await act(C1.ck,"odd70Claim",[done,{}]);ok(f.res.ok,"direct claim still works",J(f.res));
  const x=find(await state(A1.ck),done);await act(A1.ck,"odd70Accept",[done,x.offers[0].id]);
  const dn=await act(A1.ck,"odd70Done",[done]);ok(dn.res.ok,"job marked done",J(dn.res));
  const cancel=(await post(A1)).res.id;await act(A1.ck,"odd70End",[cancel]);
  for(const [label,ck] of [["public",null],["unrelated",B1.ck]]){const st=await state(ck);ok(!find(st,done)&&!find(st,cancel),"closed and canceled odd jobs are hidden from "+label+" state")}
  ok(!!find(await state(A1.ck),done)&&!!find(await state(A1.ck),cancel)&&!!find(await state(C1.ck),done),"poster and helper keep closed odd jobs in their history");}

 // --- SW-156
 {const D=await signup("Dalia Leaving","49660");
  const assigned=(await post(A1,{price:35})).res.id;
  await act(D.ck,"odd70Claim",[assigned,{}]);let x=find(await state(A1.ck),assigned);
  await act(A1.ck,"odd70Accept",[assigned,x.offers.find(f=>f.uid===D.id).id]);
  const pending=(await post(A1,{offer:true})).res.id;await act(D.ck,"odd70Claim",[pending,{amt:20,note:"Private note"}]);
  const demo=await act(D.ck,"odd70Claim",["oj101",{}]);ok(demo.res.ok,"account claims a demo odd job");
  const ownOpen=(await post(D)).res.id,ownAssigned=(await post(D)).res.id;
  await act(C1.ck,"odd70Claim",[ownAssigned,{}]);x=find(await state(D.ck),ownAssigned);await act(D.ck,"odd70Accept",[ownAssigned,x.offers[0].id]);
  const r=await del(D);ok(r.status===200,"account deleted",r.body.slice(0,200));
  const a=await state(A1.ck),pu=await state(null);
  x=find(a,assigned);ok(x&&x.status==="open"&&!x.helper&&!x.agreed&&!x.offers.some(f=>f.uid===D.id),"SW-156: deleting a helper reopens the claimed job",J(x));
  x=find(pu,"oj101");ok(x&&x.status==="open","SW-156: deleting a helper reopens a claimed demo job",J(x));
  x=find(a,pending);ok(x&&x.offers.length===0,"SW-156: deleting a helper removes their pending offers",J(x));
  ok(!find(pu,ownOpen)&&!find(pu,ownAssigned),"SW-156: deleted poster's jobs are no longer public");
  x=find(await state(C1.ck),ownAssigned);ok(x&&x.status==="canceled"&&!/Clear the side yard/.test(x.desc),"SW-156: the helper sees that the deleted poster's job was canceled, anonymized",J(x));
  ok((await state(C1.ck)).notifs.some(n=>/poster deleted their account/.test(n.text)),"SW-156: the helper is notified");
  const reclaim=await act(B1.ck,"odd70Claim",[assigned,{}]);ok(reclaim.res.ok,"SW-156: another helper can claim the reopened job",J(reclaim.res));}

 // --- Startup repair of data left by older versions
 {const {DatabaseSync}=require("node:sqlite");
  // Make a separate database so the main server is not affected.
  const S=await startApp();let dir=S.dir;
  try{
   const su=await req(S.port,"POST","/api/signup",JH,J({kind:"customer",password:"v71-correct-horse",data:{name:"Legacy Helper",email:"v71-legacy@example.com",zip:"49660"}}));
   const ck=String(su.headers["set-cookie"]).match(/swsid=[^;]+/)[0],id=su.json.state.me;
   await req(S.port,"POST","/api/act",{Cookie:ck,...JH},J({name:"odd70Claim",args:["oj102",{}]}));
   await req(S.port,"POST","/api/account/delete",{Cookie:ck,...JH},J({confirm:"DELETE"}));
   await stopApp(S,true);
   const dbFile=path.join(dir,fs.readdirSync(dir).find(f=>f.endsWith(".db")));const db=new DatabaseSync(dbFile);
   const rows=JSON.parse(db.prepare("SELECT v FROM appdata WHERE k='odd70'").get().v);const x=rows.find(o=>o.id==="oj102");
   Object.assign(x,{status:"assigned",helper:id,agreed:40});db.prepare("UPDATE appdata SET v=? WHERE k='odd70'").run(J(rows));db.close();
   const S2=await startApp(null,dir);try{const st=(await req(S2.port,"GET","/api/state")).json.state;const y=find(st,"oj102");ok(y&&y.status==="open","SW-156: startup reopens odd jobs left by earlier deleted accounts",J(y))}finally{await stopApp(S2,true)}
  }finally{if(S.child.exitCode===null)await stopApp(S,true);fs.rmSync(dir,{recursive:true,force:true})}}

 ok(!errs.length,"no page errors",J(errs));
}catch(e){ok(false,"suite crashed: "+(e&&e.stack||e))}
 finally{try{if(br)await br.close()}catch(e){}for(const s of SERVERS)await stopApp(s);console.log(failed?"\n"+failed+" FAILED":"\nALL PASS");process.exit(failed?1:0)}})();
