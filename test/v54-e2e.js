// v54 end-to-end. Self-contained: starts its own Sawyer servers (local test mode, a public-host mode like the live beta,
// no real email or SMS, payments in test mode). Covers health 2.37.0-sawyer / SW cache sawyer-v54 (or later); SW-111 (the
// sign-up consent line sits under the passkey button when one-time codes and OAuth are off, prerender and browser); an id
// that was never a project is a 404 + noindex with the Page not found card (real projects 200); the legal copy fixes
// (privacy "policy", no gap before punctuation); Contact Sawyer: the /contact form (validation, same-origin, honeypot,
// rate limit, signed-in email, CONTACT_TO forwarding) and the trust team's /staff/contact inbox (handled / reopen,
// survives a restart); footer links; the JS budget.
// Usage: node test/v54-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v54-"));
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

const SERVERS=[];let br=null,MOCK=null;
(async()=>{try{
 const run=Math.random().toString(36).slice(2,8);
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v54-shots-"));fs.mkdirSync(SH,{recursive:true});
 const L=await startApp();SERVERS.push(L);
 const H={Accept:"text/html"};
 const login=async(S,email,pw)=>sigCk(await req(S.port,"POST","/api/login",JH,J({email,password:pw||"sawyer-demo-2026"})));
 const post=(S,p,body,extra)=>req(S.port,"POST",p,Object.assign({},FH,{Origin:S.B},extra||{}),body);

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(3[7-9]|[4-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.37.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(5[4-9]|[6-9]\d)"/.test(sw.body),"service worker cache is sawyer-v54 or later")}

 // --- bundle: JS budget; the consent line and the Contact footer link are in the build; the mod link is in the lazy chunk
 {const files=fs.readdirSync(path.join(ROOT,"public/js"));const js=files.filter(f=>/^a\d+\./.test(f)).map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");
  const lz=files.filter(f=>/^lz/.test(f)).map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");
  const tot=files.filter(f=>/^a\d+\./.test(f)).reduce((n,f)=>n+fs.statSync(path.join(ROOT,"public/js",f)).size,0);ok(tot<1120000,"app JS stays under the 1.12 MB budget",tot);
  ok(/V53T/.test(js)&&/Sign in with a passkey<\\\/span><\\\/button><\\\/div>/.test(js),"the built app keys the auth-card consent line on the passkey button");
  ok(/href="\/contact">Contact<\/a>/.test(js)&&/\/staff\/contact/.test(lz),"the footer links Contact and the moderation queue links Contact messages (lazy chunk)")}

 const br_=await chromium.launch();br=br_;
 const page=async(S,w,ck)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:w<500?2:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"block"});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:S.B}])}
  const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("dialog",d=>d.accept().catch(()=>{}));return{c,p,errs}};
 const ready=async p=>{await p.waitForFunction(()=>typeof __PART!=="undefined"&&!__PART&&typeof render==="function",null,{timeout:30000,polling:100}).catch(()=>{});await p.waitForTimeout(500)};

 // --- SW-111: a public host with no code delivery and no OAuth (the live beta): the line sits under the passkey button
 {const P=await startApp({RENDER:"true"});SERVERS.push(P);
  const m=(await req(P.port,"GET","/api/auth/methods")).json||{};ok(m.ready&&m.ready.email===false&&m.passkey==="live"&&Object.values(m.oauth||{}).every(x=>x==="off"),"public-host server: codes not ready, passkey live, OAuth off (like live)",J(m));
  const r=await req(P.port,"GET","/signup",H);const ab=(/<div class="card v3auth" id="authBox">[\s\S]*?<\/fieldset>[\s\S]*?(?=<details class="v3pw"|<\/div><\/div>)/.exec(r.body)||[""])[0];
  ok(!/class="v3or"/.test(r.body)&&/Sign in with a passkey<\/span><\/button><\/div><p class="muted small v53t"/.test(r.body),"prerendered /signup: the consent line follows the passkey button even with no 'or' divider",ab.slice(0,300));
  ok((r.body.match(/class="muted small v53t"/g)||[]).length===3,"prerendered /signup has all three consent lines (auth card, Create free account, Create PM account)",(r.body.match(/class="muted small v53t"/g)||[]).length);
  for(const w of [390,1300]){const {c,p,errs}=await page(P,w,null);await p.goto(P.B+"/signup",{waitUntil:"networkidle"});await ready(p);
   const d=await p.evaluate(()=>{const e=document.querySelector("#authBox .v53t");return e?{t:e.textContent,prev:!!(e.previousElementSibling&&e.previousElementSibling.matches(".v3oauth")&&e.previousElementSibling.querySelector("#au-passkey")),links:[...e.querySelectorAll("a")].map(a=>a.getAttribute("href")).join(" "),n:document.querySelectorAll("#authBox .v53t").length,all:document.querySelectorAll("#app .v53t").length,vis:e.getBoundingClientRect().height>0}:null});
   ok(d&&d.prev&&d.n===1&&d.all===3&&d.vis&&d.links==="/terms /privacy"&&/By continuing you agree to Sawyer's Terms and Privacy Policy/.test(d.t)&&!errs.length,w+" /signup (live-like): one consent line right under Sign in with a passkey, links to /terms and /privacy",J([d,errs]));
   if(w===390){await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";document.querySelector("#authBox .v53t").scrollIntoView({block:"center"})});await p.waitForTimeout(300);await p.screenshot({path:path.join(SH,"v54-signup-passkey-consent-390.png")})}
   await c.close()}}
 // local test mode (codes on): still one line in the auth card, between the buttons and the "or get a one-time code" divider
 {const {c,p}=await page(L,390,null);await p.goto(L.B+"/signup",{waitUntil:"networkidle"});await ready(p);
  const d=await p.evaluate(()=>{const e=[...document.querySelectorAll("#authBox .v53t")];return{n:e.length,prev:!!(e[0]&&e[0].previousElementSibling&&e[0].previousElementSibling.matches(".v3oauth")),next:!!(e[0]&&e[0].nextElementSibling&&e[0].nextElementSibling.matches(".v3or"))}});
  ok(d.n===1&&d.prev&&d.next,"codes on: one consent line between the sign-in buttons and the one-time-code divider",J(d));await c.close()}

 // --- QA v53 idea 3: an id that was never a project is a 404 + noindex with the Page not found card
 {const r=await req(L.port,"GET","/project/pzz54"+run,H);
  ok(r.status===404&&/noindex/.test(String(r.headers["x-robots-tag"]))&&/<meta name="robots" content="noindex/.test(r.body)&&/no-store/.test(String(r.headers["cache-control"])),"/project/<never existed>: HTTP 404, noindex (header and meta), no-store",J([r.status,r.headers["x-robots-tag"],r.headers["cache-control"]]));
  const r2=await req(L.port,"GET","/project/pzz54"+run+"/",H);ok(r2.status===404,"with a trailing slash too",r2.status);
  const ok3=await req(L.port,"GET","/project/p3",H);ok(ok3.status===200&&!/<meta name="robots" content="noindex, nofollow" data-sawyer-robots="demo"/.test("")&&!/Page not found · Sawyer/.test(ok3.body),"a real project stays 200",ok3.status);
  const okq=await req(L.port,"GET","/project/p3?tab=punch",H);ok(okq.status===200,"a real project with ?tab= stays 200",okq.status);
  for(const w of [390,1300]){const {c,p,errs}=await page(L,w,null);const resp=await p.goto(L.B+"/project/pzz54"+run,{waitUntil:"networkidle"});await ready(p);
   const t=await p.evaluate(()=>(document.getElementById("app")||document.body).innerText.replace(/\s+/g," "));
   ok(resp.status()===404&&/Page not found|not found/i.test(t)&&!/This project is closed/.test(t)&&!errs.length,w+": the browser shows the Page not found card on the 404",J([resp.status(),t.slice(0,160),errs]));
   if(w===390)await p.screenshot({path:path.join(SH,"v54-project-unknown-404-390.png")});await c.close()}}

 // --- legal copy (QA v53 ideas 2 and 4)
 {const T=(await req(L.port,"GET","/terms",H)).body,P=(await req(L.port,"GET","/privacy",H)).body;
  ok(/These beta terms are reviewed/.test(T)&&/This beta policy is reviewed/.test(P)&&!/beta terms/.test(P),"Terms say 'These beta terms are reviewed', Privacy says 'This beta policy is reviewed'");
  ok(/negative,<\/b>/.test(T)&&/\$199 a year\.<\/b>/.test(T),"the punctuation after the bold phrases sits inside the bold ('negative,' and '$199 a year.')");
  ok(/href="\/contact"/.test(T)&&/href="\/contact"/.test(P)&&/Messages to us:/.test(P),"both policies point to the contact form, and Privacy lists contact messages under what's collected");
  ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(T.replace(/<style>[\s\S]*?<\/style>/,""))&&!/@[a-z0-9-]+\.[a-z]{2,}/i.test(P.replace(/<style>[\s\S]*?<\/style>/,"")),"no email address was added to Terms or Privacy (Robert picks it)");
  for(const k of ["terms","privacy"]){const {c,p}=await page(L,390,null);await p.goto(L.B+"/"+k,{waitUntil:"load"});
   const bad=await p.evaluate(()=>{const t=document.querySelector("main").innerText;const m=t.match(/.{0,30}\s[,.;:](?=\s|$).{0,10}/g);return m||[]});
   const gaps=await p.evaluate(()=>[...document.querySelectorAll("main b")].filter(b=>{const n=b.nextSibling;return n&&n.nodeType===3&&/^[,.;:]/.test(n.textContent)}).map(b=>b.textContent));
   ok(!bad.length&&!gaps.length,"/"+k+": no space before a comma or period, and no bold phrase ends right before punctuation",J([bad,gaps]));
   const f=await p.evaluate(()=>[...document.querySelectorAll("footer a")].map(a=>a.getAttribute("href")));ok(f.includes("/contact"),"/"+k+" footer links Contact",J(f));await c.close()}}

 // --- Contact Sawyer: the page
 {const r=await req(L.port,"GET","/contact",H);const csp=String(r.headers["content-security-policy"]||"");
  ok(r.status===200&&/<h1>Contact Sawyer<\/h1>/.test(r.body)&&/<title>Contact Sawyer · Sawyer<\/title>/.test(r.body)&&/<meta name="description" content="[^"]{60,}">/.test(r.body),"/contact: 200 with heading, title and description",r.status);
  ok(!/<script/i.test(r.body)&&/default-src 'none'/.test(csp)&&/form-action 'self'/.test(csp)&&!/script-src/.test(csp),"/contact has no script and a strict CSP (form-action 'self')",csp);
  ok(/noindex/.test(String(r.headers["x-robots-tag"]))&&/no-store/.test(String(r.headers["cache-control"])),"/contact is noindex in the beta and not cached");
  ok(/<label for="cf-topic">/.test(r.body)&&/<label for="cf-email">/.test(r.body)&&/<label for="cf-msg">/.test(r.body)&&/<label for="cf-name">/.test(r.body),"every field has a label");
  ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(r.body.replace(/<style>[\s\S]*?<\/style>/,"").replace(/placeholder="[^"]*"/g,"")),"the contact page shows no email address yet");
  ok((await req(L.port,"GET","/contact/",H)).status===200&&(await req(L.port,"GET","/contact/x",H)).status===404,"/contact/ is 200, /contact/x is 404");
  for(const w of [390,1300]){const {c,p}=await page(L,w,null);await p.goto(L.B+"/contact",{waitUntil:"load"});
   const d=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,font:getComputedStyle(document.body).fontFamily,bg:getComputedStyle(document.body).backgroundColor,logo:!!document.querySelector(".brand svg"),btn:getComputedStyle(document.getElementById("cfSend")).backgroundColor,tap:Math.round(document.getElementById("cfSend").getBoundingClientRect().height)}));
   ok(d.sw<=d.iw&&/Plus Jakarta Sans/.test(d.font)&&d.bg==="rgb(247, 246, 243)"&&d.logo&&d.btn==="rgb(29, 78, 137)"&&d.tap>=44,w+" /contact: fits the width, Linen background, Plus Jakarta Sans, house logo, navy button",J(d));
   await p.screenshot({path:path.join(SH,"v54-contact-"+w+".png"),fullPage:w<500});await c.close()}}

 {const I2=await startApp({SAWYER_INDEXABLE:"1",SAWYER_BASE_URL:"https://sawyer.example"});SERVERS.push(I2);
  const r=await req(I2.port,"GET","/contact",H);ok(r.status===200&&!/noindex/.test(r.headers["x-robots-tag"]||"")&&!/name="robots"/.test(r.body)&&/<link rel="canonical" href="https:\/\/sawyer\.example\/contact">/.test(r.body),"indexing on: /contact is indexable with the canonical origin",J(r.headers["x-robots-tag"]));
  const sm=(await req(I2.port,"GET","/sitemap.xml")).body;ok(/<loc>https:\/\/sawyer\.example\/contact<\/loc>/.test(sm),"indexing on: /contact is in the sitemap");
  const st=(await req(I2.port,"GET","/staff/contact",H));ok(/noindex/.test(String(st.headers["x-robots-tag"])),"the staff inbox is never indexable");await stopApp(I2);SERVERS.splice(SERVERS.indexOf(I2),1)}
 // --- Contact: submitting
 {const bad=async(f,re,name)=>{const r=await post(L,"/contact",form(f));ok(r.status===400&&re.test(r.body)&&/role="alert"/.test(r.body),name,r.status)};
  await bad({topic:"",email:"a@example.com",msg:"hello there friends"},/Choose what your message is about/,"no topic: 400 with a clear error");
  await bad({topic:"bug",email:"nope",msg:"hello there friends"},/Enter an email address/,"bad email: 400");
  await bad({topic:"bug",email:"a@example.com",msg:"short"},/at least 10 characters/,"too short: 400");
  await bad({topic:"bug",email:"a@example.com",msg:"x".repeat(2100)},/under 2,000 characters/,"too long: 400");
  {const r=await post(L,"/contact",form({topic:"billing",name:"Kept Name",email:"kept@example.com",msg:"short"}));ok(/value="Kept Name"/.test(r.body)&&/value="kept@example.com"/.test(r.body)&&/<option value="billing" selected>/.test(r.body),"an error keeps what was typed")}
  {const r=await post(L,"/contact",form({topic:"bug",email:"a@example.com",msg:"cross site message"}),{Origin:"http://evil.example"});ok(r.status===403,"a cross-site form post is refused",r.status)}
  {const r=await req(L.port,"POST","/contact",Object.assign({Origin:L.B},JH),J({topic:"bug",email:"a@example.com",msg:"json is not a form"}));ok(r.status===415,"JSON is refused (form posts only)",r.status)}
  {const r=await post(L,"/contact",form({topic:"bug",email:"bot@example.com",msg:"buy cheap followers now",website:"http://spam.example"}));ok(r.status===303&&/\/contact\?sent=C-/.test(String(r.headers.location)),"a filled honeypot looks like a success to the bot",r.status)}
  // in the browser at 390, signed out
  {const {c,p,errs}=await page(L,390,null);await p.goto(L.B+"/contact",{waitUntil:"load"});await p.selectOption("#cf-topic","bug");await p.fill("#cf-name","Jordan Reyes");await p.fill("#cf-email","jordan-"+run+"@example.com");
   await p.fill("#cf-msg","The map on Find a pro doesn't load on my phone <script>alert(1)</script> & it shows a gray box.");await Promise.all([p.waitForNavigation(),p.click("#cfSend")]);
   const u=new URL(p.url());const t=await p.evaluate(()=>document.body.innerText);const ref=u.searchParams.get("sent");
   ok(u.pathname==="/contact"&&/^C-[A-Z2-9]{6}$/.test(ref||"")&&new RegExp("Thanks, your message is in\\.[\\s\\S]*"+ref).test(t)&&!errs.length,"390: sending the form lands on a thank-you note with a reference",J([p.url(),t.slice(0,200),errs]));
   await p.evaluate(()=>document.getElementById("sent").scrollIntoView({block:"center"}));await p.screenshot({path:path.join(SH,"v54-contact-sent-390.png")});await c.close()}
  // signed in: the email comes from the account and the message is linked to it
  {const ck=await login(L,"demo-homeowner@sawyer.test");const g=await req(L.port,"GET","/contact",Object.assign({Cookie:ck},H));ok(/id="cf-email"[^>]*value="demo-homeowner@sawyer.test"/.test(g.body),"signed in: the email field is filled from the account");
   const r=await post(L,"/contact",form({topic:"account",email:"",msg:"How do I add a second property to my home log?"}),{Cookie:ck});ok(r.status===303,"signed in: an empty email field uses the account's email",r.status)}}

 // --- the trust team's inbox
 {const S=await login(L,"demo-trust@sawyer.test"),PRO=await login(L,"demo-pro@sawyer.test");ok(!!S&&!!PRO,"staff and pro demo logins");
  ok((await req(L.port,"GET","/staff/contact",H)).status===401,"/staff/contact signed out: 401 sign-in note");
  ok((await req(L.port,"GET","/staff/contact",Object.assign({Cookie:PRO},H))).status===404,"/staff/contact as a pro: 404");
  const g=await req(L.port,"GET","/staff/contact",Object.assign({Cookie:S},H));
  ok(g.status===200&&/Jordan Reyes/.test(g.body)&&/&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; it shows/.test(g.body)&&!/<script>alert/.test(g.body)&&/Open \(2\)/.test(g.body)&&!/buy cheap followers/.test(g.body),"staff sees both real messages (escaped), not the honeypot one",g.status);
  ok(/from Pat Hollis &lt;demo-homeowner/.test(g.body)&&/signed in as [^·<]*customer/.test(g.body)&&/demo-homeowner@sawyer.test/.test(g.body)&&/not signed in/.test(g.body),"each message says whether the sender was signed in");
  ok(/noindex/.test(String(g.headers["x-robots-tag"]))&&/no-store/.test(String(g.headers["cache-control"]))&&!/<script/i.test(g.body),"the inbox is noindex, no-store, no script");
  const id=(/id="m-(c54[a-f0-9]+)"[^>]*>[\s\S]*?Jordan Reyes/.exec(g.body)||[])[1];ok(!!id,"the message has an id");
  ok((await post(L,"/staff/contact",form({id,do:"done"}),{Cookie:S,Origin:"http://evil.example"})).status===403,"a cross-site Mark handled is refused");
  ok((await post(L,"/staff/contact",form({id,do:"done"}),{Cookie:PRO})).status===404,"a pro can't mark a message handled");
  const d=await post(L,"/staff/contact",form({id,do:"done"}),{Cookie:S});ok(d.status===303,"Mark handled redirects back",d.status);
  const g2=await req(L.port,"GET","/staff/contact",Object.assign({Cookie:S},H)),g3=await req(L.port,"GET","/staff/contact?t=done",Object.assign({Cookie:S},H));
  ok(/Open \(1\)/.test(g2.body)&&/Handled \(1\)/.test(g2.body)&&!/Jordan Reyes/.test(g2.body)&&/Jordan Reyes/.test(g3.body)&&/handled [A-Z][a-z]{2} \d/.test(g3.body),"handled messages move to the Handled tab with when",J([/Open \(\d\)/.exec(g2.body)]));
  for(const w of [390,1300]){const {c,p}=await page(L,w,S);await p.goto(L.B+"/staff/contact",{waitUntil:"load"});const sw=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);ok(sw,w+" /staff/contact fits the width");
   if(w===390)await p.screenshot({path:path.join(SH,"v54-staff-contact-390.png"),fullPage:true});
   if(w===1300){await p.goto(L.B+"/staff/contact?t=done",{waitUntil:"load"});await Promise.all([p.waitForNavigation(),p.click("#m-"+id+" button")]);const t=await p.evaluate(()=>document.body.innerText);ok(/Open \(2\)/.test(t),"Reopen puts it back in Open",t.slice(0,200))}
   await c.close()}
  {const {c,p,errs}=await page(L,390,S);await p.goto(L.B+"/mod",{waitUntil:"networkidle"});await ready(p);await p.waitForSelector('a[href="/staff/contact"]',{timeout:15000}).catch(()=>{});
   const a=await p.$('#app a[href="/staff/contact"]');ok(!!a,"the moderation queue links Contact messages",J(errs));
   if(a){await Promise.all([p.waitForURL(u=>new URL(u).pathname==="/staff/contact",{timeout:10000}).catch(()=>{}),a.click()]);ok(/Contact messages/.test(await p.title()),"…and the link opens the inbox (a full page load, not the app's 404)",await p.title())}await c.close()}
  // the SPA footer links Contact
  {const {c,p}=await page(L,1300,null);await p.goto(L.B+"/",{waitUntil:"networkidle"});await ready(p);const f=await p.evaluate(()=>[...document.querySelectorAll("footer a")].map(a=>a.getAttribute("href")));ok(f.includes("/contact"),"the site footer links Contact",J(f));
   await p.evaluate(()=>document.querySelector('footer a[href="/contact"]').scrollIntoView());await Promise.all([p.waitForURL(u=>new URL(u).pathname==="/contact",{timeout:10000}).catch(()=>{}),p.click('footer a[href="/contact"]')]);ok(/Contact Sawyer/.test(await p.title()),"clicking Contact in the footer opens the contact page",await p.title());await c.close()}
  // survives a restart
  {await stopApp(L,true);const L2=await startApp(null,L.dir);SERVERS.push(L2);const S2=await login(L2,"demo-trust@sawyer.test");const r=await req(L2.port,"GET","/staff/contact",Object.assign({Cookie:S2},H));ok(/Jordan Reyes/.test(r.body)&&/Open \(2\)/.test(r.body),"messages are kept in the database across a restart",r.status)}}

 // --- rate limit (RATE_X=1) and forwarding to CONTACT_TO when email delivery is configured
 {MOCK=await mockResend();const R=await startApp({RATE_X:"1",RESEND_API_KEY:"re_fake_v54_key_000000",RESEND_API_URL:MOCK.url,CONTACT_TO:"owner-v54@example.com"});SERVERS.push(R);
  const st=[];for(let i=0;i<6;i++)st.push((await post(R,"/contact",form({topic:"other",email:"rl"+i+"@example.com",msg:"rate limit check number "+i}))).status);
  ok(J(st.slice(0,5))===J([303,303,303,303,303])&&st[5]===429,"six messages from one address in ten minutes: the sixth gets a friendly 429",J(st));
  for(let i=0;i<40&&MOCK.inbox.length<5;i++)await new Promise(r=>setTimeout(r,50));
  const m=MOCK.inbox[0]||{};ok(MOCK.inbox.length===5&&J(m.to)===J(["owner-v54@example.com"])&&/New contact message C-[A-Z2-9]{6}: Something else/.test(m.subject||"")&&/rl0@example.com/.test(m.text||""),"with CONTACT_TO and email set, each new message is forwarded there",J([MOCK.inbox.length,m.to,m.subject]))}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v54-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});if(MOCK)MOCK.srv.close();await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
