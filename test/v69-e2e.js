// v69 end-to-end. Self-contained. Covers the v69 round (Dec 27 2026):
// - Version 2.52.0-sawyer (or later) & SW cache sawyer-v69 (or later)
// - Rec 1: offline /find. After /find loaded online, an offline reload shows the "You're offline. Showing what was already loaded."
//   bar and the pros that were loaded (from the saved public /api/state, localStorage sawyer_pub69), not 0 pros; a filtered
//   /find?q= keeps its matches offline. With nothing saved, /find says "This list needs a connection" instead of "No pros match".
//   Only the signed-out public state is saved. The SW navigation fallback is unchanged (offline /jobs still gets the cached shell
//   with the bar, deferred SW-133 not retried); offline signed-in private pages still get the "You're offline" card.
// - Rec 2: /project/* horizontal phase timeline at 480px+ (incl. 768px) keeps neighbouring label boxes >= 8px apart; 390-479px and
//   the <390px vertical stepper are unchanged
// - Rec 3: /project/p1-p4 hero sizes is "(max-width: 760px) 85vw, 1280px" so phones load the 640w hero; desktop still gets 1280w
// - axe-core WCAG A/AA on offline /find (cached and uncached) at 390, /project/p1 at 768
// Usage: node test/v69-e2e.js
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v69-"));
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
(async()=>{try{
 const L=await startApp();SERVERS.push(L);
 const AXE=fs.readFileSync(require.resolve("axe-core/axe.min.js"),"utf8");
 br=await chromium.launch();
 const axe=async(p,label)=>{await p.addScriptTag({content:AXE});
  const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:["wcag2a","wcag2aa","wcag21aa"]})).violations.map(x=>x.id+":"+x.nodes.length));
  ok(!v.length,label+": axe-core finds no WCAG A/AA violations",J(v))};

 // --- Version & SW cache
 const sw=await req(L.port,"GET","/sw.js");
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(5[2-9]|[6-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports package.json Sawyer version >= 2.52.0-sawyer",J({hz,pk:pk.version}));
  ok(sw.status===200&&/const C="sawyer-v(69|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v69 or later",(sw.body.match(/const C="[^"]*"/)||[""])[0])}
 // SW-133 stays reverted: failed navigations other than private signed-in pages still get the cached public shell
 ok(/caches\.match\("\/"\)\.then\(x=>x\?mark56\(x,s\):offPage56\(s\)\)/.test(sw.body),"SW navigation fallback unchanged (deferred SW-133 not retried)");
 ok(/u\.pathname\.startsWith\("\/api\/"\)/.test(sw.body),"SW still leaves /api/ requests alone (public state snapshot lives in localStorage)");

 const findState=p=>p.evaluate(()=>({off:document.documentElement.hasAttribute("data-off56"),bar:(document.getElementById("off56b")||{}).textContent||"",
   cards:document.querySelectorAll("#app .progrid > *").length,count:((document.querySelector("#app p.count")||{}).textContent||"").trim(),
   h1:((document.querySelector("#app h1")||{}).textContent||"").trim(),empty:[...document.querySelectorAll("#app .empty")].map(e=>e.innerText.replace(/\s+/g," ").trim()),
   text:document.querySelector("#app").innerText,saved:(()=>{try{const s=JSON.parse(localStorage.getItem("sawyer_pub69"));return s?{me:s.me||null,users:(s.users||[]).length,partial:s.partial||null}:null}catch(e){return "bad"}})()}));
 const controlled=async p=>{await p.evaluate(()=>navigator.serviceWorker.ready);for(let i=0;i<40;i++){if(await p.evaluate(()=>!!navigator.serviceWorker.controller))break;await p.waitForTimeout(150)}await p.waitForTimeout(800)};

 // --- Rec 1: offline /find after an online load shows the pros that were loaded
 {const c=await br.newContext({bypassCSP:true,viewport:{width:390,height:844}});const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(String(e)));
  await p.goto(L.B+"/find",{waitUntil:"networkidle"});await controlled(p);
  const on=await findState(p);
  ok(on.cards>=10,"Rec 1: online /find lists pros ("+on.cards+")",J(on));
  ok(on.saved&&on.saved.users>0&&!on.saved.me&&!on.saved.partial,"Rec 1: the public signed-out state is saved in localStorage sawyer_pub69",J(on.saved));
  await c.setOffline(true);
  await p.reload({waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(2500);
  const o=await findState(p);
  ok(o.off&&/You're offline\. Showing what was already loaded\./.test(o.bar),"Rec 1: offline reload of /find shows the offline bar",J({off:o.off,bar:o.bar}));
  ok(o.cards===on.cards&&o.cards>0,"Rec 1: offline reload of /find shows the "+on.cards+" pros loaded online (was 0 in v68)",J({cards:o.cards,count:o.count}));
  ok(!/No pros match/.test(o.text)&&!/needs a connection/.test(o.text)&&/^\d+ pros?/.test(o.count)&&!/^0 /.test(o.count),"Rec 1: offline /find has no \"No pros match\" / \"needs a connection\" message and a non-zero count",J({count:o.count,empty:o.empty}));
  ok(/near Austin/.test(o.h1),"Rec 1: offline /find keeps its heading",o.h1);
  await p.screenshot({path:path.join(os.tmpdir(),"v69-offline-find-390.png")});
  await axe(p,"Rec 1: offline /find (saved list) at 390");
  ok(!errs.length,"Rec 1: no page errors on offline /find",J(errs));
  await c.close()}

 // filtered /find offline keeps its matches
 {const c=await br.newContext({bypassCSP:true,viewport:{width:390,height:844}});const p=await c.newPage();
  await p.goto(L.B+"/find?q=water+heat",{waitUntil:"networkidle"});await controlled(p);
  const on=await findState(p);
  await c.setOffline(true);await p.reload({waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(2500);
  const o=await findState(p);
  ok(on.cards>0&&o.cards===on.cards&&/water heat/.test(o.h1),"Rec 1: offline reload of /find?q=water+heat shows the same "+on.cards+" matches",J({on:on.cards,off:o.cards,h1:o.h1}));
  await c.close()}

 // nothing saved: honest message
 {const c=await br.newContext({bypassCSP:true,viewport:{width:390,height:844}});const p=await c.newPage();
  await p.goto(L.B+"/find",{waitUntil:"networkidle"});await controlled(p);
  await p.evaluate(()=>localStorage.removeItem("sawyer_pub69"));
  await c.setOffline(true);await p.reload({waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(2500);
  const o=await findState(p);
  ok(o.off&&o.cards===0,"Rec 1: offline /find with nothing saved has no pro cards",J({off:o.off,cards:o.cards}));
  ok(o.empty.some(t=>/This list needs a connection/.test(t))&&!/No pros match/.test(o.text),"Rec 1: offline /find with nothing saved says \"This list needs a connection\" instead of \"No pros match\"",J({empty:o.empty}));
  ok(!/^0 pros/.test(o.count),"Rec 1: offline /find with nothing saved does not claim \"0 pros\"",o.count);
  await axe(p,"Rec 1: offline /find (nothing saved) at 390");
  // back online: the list loads again and is saved again
  await c.setOffline(false);await p.goto(L.B+"/find",{waitUntil:"networkidle"});await p.waitForTimeout(800);
  const b=await findState(p);ok(b.cards>=10&&b.saved&&b.saved.users>0,"Rec 1: back online /find lists pros again and saves the public state",J({cards:b.cards,saved:b.saved}));
  await c.close()}

 // SW navigation fallback unchanged for other pages; offline shell does not overwrite the saved state with nothing
 {const c=await br.newContext({bypassCSP:true,viewport:{width:390,height:844}});const p=await c.newPage();
  await p.goto(L.B+"/find",{waitUntil:"networkidle"});await controlled(p);
  await c.setOffline(true);await p.goto(L.B+"/jobs",{waitUntil:"load"}).catch(()=>{});await p.waitForTimeout(2000);
  const o=await p.evaluate(()=>({off:document.documentElement.hasAttribute("data-off56"),bar:!!document.getElementById("off56b"),card:/You're offline/.test(document.body.innerText)&&!document.getElementById("app")}));
  ok(o.off&&o.bar&&!o.card,"Rec 1: offline /jobs still gets the cached shell with the offline bar (SW-133 stays deferred)",J(o));
  const s=await p.evaluate(()=>{try{return !!localStorage.getItem("sawyer_pub69")}catch(e){return false}});
  ok(s,"Rec 1: the saved public state survives offline navigations");
  await c.close()}

 // --- Rec 2: timeline label gaps
 const probe=ol=>{const bs=[...ol.querySelectorAll("li b")].map(b=>b.getBoundingClientRect());let min=1e9;
  for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){const a=bs[i],b=bs[j];if(a.top<b.bottom-0.5&&b.top<a.bottom-0.5)min=Math.min(min,Math.max(a.left,b.left)-Math.min(a.right,b.right))}
  const clipped=[...ol.querySelectorAll("li b")].filter(b=>b.scrollWidth>b.clientWidth+1).length;
  return{n:ol.children.length,dir:getComputedStyle(ol).flexDirection,min:min===1e9?null:+min.toFixed(1),clipped,doc:document.documentElement.scrollWidth,
   outside:[...ol.querySelectorAll("li b")].filter(b=>{const r=b.getBoundingClientRect();return r.right>innerWidth+0.5||r.left<-0.5}).length}};
 const tl=async(w,id)=>{const c=await br.newContext({bypassCSP:true,viewport:{width:w,height:900}});const p=await c.newPage();await p.goto(L.B+"/project/"+id,{waitUntil:"networkidle"});await p.waitForTimeout(300);
  const o=await p.evaluate(fn=>{const ol=document.querySelector("ol.utl");return ol?(0,eval)("("+fn+")")(ol):null},probe.toString());return{c,p,o}};
 for(const w of [480,600,768,820,1024,1440])for(const id of ["p1","p2","p3","p4"]){const {c,o}=await tl(w,id);
  ok(o&&o.dir==="row"&&o.n>=4,"Rec 2: "+w+" /project/"+id+" keeps the horizontal timeline",J(o));
  ok(o&&o.min!==null&&o.min>=8,"Rec 2: "+w+" /project/"+id+" neighbouring phase label boxes are >= 8px apart (min "+(o&&o.min)+"px)",J(o));
  ok(o&&o.outside===0,"Rec 2: "+w+" /project/"+id+" no label outside the viewport",J(o));
  await c.close()}
 for(const w of [390,414,479])for(const id of ["p1","p2","p3","p4"]){const {c,o}=await tl(w,id);
  ok(o&&o.dir==="row"&&o.min!==null&&o.min>=8&&o.doc<=w,"Rec 2: "+w+" /project/"+id+" (390-479px) horizontal timeline unchanged, gaps >= 8px",J(o));await c.close()}
 for(const w of [320,375,389])for(const id of ["p1","p4"]){const {c,o}=await tl(w,id);
  ok(o&&o.dir==="column"&&o.n>=4&&o.doc<=w,"Rec 2: "+w+" /project/"+id+" is still the vertical stepped timeline",J(o));await c.close()}
 {const {c,p}=await tl(768,"p1");await axe(p,"Rec 2: /project/p1 at 768");await c.close()}

 // --- Rec 3: project hero sizes on phones
 for(const id of ["p1","p2","p3","p4"]){const h=await req(L.port,"GET","/project/"+id,{"Accept":"text/html"});
  ok(/<link rel="preload" as="image"[^>]*imagesizes="\(max-width: 760px\) 85vw, 1280px"/.test(h.body),"Rec 3: /project/"+id+" hero preload uses sizes (max-width: 760px) 85vw, 1280px",(h.body.match(/imagesizes="[^"]*"/)||[""])[0])}
 {const c=await br.newContext({bypassCSP:true,viewport:{width:412,height:823},deviceScaleFactor:1.75,isMobile:true,hasTouch:true});const p=await c.newPage();
  await p.goto(L.B+"/project/p1",{waitUntil:"networkidle"});await p.waitForTimeout(800);
  const o=await p.evaluate(()=>{const im=document.querySelector(".upj-art img.pj64");return im&&{cur:im.currentSrc,sizes:im.getAttribute("sizes")}});
  ok(o&&/-md\.webp$/.test(o.cur)&&/85vw/.test(o.sizes),"Rec 3: mobile (412px @1.75x) /project/p1 hero loads the 640w -md image",J(o));await c.close()}
 {const c=await br.newContext({bypassCSP:true,viewport:{width:1440,height:900}});const p=await c.newPage();
  await p.goto(L.B+"/project/p1",{waitUntil:"networkidle"});await p.waitForTimeout(800);
  const o=await p.evaluate(()=>{const im=document.querySelector(".upj-art img.pj64");return im&&{cur:im.currentSrc,nw:im.naturalWidth}});
  ok(o&&/\/img\/[a-z0-9-]+\.webp$/.test(o.cur)&&!/-md\.webp$|-sm\.webp$/.test(o.cur)&&o.nw>=1200,"Rec 3: desktop 1440 /project/p1 hero still loads the 1280w image",J(o));await c.close()}

}catch(e){ok(false,"crashed: "+(e&&e.stack||e))}finally{try{if(br)await br.close()}catch(e){}for(const s of SERVERS)await stopApp(s);console.log(failed?failed+" FAIL":"ALL PASS");process.exit(failed?1:0)}})();
