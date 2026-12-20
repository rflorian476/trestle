// v65 end-to-end. Self-contained. Covers the v65 round (Dec 18 2026):
// - Version 2.48.0-sawyer & SW cache sawyer-v65
// - SW-150: /find?q=water+heat decodes + as space identically to /find?q=water%20heat (heading, #fq, 5 pros)
// - Polish #1: .brand SVG --mark-bg (#0F2A44) and --mark-key (#C94A12) match favicon.svg
// - Polish #2: #pal8q search palette groups "water heat" into single SERVICES / PRICE GUIDE / PROS sections + fallback
// - Polish #3: /project/p1-p4 hero naturalWidth >= 1200 and hero pill category text WCAG AA contrast >= 4.5:1
// - Polish #4: #sk8 header search link on /terms, /privacy, /contact, and 404 (44x44, aria-keyshortcuts, aria-hidden kbd, name "Search", navigates to /find)
// - Polish #5: /support -> /contact 301 redirect
// - axe-core WCAG A/AA on /project/p1, /terms, /contact, and 404
// Usage: node test/v65-e2e.js
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v65-"));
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
 const pg=async(w,u,h)=>{const c=await br.newContext({viewport:{width:w,height:h||900},bypassCSP:true});const p=await c.newPage();await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(300);return{c,p}};

 // --- Version & SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(4[89]|[5-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports package.json Sawyer version >= 2.48.0-sawyer",J(hz));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(6[5-9]|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v65 or later")}

 // --- Polish #5: /support -> /contact 301 redirect
 {const r=await req(L.port,"GET","/support",H);ok(r.status===301&&r.headers.location==="/contact","/support -> 301 /contact",r.status+" "+r.headers.location);
  const r2=await req(L.port,"GET","/help",H);ok(r2.status===301&&r2.headers.location==="/faq","/help -> 301 /faq still intact",r2.status+" "+r2.headers.location)}

 // --- SW-150: /find?q=water+heat == /find?q=water%20heat
 {const {c:c1,p:p1}=await pg(1440,"/find?q=water+heat");
  const plus=await p1.evaluate(()=>({h1:(document.querySelector("#app h1")||{}).textContent||"",fq:(document.getElementById("fq")||{}).value||"",n:document.querySelectorAll(".pcard").length}));
  await c1.close();
  const {c:c2,p:p2}=await pg(1440,"/find?q=water%20heat");
  const pct=await p2.evaluate(()=>({h1:(document.querySelector("#app h1")||{}).textContent||"",fq:(document.getElementById("fq")||{}).value||"",n:document.querySelectorAll(".pcard").length}));
  await c2.close();
  ok(plus.fq==="water heat"&&!/\+/.test(plus.h1)&&plus.h1===pct.h1&&plus.n===5&&plus.n===pct.n,"SW-150: /find?q=water+heat matches /find?q=water%20heat (heading, #fq, 5 pros)",J({plus,pct}))}

 // --- Polish #1: .brand SVG --mark-bg & --mark-key match favicon.svg
 {const fav=fs.readFileSync(path.join(ROOT,"public/icons/favicon.svg"),"utf8");
  ok(/#0F2A44/i.test(fav)&&/#C94A12/i.test(fav),"favicon.svg uses #0F2A44 and #C94A12");
  const {c,p}=await pg(1440,"/");
  const tok=await p.evaluate(()=>{const cs=getComputedStyle(document.documentElement);const hb=document.querySelector("header .brand");const fb=document.querySelector("footer .brand");const hcs=hb?getComputedStyle(hb):null;const fcs=fb?getComputedStyle(fb):null;
   return{bg:cs.getPropertyValue("--mark-bg").trim().toUpperCase(),key:cs.getPropertyValue("--mark-key").trim().toUpperCase(),hbg:hcs&&hcs.getPropertyValue("--mark-bg").trim().toUpperCase(),hkey:hcs&&hcs.getPropertyValue("--mark-key").trim().toUpperCase(),fline:fcs&&fcs.getPropertyValue("--mark-line").trim().toUpperCase()}});
  ok(tok.bg==="#0F2A44"&&tok.key==="#C94A12"&&tok.hbg==="#0F2A44"&&tok.hkey==="#C94A12"&&tok.fline==="#0F2A44","Polish #1: .brand SVG --mark-bg (#0F2A44), --mark-key (#C94A12), footer --mark-line (#0F2A44)",J(tok));
  await c.close()}

 // --- Polish #2: #pal8q search palette groups results into single section headers
 {const {c,p}=await pg(1440,"/");
  await p.click("#sk8");await p.waitForSelector("#pal8q");
  await p.fill("#pal8q","water heat");await p.waitForTimeout(200);
  const g=await p.evaluate(()=>{const hs=[...document.querySelectorAll("#pal8l .pal8-g")].map(e=>e.textContent.trim().toUpperCase());const opts=[...document.querySelectorAll("#pal8l li[role=option]")].map(e=>e.textContent.trim());return{hs,uniq:[...new Set(hs)],n:opts.length}});
  ok(g.hs.length===g.uniq.length&&g.hs.includes("SERVICES")&&g.hs.includes("PRICE GUIDE")&&g.hs.includes("PROS"),"Polish #2: #pal8q 'water heat' renders each section header once (SERVICES, PRICE GUIDE, PROS)",J(g));
  await p.fill("#pal8q","zzqqxx");await p.waitForTimeout(200);
  const fb=await p.evaluate(()=>document.querySelector("#pal8l [data-v64f]")?.textContent||"");
  ok(/Search pros for "zzqqxx"/.test(fb),"Polish #2: 'Search pros for' fallback still works",fb);
  await c.close()}

 // --- Polish #3: /project/p1-p4 hero naturalWidth >= 1200 and pill text contrast >= 4.5:1
 for(const id of ["p1","p2","p3","p4"]){
  const {c,p}=await pg(1440,"/project/"+id);
  const res=await p.evaluate(async()=>{
   const im=document.querySelector(".upj-art img.pj64");
   if(im&&!im.complete)await new Promise(r=>{im.onload=r;im.onerror=r;setTimeout(r,3000)});
   const pill=document.querySelector(".upj-in .uh-k");
   const pcs=pill?getComputedStyle(pill):null;
   const parseRgba=s=>{const m=String(s||"").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);return m?[+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]]:null};
   const fg=parseRgba(pcs&&pcs.color),bg=parseRgba(pcs&&pcs.backgroundColor);
   const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)};
   const cr=(a,b)=>{const la=lum(a),lb=lum(b);return(Math.max(la,lb)+0.05)/(Math.min(la,lb)+0.05)};
   // Worst-case effective background: pill composited over white (brightest possible photo spot)
   const effWhite=bg?[0,1,2].map(i=>Math.round(bg[i]*bg[3]+255*(1-bg[3]))):null;
   const effDark=bg?[0,1,2].map(i=>Math.round(bg[i]*bg[3]+12*(1-bg[3]))):null;
   return{nw:im?im.naturalWidth:0,nh:im?im.naturalHeight:0,src:im?im.currentSrc:"",color:pcs&&pcs.color,bg:pcs&&pcs.backgroundColor,crDark:fg&&effDark?+cr(fg,effDark).toFixed(2):0,crWhite:fg&&effWhite?+cr(fg,effWhite).toFixed(2):0};
  });
  ok(res.nw>=1200,"Polish #3: /project/"+id+" hero naturalWidth >= 1200",J(res));
  ok(res.crDark>=4.5&&res.crWhite>=4.5,"Polish #3: /project/"+id+" hero pill category contrast >= 4.5:1 (dark & worst-case white photo)",J(res));
  await c.close()}

 // --- Polish #4: #sk8 header search link on /terms, /privacy, /contact, and 404
 for(const u of ["/terms","/privacy","/contact","/this-page-does-not-exist-v65"]){
  for(const w of [1440,390]){
   const {c,p}=await pg(w,u);
   const nameMatch=await p.getByRole("link",{name:"Search",exact:true}).evaluateAll(els=>els.filter(e=>e.id==="sk8").length);
   const o=await p.evaluate(()=>{const b=document.querySelector("header #sk8");if(!b)return null;const k=b.querySelector("kbd"),r=b.getBoundingClientRect();
    return{href:b.getAttribute("href"),ks:b.getAttribute("aria-keyshortcuts"),kh:k&&k.getAttribute("aria-hidden"),lab:b.getAttribute("aria-label"),w:Math.round(r.width),h:Math.round(r.height)}});
   ok(o&&nameMatch===1&&o.href==="/find"&&o.ks===null&&o.kh===null/* v66: static pages dropped the Ctrl K hint (QA v65 rec. 1) */&&!o.lab&&o.w>=44&&o.h>=44,"Polish #4: "+w+" "+u+" has accessible #sk8 in header (v66: no Ctrl K hint)",J({nameMatch,o}));
   if(w===1440&&u==="/terms"){await p.click("header #sk8");await p.waitForLoadState("networkidle");ok(/\/find$/.test(new URL(p.url()).pathname),"Polish #4: clicking #sk8 on /terms navigates to /find",p.url())}
   await c.close()}}

 // --- axe-core WCAG A/AA on changed pages
 for(const [w,u] of [[1440,"/project/p1"],[390,"/project/p1"],[1440,"/terms"],[390,"/contact"],[390,"/nope-v65-404"]]){
  const {c,p}=await pg(w,u);await p.addScriptTag({content:AXE});
  const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:["wcag2a","wcag2aa","wcag21aa"]})).violations.map(x=>x.id+":"+x.nodes.length));
  ok(!v.length,w+" "+u+": axe-core finds no WCAG A/AA violations",J(v));
  await c.close()}

}catch(e){ok(false,"crashed: "+(e&&e.stack||e))}finally{try{if(br)await br.close()}catch(e){}for(const s of SERVERS)await stopApp(s);console.log(failed?failed+" FAIL":"ALL PASS");process.exit(failed?1:0)}})();
