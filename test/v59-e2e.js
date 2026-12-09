// v59 end-to-end. Self-contained. Covers health 2.42.0-sawyer / SW cache sawyer-v59 (or later) and the v59 round:
// SW-120 (/estimate's "Get real quotes from pros" opens /post with the title, description, size, timing and ZIP filled in and
// editable; the saved estimate's button too), phone tab bar clearance at 390 (/estimate card + button, home, /signup), a leaking
// water heater priced as a repair (not a replacement), and fascia rot not doubling as Hidden damage risk. 390 and 1440.
// Usage: node test/v59-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v59-"));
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
 const login=async(S,email,pw)=>sigCk(await req(S.port,"POST","/api/login",JH,J({email,password:pw||"sawyer-demo-2026"})));
 const act=(ck,name,args)=>req(L.port,"POST","/api/act",Object.assign({Cookie:ck},JH),J({name,args}));
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v59-shots-"));fs.mkdirSync(SH,{recursive:true});

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(4[2-9]|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.42.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(59|[6-9]\d)"/.test(sw.body),"service worker cache is sawyer-v59 or later")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,ck)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"block"});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:L.B}])}return c};
 const card=p=>p.evaluate(()=>{const o=document.getElementById("estOut");return o?o.innerText.replace(/\s+/g," "):""});
 const postVals=p=>p.evaluate(()=>{const s=(typeof w11Get==="function"&&w11Get())||{};return{u:location.pathname,t:(document.getElementById("w11t")||{}).value,d:(document.getElementById("w11d")||{}).value,size:(document.querySelector('.w11-size input[name=size]:checked')||{}).value,cat:s.cat,urg:s.urg,zip:s.zip,step:s.step}});
 const ck=await login(L,"demo-homeowner@sawyer.test");
 const jobsBefore=(stateOf(await req(L.port,"GET","/api/state",{Cookie:ck})).jobs||[]).length;

 // --- SW-120: Get real quotes from pros -> /post prefilled (guest and signed-in customer, 390 and 1440)
 const DESC="Water heater leaking. Puddle under the tank since Monday.";
 for(const [w,who] of [[390,"guest"],[1440,"guest"],[1440,"customer"],[390,"customer"]]){const c=await ctxOf(w,who==="customer"?ck:null);const p=await c.newPage();const errs=[];p.on("pageerror",x=>errs.push(x.message));
  await p.goto(L.B+"/estimate",{waitUntil:"networkidle"});await p.waitForTimeout(700);
  let q=await p.getAttribute("#est58q","href");
  ok(q&&/cat=Siding%20%26%20Exterior/.test(q)&&/title=Gutter%20pulled%20off%20the%20fascia%20after%20a%20storm/.test(q)&&/desc=Gutter%20pulled/.test(q)&&/size=medium/.test(q)&&/urg=soon/.test(q)&&/zip=\d{5}/.test(q),w+" "+who+": the sample's button carries trade, title, description, size, timing and ZIP",q);
  await p.selectOption("#es-cat","Plumbing");await p.waitForTimeout(400);await p.check('#estf input[name=size][value=small]');await p.waitForTimeout(400);await p.check('#estf input[name=urg][value=urgent]');await p.waitForTimeout(400);
  await p.selectOption("#es-zip","85251").catch(()=>{});await p.waitForTimeout(400);
  await p.fill("#es-desc",DESC);await p.dispatchEvent("#es-desc","change");await p.waitForTimeout(900);
  q=await p.getAttribute("#est58q","href");const zip=await p.inputValue("#es-zip");
  ok(/cat=Plumbing/.test(q)&&/title=Water%20heater%20leaking(&|$)/.test(q)&&q.includes("desc="+encodeURIComponent(DESC))&&/size=small/.test(q)&&/urg=urgent/.test(q)&&q.includes("zip="+zip),w+" "+who+": after edits the button carries the new job (title cut at the first sentence)",q);
  await p.click("#est58q");await p.waitForTimeout(1200);let o=await postVals(p);
  ok(o.u==="/post"&&o.t==="Water heater leaking"&&o.d===DESC&&o.size==="small"&&o.cat==="Plumbing"&&o.urg==="urgent"&&o.zip===zip&&o.step===1,w+" "+who+": /post opens on Details with Short title and Describe the job filled in, plus size, timing and ZIP",J(o));
  if(w===390&&who==="guest")await p.screenshot({path:path.join(SH,"v59-post-prefilled-390.png")});
  await p.fill("#w11t","Leaky 40-gal heater in the garage");await p.fill("#w11d","Leaks at the bottom valve.");await p.dispatchEvent("#w11d","input");await p.waitForTimeout(300);
  await p.click('.w11-size label:has(input[value=large])');await p.waitForTimeout(500);await p.evaluate(()=>{try{render()}catch(e){}});await p.waitForTimeout(400);o=await postVals(p);
  ok(o.t==="Leaky 40-gal heater in the garage"&&o.d==="Leaks at the bottom valve."&&o.size==="large",w+" "+who+": the prefilled fields stay editable and a re-render keeps the person's edits",J(o));
  ok(!errs.length,w+" "+who+": no page errors",J(errs));await c.close()}
 {const st=stateOf(await req(L.port,"GET","/api/state",{Cookie:ck}));ok((st.jobs||[]).length===jobsBefore,"nothing was posted (the form is only prefilled)",(st.jobs||[]).length+" vs "+jobsBefore)}
 {const s=await act(ck,"saveEstimate",[{cat:"Plumbing",size:"medium",urg:"soon",zip:"78704",desc:"Water heater leaking in the garage"}]);const id=s.json&&s.json.res&&s.json.res.id;
  const r=await req(L.port,"GET","/estimate/"+id,Object.assign({Cookie:ck},{Accept:"text/html"}));const m=/id="estPost" href="([^"]*)"/.exec(r.body);const h=m?m[1].replace(/&amp;/g,"&"):"";
  ok(/title=Water%20heater%20leaking%20in%20the%20garage/.test(h)&&/desc=Water%20heater%20leaking%20in%20the%20garage/.test(h)&&/size=medium/.test(h)&&/zip=78704/.test(h),"the saved estimate's button carries the job too",h);
  const tb=r.body.replace(/<[^>]+>/g," ");ok(/water heater repair/.test(tb)&&!/water heater replacement/.test(tb),"the server's saved estimate prices a leaking water heater as a repair")}

 // --- phone tab bar clearance (390), and none on desktop (1440)
 for(const u of ["/estimate","/","/signup"]){for(const w of [390,1440]){const c=await ctxOf(w);const p=await c.newPage();await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(700);
  const o=await p.evaluate(async()=>{document.documentElement.style.scrollBehavior="auto";const t=document.getElementById("mtabs"),ts=t&&getComputedStyle(t),vis=!!(t&&ts.display!=="none"&&t.offsetHeight);const tr=t&&t.getBoundingClientRect();
   const cs=getComputedStyle(document.body),hs=getComputedStyle(document.documentElement);const clear=vis?innerHeight-tr.top:0;
   scrollTo(0,document.documentElement.scrollHeight);await new Promise(r=>setTimeout(r,250));
   const last=[...document.querySelectorAll("#foot a, #foot p, footer a, footer p")].filter(e=>e.offsetHeight).map(e=>e.getBoundingClientRect().bottom).sort((a,b)=>b-a)[0];
   const r={vis,clear,pb:parseFloat(cs.paddingBottom),sp:parseFloat(hs.scrollPaddingBottom)||0,last,tabTop:vis?t.getBoundingClientRect().top:innerHeight};
   const e=document.getElementById("estOut"),q=document.getElementById("est58q");if(e&&q){e.scrollIntoView({block:"end",behavior:"instant"});await new Promise(r=>setTimeout(r,150));r.est=e.getBoundingClientRect().bottom;r.q=q.getBoundingClientRect().bottom;
    q.scrollIntoView({block:"end",behavior:"instant"});await new Promise(r=>setTimeout(r,150));r.q2=q.getBoundingClientRect().bottom;r.tabTop2=vis?t.getBoundingClientRect().top:innerHeight}
   return r});
  if(w===390){ok(o.vis&&o.pb>=o.clear&&o.sp>=o.clear&&o.last<=o.tabTop,"390 "+u+": bottom padding and scroll padding cover the tab bar (height + gap), and the page's last content ends above it",J(o));
   if(u==="/estimate"){ok(o.est<=o.tabTop2&&o.q<=o.tabTop2&&o.q2<=o.tabTop2,"390 /estimate: the ballpark card, and its Get real quotes button, scrolled into view are clear of the tab bar",J(o));
    await p.evaluate(()=>document.getElementById("estOut").scrollIntoView({block:"end",behavior:"instant"}));await p.waitForTimeout(200);await p.screenshot({path:path.join(SH,"v59-estimate-card-clear-390.png")})}}
  else ok(!o.vis&&o.pb<90,"1440 "+u+": no tab bar and no phone clearance",J(o));
  await c.close()}}

 // --- estimate classifier: water heater repair vs replacement, fascia rot
 {const c=await ctxOf(1440);const p=await c.newPage();await p.goto(L.B+"/prices",{waitUntil:"networkidle"});await p.waitForTimeout(600);
  const R=(cat,desc)=>p.evaluate(([cat,desc])=>{const r=estimateRange({cat,desc,size:"medium",urg:"soon",zip:"78704"});return{low:r.low,high:r.high,job:r.job||"",f:r.factors.map(f=>f.k)}},[cat,desc]);
  const has=(r,re)=>r.f.some(k=>re.test(k));
  for(const d of ["Water heater leaking","Water heater dripping from the bottom","Water heater not heating","No hot water, pilot keeps going out","Water heater leaking, doesn't need replacing"]){const r=await R("Plumbing",d);ok(r.job==="water heater repair"&&r.high<1000&&r.low>=100,"repair range for: "+d,J(r))}
  for(const d of ["Water heater leaking, need a new one","Replace the 50-gal water heater","Install a new water heater","Water heater leaking, replace 40-gal"]){const r=await R("Plumbing",d);ok(r.job==="water heater replacement"&&r.low>=1000,"replacement stays a replacement: "+d,J(r))}
  let r=await R("Plumbing","Tankless water heater leaking");ok(r.job==="tankless water heater","tankless keeps its own job",J(r));
  for(const cat of ["Siding & Exterior","Roofing"]){r=await R(cat,"Fascia board rotting behind the gutter");ok(r.job==="fascia and soffit repair"&&!has(r,/Hidden damage/),cat+": 'Fascia board rotting behind the gutter' is fascia/soffit repair without Hidden damage risk",J(r))}
  r=await R("Carpentry","Rotten soffit over the porch");ok(r.job==="fascia and soffit repair"&&!has(r,/Hidden damage/),"rotten soffit: the job, not extra hidden damage",J(r));
  r=await R("Siding & Exterior","Fascia rotting, mold and water damage behind it");ok(r.job==="fascia and soffit repair"&&has(r,/Hidden damage/),"fascia with mold / water damage still adds Hidden damage risk",J(r));
  r=await R("Siding & Exterior","Gutter pulled off the rotting fascia");ok(r.job==="gutter work"&&has(r,/Hidden damage/),"other jobs keep rot as hidden damage (gutter work)",J(r));
  r=await R("Roofing","Shingles missing, some rot on the deck boards");ok(has(r,/Hidden damage/),"roof rot still counts",J(r));
  await c.close();
  for(const w of [390,1440]){const c=await ctxOf(w);const p=await c.newPage();await p.goto(L.B+"/estimate",{waitUntil:"networkidle"});await p.waitForTimeout(600);
   await p.selectOption("#es-cat","Plumbing");await p.waitForTimeout(400);await p.fill("#es-desc","Water heater leaking");await p.dispatchEvent("#es-desc","change");await p.waitForTimeout(900);
   let t=await card(p);const lo=+((t.match(/\$([\d,]+)/)||[])[1]||"0").replace(/,/g,"");
   ok(/water heater repair/i.test(t)&&!/replacement/i.test(t)&&lo>0&&lo<1000,w+": the /estimate card shows a water heater repair range for 'Water heater leaking'",t.slice(0,200));
   await p.evaluate(()=>document.getElementById("estOut").scrollIntoView({block:"end",behavior:"instant"}));await p.waitForTimeout(200);await p.screenshot({path:path.join(SH,"v59-water-heater-repair-"+w+".png")});
   await p.selectOption("#es-cat","Siding & Exterior");await p.waitForTimeout(400);await p.fill("#es-desc","Fascia board rotting behind the gutter");await p.dispatchEvent("#es-desc","change");await p.waitForTimeout(900);
   t=await card(p);ok(/fascia and soffit repair/i.test(t)&&!/Hidden damage/i.test(t),w+": the /estimate card for fascia rot has no Hidden damage risk",t.slice(0,240));await c.close()}
  const s=await act(ck,"saveEstimate",[{cat:"Siding & Exterior",size:"medium",urg:"soon",zip:"78704",desc:"Fascia board rotting behind the gutter"}]);const id=s.json&&s.json.res&&s.json.res.id;
  const tb=(await req(L.port,"GET","/estimate/"+id,Object.assign({Cookie:ck},{Accept:"text/html"}))).body.replace(/<[^>]+>/g," ");
  ok(/fascia and soffit repair/.test(tb)&&!/Hidden damage/.test(tb),"the server's saved fascia estimate has no Hidden damage risk either")}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v59-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
