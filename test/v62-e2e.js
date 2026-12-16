// v62 end-to-end. Self-contained. Covers the v62 round:
// (1) SW-121: Plus Jakarta Sans has a metric-matched local fallback ("Plus Jakarta Sans Fallback": size-adjust and
// ascent/descent/line-gap overrides over local Arial/Helvetica/Liberation Sans/Arimo) in every font stack, the inlined
// critical CSS subsets included, and no max-width is left in ch (a ch width follows whichever font is drawing);
// (2) QA v61 idea 2: a per-page CLS budget, < 0.02 with a cold cache and the web fonts arriving after first paint, at 390 and
// 1440, on /, /prices, /jobs, /pros, /post, /estimate, /signup, /myhome and /find; (3) QA v61 idea 3: signed-out /tdash
// shows its heading and sign-in card before the traveler toolkit cards (signed in unchanged); (4) QA v61 observation 2:
// signed-out /newtravel at 390 (844/740/664 tall) keeps the whole sign-in card above the phone tab bar at top scroll.
// Usage: node test/v62-e2e.js [shots dir]
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v62-"));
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
(async()=>{try{
 const L=await startApp();SERVERS.push(L);
 const H={Accept:"text/html"};
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v62-shots-"));fs.mkdirSync(SH,{recursive:true});
 const F62=require(path.join(ROOT,"lib/font62.js"));

 // --- version / SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(4[5-9]|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports the package.json Sawyer version, 2.45.0 or later",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(6[2-9]|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v62 or later")}

 // --- (1) the fallback face is in every stylesheet that sets Plus Jakarta Sans
 const home=(await req(L.port,"GET","/",H)).body;const cssU=(/<link rel="stylesheet" href="(\/css\/app\.[0-9a-f]{10}\.css)">/.exec(home)||[])[1];
 const css=cssU?(await req(L.port,"GET",cssU)).body:"";
 const faces=css.match(/@font-face\{font-family:"?Plus Jakarta Sans Fallback"?;[^}]*\}/g)||[];
 ok(faces.length===F62.FACES.length&&faces.every(f=>/src:local\(/.test(f)&&!/url\(/.test(f)&&/size-adjust:[\d.]+%/.test(f)&&/ascent-override:[\d.]+%/.test(f)&&/descent-override:[\d.]+%/.test(f)&&/line-gap-override:0%/.test(f)),"app.css has the "+F62.FACES.length+" local-only metric-matched fallback faces (size-adjust, ascent/descent/line-gap overrides)",faces.length);
 ok(/local\("?Arial"?\)/.test(css)&&/local\("?Arial Bold"?\)/.test(css)&&/local\("?Helvetica"?\)/.test(css)&&/local\("?Liberation Sans"?\)/.test(css),"the fallback is a local Arial / Helvetica / Liberation Sans (regular and bold), nothing downloaded");
 const toks=(css.match(/--font(-d)?:[^;}]*/g)||[]);
 ok(toks.length>=2&&toks.every(t=>/^--font(-d)?:"Plus Jakarta Sans","Plus Jakarta Sans Fallback",/.test(t)),"--font and --font-d are Plus Jakarta Sans, then the matched fallback",J(toks));
 const lits=(css.match(/font(-family)?:[^;}]*Plus Jakarta Sans[^;}]*/g)||[]).filter(x=>!/^font-family:"?Plus Jakarta Sans"?$/.test(x)&&!/^font-family:"?Plus Jakarta Sans Fallback"?$/.test(x));
 ok(lits.length>0&&lits.every(x=>/Plus Jakarta Sans"?,"?Plus Jakarta Sans Fallback/.test(x)),"every literal Plus Jakarta Sans stack in app.css lists the fallback right after it",J(lits.filter(x=>!/Fallback/.test(x))));
 ok(!/[\d.]ch\b/.test(css.replace(/@font-face\{[^}]*\}/g,"")),"no length in app.css is in ch (a ch width changes when the font swaps); max-widths are in em of Plus Jakarta Sans");
 ok(/\.phx h1\{[^}]*max-width:11\.2em/.test(css)&&/\.uh-s\{[^}]*max-width:40\.99em/.test(css),"the hero max-widths are the same width in em (16ch of the 800 face = 11.2em, 56ch of the 400 face = 40.99em)");
 for(const u of ["/post","/estimate","/signup","/pros","/jobs","/myhome"]){const b=(await req(L.port,"GET",u,H)).body;const st=(/<style id="crit61">([\s\S]*?)<\/style>/.exec(b)||[])[1]||"";
  ok((st.match(/@font-face\{font-family:"?Plus Jakarta Sans Fallback"?;/g)||[]).length===F62.FACES.length&&/--font:"Plus Jakarta Sans","Plus Jakarta Sans Fallback"/.test(st)&&!/[\d.]ch\b/.test(st),u+": the inlined critical subset carries the fallback faces and stack, no ch widths")}
 for(const u of ["/terms","/privacy","/contact"]){const b=(await req(L.port,"GET",u,H)).body;ok(/Plus Jakarta Sans Fallback/.test(b)&&/size-adjust/.test(b),u+": the server page's inline sheet has the fallback too")}

 const br_=await chromium.launch();br=br_;
 const ctxOf=async(w,o)=>br.newContext(Object.assign({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:1,hasTouch:w<500,isMobile:w<500,serviceWorkers:"block"},o||{}));

 // the fallback really resolves to a local face here, and wraps like the web font: with the web fonts blocked, every heading
 // and paragraph on the hero pages has the same height as with them loaded
 {const c=await ctxOf(1440);const p=await c.newPage();await p.route(/\/fonts\/plus-jakarta[^/]*\.woff2/,r=>r.abort());await p.goto(L.B+"/jobs",{waitUntil:"load"});await p.waitForTimeout(500);
  const o=await p.evaluate(async()=>{await document.fonts.ready;return{fb:[...document.fonts].filter(f=>f.family.replace(/"/g,"")==="Plus Jakarta Sans Fallback"&&f.status==="loaded").length,ff:getComputedStyle(document.querySelector("#app h1")).fontFamily}});
  ok(o.fb>=2&&/Plus Jakarta Sans Fallback/.test(o.ff),"with the web fonts unavailable the h1 draws in the local fallback face",J(o));await c.close()}
 const boxes=async(u,w,block)=>{const c=await ctxOf(w);const p=await c.newPage();if(block)await p.route(/\/fonts\/plus-jakarta[^/]*\.woff2/,r=>r.abort());
  await p.goto(L.B+u,{waitUntil:"load"});await p.waitForTimeout(900);
  const r=await p.evaluate(()=>[...document.querySelectorAll("#app h1,#app h2,#app p")].slice(0,40).map(e=>{const b=e.getBoundingClientRect();return[e.tagName+"."+String(e.className||"").split(" ")[0],Math.round(b.height),e.textContent.trim().slice(0,40)]}));await c.close();return r};
 for(const [u,w] of [["/jobs",1440],["/prices",1440],["/prices",390],["/",390],["/",1440],["/jobs",390]]){const a=await boxes(u,w,true),b=await boxes(u,w,false);
  const d=a.filter((x,i)=>b[i]&&x[0]===b[i][0]&&Math.abs(x[1]-b[i][1])>2).map((x,i)=>x);const hero=a.slice(0,3).map((x,i)=>[x[0],x[1],b[i]&&b[i][1]]);
  ok(a.length===b.length&&a.length>0&&a.slice(0,3).every((x,i)=>b[i]&&Math.abs(x[1]-b[i][1])<=2)&&d.length<=1,w+" "+u+": the hero h1 and subtitle wrap to the same number of lines in the fallback as in Plus Jakarta Sans (heights within 2px)",J({hero,d}))}

 // --- (3) QA v61 idea 3 / observation 1: signed-out /tdash starts with its heading and sign-in card, the toolkit follows
 const sigCk=r=>(String(r.headers["set-cookie"]||"").match(/swsid=[^;]+/)||[])[0];
 const order=async(w,ck,via)=>{const c=await ctxOf(w);if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:L.B}])}const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(String(e).slice(0,160)));
  if(via){await p.goto(L.B+"/travel",{waitUntil:"networkidle"});await p.evaluate(()=>go("tdash"))}else await p.goto(L.B+"/tdash",{waitUntil:"networkidle"});
  await p.waitForSelector("#app .v7kit");await p.waitForTimeout(300);
  const o=await p.evaluate(()=>{const t=s=>{const e=document.querySelector(s);return e?Math.round(e.getBoundingClientRect().top+scrollY):null};const h=document.querySelector("#app h1");
   const bar=document.getElementById("mtabs");return{h1:h&&h.textContent.trim(),hy:t("#app h1"),card:t("#app .empty"),cardText:((document.querySelector("#app .empty h2")||{}).textContent||"").trim(),kit:t("#app .v7kit"),kits:document.querySelectorAll("#app .v7kit").length,links:[...document.querySelectorAll("#app .v7kit b")].map(b=>b.textContent),
    signin:!!document.querySelector('#app .empty a.btn.primary[href^="/signup"]'),barTop:bar&&getComputedStyle(bar).display!=="none"?Math.round(bar.getBoundingClientRect().top):null,cardBottom:document.querySelector("#app .empty")?Math.round(document.querySelector("#app .empty").getBoundingClientRect().bottom):null,ow:document.documentElement.scrollWidth>innerWidth+1}});
  return {o,errs,p,c}};
 for(const w of [390,1440])for(const via of [false,true]){const {o,errs,p,c}=await order(w,null,via);
  ok(o.h1==="Traveler dashboard"&&o.cardText==="Sign in to see your dashboard"&&o.signin&&o.kits===1&&o.hy<o.card&&o.card<o.kit&&o.links.join("|")==="Document wallet|Lodging board|Per diem guide"&&!o.ow&&!errs.length,w+" signed-out /tdash"+(via?" (in-app navigation)":"")+": the 'Traveler dashboard' heading and its sign-in card come first, then Document wallet, Lodging board, Per diem guide",J([o,errs]));
  if(w===390&&!via)ok(o.barTop&&o.cardBottom<=o.barTop,"390 signed-out /tdash: the sign-in card is fully above the tab bar at top scroll",J(o));
  if(!via)await p.screenshot({path:path.join(SH,"v62-tdash-signed-out-"+w+".png")});await c.close()}
 {const ck=sigCk(await req(L.port,"POST","/api/login",JH,J({email:"demo-traveler@sawyer.test",password:"sawyer-demo-2026"})));
  const {o,errs,c}=await order(390,ck,false);
  ok(!!ck&&o.kits===1&&o.kit<o.hy&&!o.cardText&&!errs.length,"signed-in /tdash is unchanged: the toolkit still sits on top of the traveler's dashboard",J([!!ck,o,errs]));await c.close()}

 // --- (4) QA v61 observation 2: signed-out /newtravel at 390, the sign-in card clears the phone tab bar at top scroll
 for(const h of [844,740,664]){const c=await ctxOf(390,{viewport:{width:390,height:h}});const p=await c.newPage();await p.goto(L.B+"/newtravel",{waitUntil:"networkidle"});await p.waitForSelector("#app .empty");await p.waitForTimeout(300);
  const o=await p.evaluate(()=>{const e=document.querySelector("#app .empty"),b=document.getElementById("mtabs");const r=e.getBoundingClientRect(),t=b.getBoundingClientRect();const btns=[...e.querySelectorAll(".btn")].map(x=>Math.round(x.getBoundingClientRect().bottom));
   return{y:scrollY,h:(document.querySelector("#app .empty h2")||{}).textContent,card:Math.round(r.bottom),btns,bar:Math.round(t.top),pad:getComputedStyle(e).paddingTop+" "+getComputedStyle(e).paddingBottom,ow:document.documentElement.scrollWidth>innerWidth+1}});
  ok(o.y===0&&o.h==="Sign in to post traveler work"&&o.card<=o.bar-8&&Math.max(...o.btns)<=o.bar-8&&!o.ow,"390x"+h+" signed-out /newtravel: at top scroll the whole sign-in card (buttons included) ends at least 8px above the tab bar",J(o));
  if(h===664){await p.screenshot({path:path.join(SH,"v62-newtravel-390x664.png")});
   const f=await p.evaluate(()=>{document.documentElement.style.scrollBehavior="auto";const a=document.querySelector('#app .empty a.btn[href="/travel"]'),bar=document.getElementById("mtabs");scrollTo(0,0);const y0=scrollY;
    // push the card down under the bar, then focus its last button the way Tab would
    const sp=document.createElement("div");sp.id="v62sp";sp.style.height="300px";document.querySelector("#app .empty").before(sp);a.focus();
    return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const x=a.getBoundingClientRect();const res={moved:scrollY-y0,bottom:Math.round(x.bottom),bar:Math.round(bar.getBoundingClientRect().top),act:document.activeElement===a};sp.remove();r(res)})))});
   ok(f.act&&f.moved>0&&f.bottom<=f.bar-8,"390x664: a sign-in card button focused while under the tab bar scrolls fully clear of it (scroll-padding + scroll-margin)",J(f))}
  await c.close()}
 {const c=await ctxOf(1440);const p=await c.newPage();await p.goto(L.B+"/newtravel",{waitUntil:"networkidle"});await p.waitForSelector("#app .empty");
  const pad=await p.evaluate(()=>getComputedStyle(document.querySelector("#app .empty")).padding);ok(pad==="48px 24px","1440 /newtravel: the desktop sign-in card keeps its 48px padding",pad);await c.close()}

 // --- (2) CLS budget, cold cache, fonts late
 const PAGES=["/","/prices","/jobs","/pros","/post","/estimate","/signup","/myhome","/find"];const rows={};
 for(const u of PAGES)for(const w of [390,1440])for(const delay of [0,700]){const c=await ctxOf(w);const p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(String(e).slice(0,160)));
  if(delay)await p.route(/\/fonts\/[^/]*\.woff2/,async r=>{await new Promise(z=>setTimeout(z,delay));await r.continue().catch(()=>{})});
  await p.addInitScript(()=>{window.__cls62=0;window.__ls62=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput){window.__cls62+=e.value;window.__ls62.push([+e.value.toFixed(4),Math.round(e.startTime)])}}).observe({type:"layout-shift",buffered:true})}catch(e){}
   requestAnimationFrame(()=>{window.__early62=[...document.fonts].filter(f=>f.family.replace(/"/g,"")==="Plus Jakarta Sans"&&f.status==="loaded").length})});
  await p.goto(L.B+u,{waitUntil:"load"});await p.waitForTimeout(1800+delay);
  const o=await p.evaluate(()=>({cls:+window.__cls62.toFixed(4),ls:window.__ls62,early:window.__early62,late:[...document.fonts].filter(f=>f.family.replace(/"/g,"")==="Plus Jakarta Sans"&&f.status==="loaded").length,app:typeof render==="function"}));
  rows[u+"@"+w+(delay?"+fonts"+delay:"")]=o.cls;
  ok(o.cls<0.02&&o.app&&!errs.length&&(!delay||(o.early===0&&o.late>=1)),w+" "+u+(delay?" (web fonts "+delay+"ms late, first paint in the fallback)":" (cold cache)")+": CLS "+o.cls+" < 0.02, the app mounts, no page errors",J([o,errs]));
  if(delay&&(u==="/jobs"||u==="/prices"||u==="/"))await p.screenshot({path:path.join(SH,"v62-cls"+u.replace(/\W/g,"_")+"-"+w+".png")});await c.close()}
 console.log("CLS "+J(rows));

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v62-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
