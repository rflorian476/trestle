// v58 end-to-end. Self-contained. Covers health 2.41.0-sawyer / SW cache sawyer-v58 (or later) and the v58 round:
// SW-119 (/estimate loads already filled in with a range on first paint, fields editable), estimate keywords (negations like
// "no permit" don't add a factor, whole-word keywords, gutter vs fascia picks the job mentioned first), the live estimate's
// "Get real quotes from pros" button, and one house linen for the home alt bands and /signup header.
// Usage: node test/v58-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v58-"));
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
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v58-shots-"));fs.mkdirSync(SH,{recursive:true});
 const L=await startApp();SERVERS.push(L);
 const H={Accept:"text/html"};
 const login=async(S,email,pw)=>sigCk(await req(S.port,"POST","/api/login",JH,J({email,password:pw||"sawyer-demo-2026"})));
 const act=(ck,name,args)=>req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(4[1-9]|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.41.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(5[8-9]|[6-9]\d)"/.test(sw.body),"service worker cache is sawyer-v58 or later")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,ck)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"block"});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:L.B}])}return c};
 const card=p=>p.evaluate(()=>{const o=document.getElementById("estOut");return o?o.innerText.replace(/\s+/g," "):""});

 // --- SW-119: /estimate arrives filled in, with a range, signed out and signed in
 {let r=await req(L.port,"GET","/estimate",H);const b=r.body;
  ok(r.status===200&&/id="estOut"/.test(b)&&!/Pick a category to see a live ballpark range/.test(b),"signed-out /estimate's first HTML already has the ballpark card");
  ok(/<option[^>]*selected[^>]*>Siding &amp; Exterior<\/option>/.test((/<select id="es-cat"[\s\S]*?<\/select>/.exec(b)||[""])[0])&&/>Gutter pulled off the fascia after a storm<\/textarea>/.test(b),"the first HTML has a real category and a sample description",(/<select id="es-cat"[\s\S]{0,300}/.exec(b)||[""])[0]);
  ok(/<select id="es-zip"[\s\S]*?selected[\s\S]*?<\/select>/.test(b)&&/id="es58h"/.test(b),"the default ZIP is picked and a 'Sample job filled in' hint shows");
  const ck=await login(L,"demo-homeowner@sawyer.test");r=await req(L.port,"GET","/estimate",Object.assign({Cookie:ck},H));
  ok(r.status===200&&/id="estOut"/.test(r.body)&&/Gutter pulled off the fascia after a storm/.test(r.body),"signed-in /estimate's first HTML is filled in too");
  for(const w of [390,1440]){const c=await ctxOf(w);const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));
   await p.goto(L.B+"/estimate",{waitUntil:"networkidle"});await p.waitForTimeout(700);
   let o=await p.evaluate(()=>({cat:document.getElementById("es-cat").value,desc:document.getElementById("es-desc").value,zip:document.getElementById("es-zip").value,ro:document.getElementById("es-desc").readOnly||document.getElementById("es-cat").disabled}));
   const t=await card(p);ok(o.cat==="Siding & Exterior"&&/fascia/.test(o.desc)&&/^\d{5}$/.test(o.zip)&&!o.ro&&/\$[\d,]+ – \$[\d,]+|\$[\d,]+\s*–\s*\$[\d,]+/.test(t)&&/gutter work/i.test(t),"at "+w+" the form is filled in and the card shows a gutter-work range on load",J(o)+t.slice(0,160));
   await p.screenshot({path:path.join(SH,"v58-estimate-loaded-"+w+".png")});
   await p.selectOption("#es-cat","Plumbing");await p.waitForTimeout(400);await p.fill("#es-desc","Water heater leaking in the garage");await p.waitForTimeout(900);
   const t2=await card(p);o=await p.evaluate(()=>!!document.getElementById("es58h"));
   ok(/water heater (replacement|repair)/i.test(t2)&&!o&&!errs.length,"at "+w+" the fields stay editable: a new trade and description update the range and the sample hint goes away",t2.slice(0,160)+J(errs));
   const q=await p.getAttribute("#est58q","href");ok(q&&/cat=Plumbing/.test(q)&&/Water%20heater%20leaking/.test(q),"the 'Get real quotes from pros' button carries the trade and description",q);
   if(w===390){await p.click("#est58q");await p.waitForTimeout(900);o=await p.evaluate(()=>({u:location.pathname+location.search}));ok(/^\/post/.test(o.u),"the button opens the request form",J(o))}
   await c.close()}}

 // --- estimate keywords: negations, whole words, gutter vs fascia (client and the server's saved range agree)
 {const c=await ctxOf(1440);const p=await c.newPage();await p.goto(L.B+"/prices",{waitUntil:"networkidle"});await p.waitForTimeout(600);
  const R=(cat,desc)=>p.evaluate(([cat,desc])=>{const r=estimateRange({cat,desc,size:"medium",urg:"soon",zip:"78704"});return{low:r.low,high:r.high,job:r.job||"",f:r.factors.filter(f=>/description/.test(f.k)).map(f=>f.k)}},[cat,desc]);
  const has=(r,re)=>r.f.some(k=>re.test(k));
  let a=await R("Roofing","Two-story roof leak, need a permit"),b=await R("Roofing","Two-story roof leak, no permit needed");
  ok(has(a,/Permit/)&&!has(b,/Permit/)&&has(b,/Height/)&&b.high<a.high,"'no permit needed' doesn't add Permit & inspection (other factors still count)",J([a,b]));
  for(const d of ["no permit","No permit needed, just shingles","Shingle repair, doesn't need a permit","Shingles, without a permit","Shingles, we won’t need any permits"]){const r=await R("Roofing",d);ok(!has(r,/Permit/),"no permit factor for: "+d,J(r))}
  a=await R("Roofing","Shingles missing, no mold or rot");ok(!has(a,/Hidden damage/),"'no mold or rot' doesn't add Hidden damage risk",J(a));
  a=await R("Roofing","Shingles missing, some rot on the deck boards");ok(has(a,/Hidden damage/),"plain 'rot' still counts",J(a));
  a=await R("Roofing","Not a two-story house, shingles");ok(!has(a,/Height/),"'not a two-story' doesn't add Height / access",J(a));
  a=await R("Plumbing","Gas line to the fireplace, cold in the household");ok(!has(a,/Full replacement|Older home/),"whole words: fireplace, cold and household don't trigger replacement or older home",J(a));
  a=await R("Plumbing","Leak under the sink, 1950s home");ok(has(a,/Older home/),"a 1950s home still counts as older",J(a));
  a=await R("HVAC","AC not cooling");ok(a.job==="HVAC repair or tune-up","'not cooling' still matches HVAC repair (symptoms aren't negated factors)",J(a));
  a=await R("Siding & Exterior","Gutter pulled off the fascia after a storm");b=await R("Roofing","Gutter pulled off the fascia");
  ok(a.job==="gutter work"&&b.job==="gutter work","'Gutter pulled off the fascia' is priced as gutter work (Siding & Exterior and Roofing)",J([a,b]));
  a=await R("Siding & Exterior","Fascia board rotting behind the gutter");ok(a.job==="fascia and soffit repair","fascia mentioned first stays fascia and soffit repair",J(a));
  a=await R("Siding & Exterior","Soffit vent hanging loose");ok(a.job==="fascia and soffit repair","fascia/soffit alone still matches",J(a));
  await c.close();
  const ck=await login(L,"demo-homeowner@sawyer.test");const s=await act(ck,"saveEstimate",[{cat:"Roofing",size:"medium",urg:"soon",zip:"78704",desc:"Two-story roof leak, no permit needed"}]);const id=s.json&&s.json.res&&s.json.res.id;
  const e=(stateOf(await req(L.port,"GET","/api/state",{Cookie:ck})).estimates||[]).find(x=>x.id===id);
  ok(e&&e.low>0&&e.high>e.low,"the estimate saves",J(e));
  const r2=await req(L.port,"GET","/estimate/"+id,Object.assign({Cookie:ck},H));const tb=r2.body.replace(/<[^>]+>/g," ");
  ok(/Height \/ access/.test(tb)&&!/Permit &amp; inspection|Permit & inspection/.test(tb)&&/roof repair/.test(tb),"the server's saved estimate drops the negated permit factor too")}

 // --- one house linen: home alt bands and the /signup header
 {const c=await ctxOf(1440);const p=await c.newPage();await p.goto(L.B+"/",{waitUntil:"networkidle"});await p.waitForTimeout(600);
  let o=await p.evaluate(()=>[...document.querySelectorAll(".v4sec.v4alt")].map(e=>{const s=getComputedStyle(e);return[s.backgroundColor,s.borderTopWidth,s.borderBottomWidth]}));
  ok(o.length>0&&o.every(([bg,t,b])=>bg==="rgb(247, 246, 243)"&&t==="1px"&&b==="1px"),"home alt bands use the house linen with a hairline border",J(o));
  await p.goto(L.B+"/signup",{waitUntil:"networkidle"});await p.waitForTimeout(500);
  o=await p.evaluate(()=>{const e=document.querySelector(".phx");if(!e)return null;const s=getComputedStyle(e);return[s.backgroundColor,s.borderBottomWidth]});
  ok(o&&o[0]==="rgb(247, 246, 243)"&&o[1]==="1px","the /signup header is house linen with its bottom border",J(o));
  const html=(await req(L.port,"GET","/",H)).body;const cssf=(/\/css\/app\.[0-9a-f]{10}\.css/.exec(html)||[])[0];const css=(await req(L.port,"GET",cssf)).body;
  ok(/--bg:#F7F6F3/i.test(css),"the app CSS still uses --bg #F7F6F3");await c.close()}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v58-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
