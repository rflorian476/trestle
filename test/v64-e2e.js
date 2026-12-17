// v64 end-to-end. Self-contained. Covers the v64 round (QA v62 swarm batch 3 + facelift, Dec 17 2026): version/SW; SW-131 friendly
// 301s and SW-147 /login -> /signup?mode=signin titled "Sign in"; SW-146 full chrome on /terms, /privacy, /contact and the 404s;
// SW-132 /pro/<id> noscript; favicon colors; SW-144 unique, trade-accurate /find photos + trust line + card styling; Home with no
// repeated photo and the unified accent/star tokens (SW-149); SW-145 real project photos; SW-143 service-aware search with a
// fallback; SW-148 tab bar on signed-out /msgs; SW-129 maxlength in markup and /find h1 wrapping; axe on the changed pages.
// Usage: node test/v64-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v64-"));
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

const SERVERS=[];let br=null;
const AXE=fs.readFileSync(require.resolve("axe-core/axe.min.js"),"utf8");

(async()=>{try{
 const L=await startApp();SERVERS.push(L);const H={Accept:"text/html"};
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v64-shots-"));fs.mkdirSync(SH,{recursive:true});
 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(4[7-9]|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.47.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(6[4-9]|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v64 or later")}
 // --- SW-131 friendly redirects, SW-147 /login
 for(const [u,to] of [["/help","/faq"],["/messages","/msgs"],["/dashboard","/account"],["/settings","/account"],["/services","/hire"],["/how-it-works","/"],["/categories","/find"],["/legal","/terms"],["/help/?x=1","/faq?x=1"],["/login","/signup?mode=signin"],["/login?next=/bills","/signup?mode=signin&next=/bills"],["/signin","/signup?mode=signin"]]){
  const r=await req(L.port,"GET",u,H);ok(r.status===301&&r.headers.location===to,u+" -> 301 "+to,r.status+" "+r.headers.location)}
 {const r=await req(L.port,"GET","/signup?mode=signin",H);ok(r.status===200&&/<title>Sign in · Sawyer<\/title>/.test(r.body),"/signup?mode=signin is titled 'Sign in · Sawyer'");
  const s=await req(L.port,"GET","/signup",H);ok(/<title>Sign up · Sawyer<\/title>/.test(s.body),"/signup keeps 'Sign up · Sawyer'")}
 // --- SW-146 chrome on legal, contact, 404
 for(const u of ["/terms","/privacy","/contact"]){const b=(await req(L.port,"GET",u,H)).body;
  ok(/class="c64bar"/.test(b)&&/<header class="c64h">/.test(b)&&/<nav class="c64nav" aria-label="Main">/.test(b)&&/<nav class="c64tabs"/.test(b)&&/<footer class="c64f">/.test(b)&&/href="\/find"/.test(b)&&/href="\/join"/.test(b),u+": full site chrome (beta strip, main nav, phone tab bar, navy footer)");
  ok(!/Why '\+esc/.test(b)&&/Why Sawyer/.test(b),u+": footer text rendered");ok(/#C94A12/.test(b)&&!/fill="#B5532F"/.test(b),u+": logo chimney uses the unified accent")}
 {const r=await req(L.port,"GET","/this-page-does-not-exist-qa",H);ok(r.status===404&&/<header class="c64h">/.test(r.body)&&/action="\/find"/.test(r.body)&&/role="search"/.test(r.body)&&/href="\/prices"/.test(r.body)&&/noindex/.test(r.body),"404: site chrome, a search box and popular links, still noindex")
  const pr=await req(L.port,"GET","/pro/zzz999",H);ok(pr.status===404&&/That pro profile isn't on Sawyer/.test(pr.body)&&/c64h/.test(pr.body),"/pro/<unknown>: 404 with chrome")}
 // --- SW-132 retest: /pro/<id> noscript
 {const b=(await req(L.port,"GET","/pro/c1",H)).body;ok(/<noscript><div class="wrap ns63"[^]*href="\/p\/c1"/.test(b),"/pro/c1 has a noscript note linking the server-rendered /p/c1")}
 // --- favicon colors
 {const f=fs.readFileSync(path.join(ROOT,"public/icons/favicon.svg"),"utf8");ok(/#0F2A44/.test(f)&&/#C94A12/.test(f)&&!/#0E1B2B|#B5532F/.test(f),"favicon.svg uses navy #0F2A44 and accent #C94A12")}
 br=await chromium.launch();
 const pg=async(w,u)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},serviceWorkers:"block",bypassCSP:true});const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(String(e)));await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(400);return {c,p,errs}};
 // --- SW-144 /find photos: no repeats, never the house photo for unrelated trades, labels honest
 for(const w of [1440,390]){const {c,p,errs}=await pg(w,"/find");
  const d=await p.evaluate(()=>[...document.querySelectorAll(".pcard")].map(k=>{const i=k.querySelector(".pc-img img");return{src:(i.getAttribute("src")||"").replace(/-sm\.webp$/,".webp"),ex:(k.querySelector(".v19-ex")||{}).textContent||"",trade:(k.querySelector(".pc-body p.muted")||{}).textContent||""}}));
  const srcs=d.map(x=>x.src);ok(d.length>=10&&new Set(srcs).size===srcs.length,w+" /find: every card photo is different ("+d.length+" cards)",J(srcs));
  ok(!d.some(x=>/home-ext/.test(x.src)&&/^(Excavation|Carpentry|Concrete)/.test(x.trade)),w+" /find: no house-at-dusk photo for Excavation, Carpentry or Concrete",J(d));
  ok(d.every(x=>/^Example of .+ work$/.test(x.ex)),w+" /find: example photos stay labeled");
  const t=await p.evaluate(()=>[...document.querySelectorAll(".pcard .tr64")].map(u=>u.textContent));ok(t.length>=8&&t.some(x=>/Licensed/.test(x)&&/Insured/.test(x))&&t.some(x=>/verified review/.test(x)),w+" /find: cards carry the trust line",J(t.slice(0,3)));
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);ok(!ov&&!errs.length,w+" /find: no overflow, no page errors",J(errs));
  if(w===1440){const sh=await p.evaluate(()=>{const k=document.querySelector(".pcard.ecard");const s=getComputedStyle(k);return s.borderTopWidth+" "+s.borderRadius+" "+(s.boxShadow!=="none")});ok(/^1px 18px true$/.test(sh),"1440 /find: card border, 18px radius and shadow",sh);await p.screenshot({path:path.join(SH,"v64-find-1440.png")})}
  await c.close()}
 // --- Home: no photo twice (outside the trade tiles), CTA photos, stars + accent contrast
 {const {c,p,errs}=await pg(1440,"/");await p.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=700){scrollTo(0,y);await new Promise(r=>setTimeout(r,40))}});await p.waitForTimeout(300);
  const s=await p.evaluate(()=>[...document.querySelectorAll("img")].filter(i=>!i.closest(".v4cat")&&!/Electrician installing/.test(i.alt)).map(i=>(i.getAttribute("src")||"").replace(/-(sm|md)\.webp$/,".webp")));
  ok(s.length>=10&&new Set(s).size===s.length&&s.filter(x=>/pro-1\.webp/.test(x)).length===1,"home: no photo appears twice (pro-1 once)",J(s));
  const col=await p.evaluate(()=>{const g=e=>e?getComputedStyle(e):null;const b=document.querySelector(".v4btn-acc"),st=document.querySelector(".t6rs");return{b:g(b)&&g(b).backgroundColor,st:g(st)&&g(st).color,brass:getComputedStyle(document.documentElement).getPropertyValue("--brass").trim(),star:getComputedStyle(document.documentElement).getPropertyValue("--star").trim()}});
  ok(col.b==="rgb(201, 74, 18)"&&col.st==="rgb(180, 83, 9)"&&/C94A12/i.test(col.brass)&&/B45309/i.test(col.star),"home: accent button #C94A12, stars #B45309, tokens unified",J(col));
  ok(await p.evaluate(()=>document.querySelectorAll(".v4pro .tr64").length>=2),"home: top-rated pro cards show trust checks");ok(!errs.length,"home: no page errors",J(errs));await c.close()}
 // --- SW-145 projects: real photos
 for(const u of ["/projects","/project/p1","/project/p2","/project/p4"]){const {c,p,errs}=await pg(1440,u);
  const d=await p.evaluate(()=>({img:[...document.querySelectorAll("img.pj64")].map(i=>({s:i.getAttribute("src"),ok:i.complete&&i.naturalWidth>0,alt:i.alt})),big:[...document.querySelectorAll("#app svg")].filter(s=>s.getBoundingClientRect().width>360).length}));
  ok(d.img.length>=(u==="/projects"?4:1)&&d.img.every(x=>/^\/img\//.test(x.s)&&x.ok&&x.alt.length>10)&&!d.big,u+": real photos load (no big line drawings)",J(d));
  if(u==="/projects"){ok(new Set(d.img.map(x=>x.s)).size===d.img.length,"/projects: each project has its own photo");await p.screenshot({path:path.join(SH,"v64-projects-1440.png")})}
  ok(!errs.length,u+": no page errors",J(errs));await c.close()}
 // --- SW-143 search
 {const {c,p}=await pg(390,"/");await p.click("#sk8");await p.waitForSelector("#pal8q");
  const ph=await p.getAttribute("#pal8q","placeholder"),mx=await p.getAttribute("#pal8q","maxlength");ok(ph==="Search pros, trades or towns"&&mx==="100","signed-out search placeholder fits the visitor, maxlength 100",ph+" "+mx);
  await p.fill("#pal8q","water heat");await p.waitForTimeout(250);const t=await p.evaluate(()=>[...document.querySelectorAll("#pal8l [role=option]")].map(l=>l.innerText.replace(/\s+/g," ")));
  ok(t.some(x=>/^Water heaters Plumbing/.test(x))&&t.some(x=>/Replace a water heater/.test(x))&&t.some(x=>/Plumbing ·/.test(x)&&!/quote|cost|fair/.test(x)),"'water heat' finds the service, the price guide and plumbers",J(t.slice(0,8)));
  await p.screenshot({path:path.join(SH,"v64-search-390.png")});
  await p.fill("#pal8q","plumber");await p.waitForTimeout(200);ok(await p.evaluate(()=>[...document.querySelectorAll("#pal8l [role=option]")].length>=3),"'plumber' matches plumbing results");
  await p.fill("#pal8q","zzqqxx");await p.waitForTimeout(200);ok(await p.evaluate(()=>!!document.querySelector("#pal8l [data-v64f]")),"no match offers 'Search pros for …'");
  await p.keyboard.press("Enter");await p.waitForTimeout(700);ok(/\/find\?q=zzqqxx/.test(p.url()),"Enter on the fallback opens /find?q=",p.url());await c.close()}
 // --- SW-148 tab bar on signed-out /msgs, SW-129 maxlength in markup + heading wrap
 {const {c,p}=await pg(390,"/msgs/a1");ok(await p.evaluate(()=>getComputedStyle(document.getElementById("mtabs")).display!=="none"),"390 signed-out /msgs/a1 keeps the tab bar");await c.close()}
 {const home=(await req(L.port,"GET","/",H)).body;ok(/<input maxlength="100" id="hq"/.test(home),"home search input has maxlength=100 in the first HTML");
  const q="x".repeat(100);const {c,p}=await pg(320,"/find?q="+q);const o=await p.evaluate(()=>{const h=document.querySelector("#app h1");return{w:h.scrollWidth<=h.clientWidth+1,ow:getComputedStyle(h).overflowWrap,mx:(document.getElementById("fq")||{}).maxLength}});
  ok(o.w&&o.ow==="anywhere"&&o.mx===100,"320 /find: a 100-char query wraps inside the h1; #fq maxlength 100",J(o));
  const {c:c2,p:p2}=await pg(390,"/signup?mode=signin");ok(await p2.title()==="Sign in · Sawyer","client keeps 'Sign in · Sawyer' on /signup?mode=signin",await p2.title());await c.close();await c2.close()}
 // --- axe on the changed pages
 for(const [w,u] of [[1440,"/find"],[390,"/"],[1440,"/projects"],[390,"/terms"],[390,"/contact"],[390,"/nope-404"]]){const {c,p}=await pg(w,u);await p.addScriptTag({content:AXE});
  const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:["wcag2a","wcag2aa","wcag21aa"]})).violations.map(x=>x.id+":"+x.nodes.length));ok(!v.length,w+" "+u+": axe-core finds no WCAG A/AA violations",J(v));await c.close()}
}catch(e){ok(false,"crashed: "+(e&&e.stack||e))}finally{try{if(br)await br.close()}catch(e){}for(const s of SERVERS)await stopApp(s);console.log(failed?failed+" FAIL":"ALL PASS");process.exit(failed?1:0)}})();
