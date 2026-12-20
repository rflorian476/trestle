// v66 end-to-end. Self-contained. Covers the v66 round (Dec 20 2026):
// - Version 2.49.0-sawyer & SW cache sawyer-v66
// - Rec 1: #sk8 on /terms, /privacy, /contact and 404 has no Ctrl K keycap and no aria-keyshortcuts (static pages load no palette); still a /find link named Search, 44x44
// - Rec 2: /find?q=+water+heat+, water++heat, %20water%09heat%20 == water%20heat (heading, #fq, 5 pros); ?q=+ shows All pros; literal + (water%2Bheat) kept
// - Rec 3: no .top CSS rules on /terms, /privacy, /contact
// - Rec 4: /project/p1-p4 hero img width=1280 height=960
// - Polish 1: project phase timeline (.utl) shows every phase inside the viewport at 320/390 px
// - Polish 2: Skip to content link on legal/contact/404 pages is first Tab stop, visible on focus, moves focus to main
// - axe-core WCAG A/AA on /project/p1, /terms, /contact, and 404
// Usage: node test/v66-e2e.js
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v66-"));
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
 const H={Accept:"text/html"};
 const AXE=fs.readFileSync(require.resolve("axe-core/axe.min.js"),"utf8");
 br=await chromium.launch();
 const errs=new WeakMap();
 const pg=async(w,u,h)=>{const c=await br.newContext({viewport:{width:w,height:h||900},bypassCSP:true});const p=await c.newPage();const e=[];errs.set(p,e);p.on("pageerror",x=>e.push(String(x)));await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(300);return{c,p}};
 const STATIC=["/terms","/privacy","/contact","/this-page-does-not-exist-v66","/pro/nonexistent-v66"];

 // --- Version & SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(49|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports package.json Sawyer version >= 2.49.0-sawyer",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(6[6-9]|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v66 or later")}

 // --- Rec 1: no Ctrl K hint on static pages
 for(const u of STATIC){const r=await req(L.port,"GET",u,H);
  const m=/<a class="sk8" id="sk8"[^>]*>[\s\S]*?<\/a>/.exec(r.body);
  ok(m&&!/aria-keyshortcuts/.test(m[0])&&!/<kbd/.test(m[0])&&/href="\/find"/.test(m[0])&&!/<script/i.test(r.body),"Rec 1: "+u+" (HTTP "+r.status+") #sk8 has no keycap / aria-keyshortcuts, links to /find, page has no script",m&&m[0].slice(0,200));
  for(const w of [1440,390]){const {c,p}=await pg(w,u);
   const n=await p.getByRole("link",{name:"Search",exact:true}).evaluateAll(els=>els.filter(e=>e.id==="sk8").length);
   const o=await p.evaluate(()=>{const b=document.querySelector("header #sk8");if(!b)return null;const r=b.getBoundingClientRect();return{ks:b.getAttribute("aria-keyshortcuts"),kbd:!!b.querySelector("kbd"),w:Math.round(r.width),h:Math.round(r.height)}});
   ok(o&&n===1&&o.ks===null&&!o.kbd&&o.w>=44&&o.h>=44,"Rec 1: "+w+" "+u+" #sk8 named \"Search\", no shortcut advertised, >= 44x44",J({n,o}));
   await c.close()}}
 for(const u of ["/","/find"]){const {c,p}=await pg(1440,u);
  const o=await p.evaluate(()=>{const b=document.getElementById("sk8");return b&&{ks:b.getAttribute("aria-keyshortcuts"),kbd:!!b.querySelector("kbd")}});
  await p.keyboard.press("Control+k");await p.waitForTimeout(300);
  const open=await p.evaluate(()=>!!document.getElementById("pal8q"));
  ok(o&&o.ks==="Control+K"&&o.kbd&&open,"Rec 1: "+u+" keeps the Ctrl K hint and Ctrl+K still opens the palette",J({o,open}));
  await c.close()}

 // --- Rec 2: whitespace normalized after decoding
 {const rd=async u=>{const {c,p}=await pg(1440,u);const o=await p.evaluate(()=>({h1:((document.querySelector("#app h1")||{}).textContent||"").trim(),fq:(document.getElementById("fq")||{}).value,n:document.querySelectorAll(".pcard").length}));await c.close();return o};
  const base=await rd("/find?q=water%20heat");
  ok(base.fq==="water heat"&&base.n===5,"Rec 2: baseline /find?q=water%20heat shows 5 pros",J(base));
  for(const u of ["/find?q=+water+heat+","/find?q=water++heat","/find?q=%20%20water%09heat%20","/find?q=%C2%A0water+heat%C2%A0"]){const o=await rd(u);
   ok(o.h1===base.h1&&o.fq===base.fq&&o.n===base.n,"Rec 2: "+u+" matches water%20heat (heading, #fq, pros)",J({o,base}))}
  const sp=await rd("/find?q=all-placeholder".replace("all-placeholder","+"));const all=await rd("/find");
  ok(sp.h1===all.h1&&/^All pros/.test(sp.h1)&&sp.fq===""&&sp.n===all.n,"Rec 2: /find?q=+ behaves like /find (All pros, empty #fq)",J({sp,all}));
  const lit=await rd("/find?q=water%2Bheat");
  ok(lit.fq==="water+heat","Rec 2: /find?q=water%2Bheat keeps the literal +",J(lit));
  const ssr=await req(L.port,"GET","/find?q=+water+heat+",H);
  ok(/<h1 class="restitle">\u201Cwater heat\u201D/.test(ssr.body),"Rec 2: prerendered /find?q=+water+heat+ HTML heading is \u201Cwater heat\u201D",(ssr.body.match(/<h1 class="restitle">[^<]*/)||[""])[0])}

 // --- Rec 3: dead .top CSS removed
 for(const u of ["/terms","/privacy","/contact"]){const r=await req(L.port,"GET",u,H);const css=(r.body.match(/<style[^>]*>[\s\S]*?<\/style>/g)||[]).join("");
  ok(!/\.top\b/.test(css)&&!/class="[^"]*\btop\b/.test(r.body),"Rec 3: "+u+" has no .top CSS rules",(css.match(/[^{}]*\.top\b[^{]*\{/g)||[]).join(" | "))}

 // --- Rec 4: hero width/height 1280x960
 for(const id of ["p1","p2","p3","p4"]){const {c,p}=await pg(1440,"/project/"+id);
  const o=await p.evaluate(()=>{const im=document.querySelector(".upj-art img.pj64");return im&&{w:im.getAttribute("width"),h:im.getAttribute("height"),nw:im.naturalWidth,nh:im.naturalHeight}});
  ok(o&&o.w==="1280"&&o.h==="960"&&Math.abs(o.nw/o.nh-1280/960)<0.01,"Rec 4: /project/"+id+" hero img declares width=1280 height=960 (4:3 like the photo)",J(o));
  await c.close()}

 // --- Polish 1: phase timeline fits phones
 for(const w of [320,390])for(const id of ["p1","p2","p3","p4"]){const {c,p}=await pg(w,"/project/"+id);
  const o=await p.evaluate(()=>{const ol=document.querySelector("ol.utl");if(!ol)return null;const r=ol.getBoundingClientRect();const cut=[...ol.children].filter(li=>{const b=li.getBoundingClientRect();return b.right>Math.min(r.right,innerWidth)+1||b.left<r.left-1}).length;
   const clip=[...ol.querySelectorAll("b")].filter(b=>b.scrollWidth>b.clientWidth+1).length;return{n:ol.children.length,cut,clip,scroll:ol.scrollWidth>ol.clientWidth+1,doc:document.documentElement.scrollWidth}});
  ok(o&&o.n>=4&&o.cut===0&&o.clip===0&&o.doc<=w,"Polish 1: "+w+" /project/"+id+" shows every phase label fully (no sideways scroll)",J(o));
  await c.close()}

 // --- Polish 2: skip link
 for(const u of STATIC)for(const w of [1440,390]){const {c,p}=await pg(w,u);
  const before=await p.evaluate(()=>{const a=document.querySelector("a.c64skip");return a&&a.getBoundingClientRect().right<=0});
  await p.keyboard.press("Tab");
  const f=await p.evaluate(()=>{const a=document.activeElement;const r=a.getBoundingClientRect();return{cls:a.className,href:a.getAttribute("href"),txt:a.textContent.trim(),left:r.left,right:r.right}});
  await p.keyboard.press("Enter");await p.waitForTimeout(200);
  const a=await p.evaluate(()=>document.activeElement.tagName+"#"+document.activeElement.id);
  ok(before===true&&f.cls==="c64skip"&&f.href==="#main"&&f.txt==="Skip to content"&&f.left>=0&&f.right>f.left&&a==="MAIN#main","Polish 2: "+w+" "+u+" skip link hidden until Tab, visible on focus, moves focus to main",J({before,f,a}));
  await c.close()}

 // --- axe-core WCAG A/AA on changed pages
 for(const [w,u] of [[1440,"/project/p1"],[390,"/project/p1"],[320,"/project/p4"],[1440,"/terms"],[390,"/contact"],[390,"/nope-v66-404"]]){
  const {c,p}=await pg(w,u);await p.addScriptTag({content:AXE});
  const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:["wcag2a","wcag2aa","wcag21aa"]})).violations.map(x=>x.id+":"+x.nodes.length));
  ok(!v.length,w+" "+u+": axe-core finds no WCAG A/AA violations",J(v));
  ok(!(errs.get(p)||[]).length,w+" "+u+": no page errors",J(errs.get(p)));
  await c.close()}

}catch(e){ok(false,"crashed: "+(e&&e.stack||e))}finally{try{if(br)await br.close()}catch(e){}for(const s of SERVERS)await stopApp(s);console.log(failed?failed+" FAIL":"ALL PASS");process.exit(failed?1:0)}})();
