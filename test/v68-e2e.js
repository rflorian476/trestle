// v68 end-to-end. Self-contained. Covers the v68 round (Dec 25 2026):
// - Version 2.51.0-sawyer (or later) & SW cache sawyer-v68 (or later)
// - Rec 1: the offline page (.pri/.gh/.btn/.av) and OFF56_BAR use Navy #0F2A44, no #0E1B2B; built app.*.css (and every public css/js bundle) has 0 #0e1b2b
// - Rec 2: /project/* horizontal phase timeline at 390-430px gives neighbouring labels >= 6px clearance (p1 Excavation / Plumbing >= 8px at 390/391),
//   every label fits its column, no overflow, readable size; the vertical stepper below 390px still works
// - axe-core WCAG A/AA on /project/p1 at 389/390/391/414, / and /find at 390
// Usage: node test/v68-e2e.js
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v68-"));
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
 const errs=new WeakMap();
 const pg=async(w,u,h)=>{const c=await br.newContext({viewport:{width:w,height:h||900},bypassCSP:true});const p=await c.newPage();const e=[];errs.set(p,e);p.on("pageerror",x=>e.push(String(x)));await p.goto(L.B+u,{waitUntil:"networkidle"});await p.waitForTimeout(300);return{c,p}};
 const OLD=/#0E1B2B/i;

 // --- Version & SW cache
 const sw=await req(L.port,"GET","/sw.js");
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(5[1-9]|[6-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports package.json Sawyer version >= 2.51.0-sawyer",J({hz,pk:pk.version}));
  ok(sw.status===200&&/const C="sawyer-v(6[89]|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v68 or later",(sw.body.match(/const C="[^"]*"/)||[""])[0])}

 // --- Rec 1: offline page + OFF56_BAR use Navy #0F2A44, no #0E1B2B anywhere in what the worker serves
 {const off=require(path.join(ROOT,"lib/offline56.js")).page("Sawyer");
  ok(!OLD.test(off),"Rec 1: offline page HTML/CSS has no #0E1B2B",(off.match(/.{0,60}#0E1B2B.{0,20}/i)||[""])[0]);
  for(const [n,re] of [[".pri background",/\.pri\{background:#0F2A44/],[".gh color",/\.gh\{[^}]*color:#0F2A44/],[".btn border",/\.btn\{[^}]*border:1px solid #0F2A44/],[".av background",/\.av\{[^}]*background:#0F2A44/]])ok(re.test(off),"Rec 1: offline page "+n+" is #0F2A44");
  ok(!OLD.test(sw.body),"Rec 1: /sw.js (offline page, OFF56_BAR) has no #0E1B2B",(sw.body.match(/.{0,60}#0E1B2B.{0,20}/i)||[""])[0]);
  const m=/OFF56_BAR=("(?:[^"\\]|\\.)*")/.exec(sw.body);const bar=m?JSON.parse(m[1]):"";
  ok(/id="off56b"/.test(bar)&&/background:#0F2A44/.test(bar)&&!OLD.test(bar),"Rec 1: OFF56_BAR background is #0F2A44",bar.slice(0,120));
  const srv=fs.readFileSync(path.join(ROOT,"server.js"),"utf8"),lib=fs.readFileSync(path.join(ROOT,"lib/offline56.js"),"utf8");
  ok(!OLD.test(srv)&&!OLD.test(lib),"Rec 1: server.js and lib/offline56.js have no #0E1B2B");
  // rendered offline page: computed colours and AA contrast
  const c=await br.newContext({viewport:{width:390,height:844}});const p=await c.newPage();await p.setContent(off,{waitUntil:"load"});
  const o=await p.evaluate(()=>{const g=s=>{const e=document.querySelector(s);return e&&getComputedStyle(e)};const pri=g(".pri"),gh=g(".gh");return{pri:pri&&pri.backgroundColor,priFg:pri&&pri.color,gh:gh&&gh.color,body:getComputedStyle(document.body).color}});
  ok(o.pri==="rgb(15, 42, 68)"&&o.gh==="rgb(15, 42, 68)"&&o.body==="rgb(15, 42, 68)","Rec 1: rendered offline page Try again / Home / body are Navy #0F2A44",J(o));
  const lum=h=>{const [r,g,b]=h.match(/\d+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b};
  const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  ok(cr(o.priFg,o.pri)>=4.5,"Rec 1: Try again button text contrast >= 4.5:1 ("+cr(o.priFg,o.pri).toFixed(2)+":1)");
  await c.close()}

 // --- Rec 1: built CSS/JS bundles have zero #0e1b2b
 {const idx=await req(L.port,"GET","/",{Accept:"text/html"});const app=(idx.body.match(/\/css\/app\.[0-9a-f]+\.css/)||[])[0];
  ok(!!app,"index.html links a hashed /css/app.*.css",app);
  if(app){const css=await req(L.port,"GET",app);ok(css.status===200&&css.body.length>10000&&!(css.body.match(/#0e1b2b/gi)||[]).length,"Rec 1: built "+app+" has 0 #0e1b2b",(css.body.match(/#0e1b2b/gi)||[]).length)}
  for(const d of ["public/css","public/js"])for(const f of fs.readdirSync(path.join(ROOT,d))){const t=fs.readFileSync(path.join(ROOT,d,f),"utf8");if(OLD.test(t))ok(false,"Rec 1: "+d+"/"+f+" still has #0e1b2b")}
  ok(!OLD.test(idx.body),"Rec 1: index.html has no #0e1b2b");
  for(const f of fs.readdirSync(path.join(ROOT,"src")).filter(f=>/\.(css|js|html)$/.test(f))){const t=fs.readFileSync(path.join(ROOT,"src",f),"utf8");if(OLD.test(t)||/rgba\(14, ?27, ?43/.test(t))ok(false,"Rec 1: src/"+f+" still has #0E1B2B / rgba(14,27,43)")}
  ok(true,"Rec 1: src/, public/css and public/js scanned for #0E1B2B")}

 // --- Rec 2: horizontal timeline breathing room at 390-430px
 const probe=ol=>{const out=[];[...ol.children].forEach((li,i)=>{const e=li.querySelector("b");if(!e)return;const ls=[];const wk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;
   while(n=wk.nextNode()){const t=n.textContent;for(let k=0;k<t.length;k++){if(!t[k].trim())continue;const r=document.createRange();r.setStart(n,k);r.setEnd(n,k+1);const b=r.getBoundingClientRect();let X=ls.find(l=>Math.abs(l.top-b.top)<3);if(!X){X={top:b.top,bottom:b.bottom,left:b.left,right:b.right};ls.push(X)}X.left=Math.min(X.left,b.left);X.right=Math.max(X.right,b.right);X.bottom=Math.max(X.bottom,b.bottom)}}
   const rg=document.createRange();rg.selectNodeContents(e);const tw=rg.getBoundingClientRect();const bx=e.getBoundingClientRect();
   out.push({i,ls,box:bx,fit:tw.left>=bx.left-0.5&&tw.right<=bx.right+0.5,fs:parseFloat(getComputedStyle(e).fontSize)})});
  const bad=[];let minH=1e9;
  for(let a=0;a<out.length;a++)for(let b=a+1;b<out.length;b++){const A=out[a].box,B=out[b].box;
   if(A.left<B.right-0.5&&B.left<A.right-0.5){const g=Math.max(A.top,B.top)-Math.min(A.bottom,B.bottom);if(g<8)bad.push(a+"/"+b+" boxes overlap horizontally, vertical gap "+g.toFixed(1))}
   else if(A.top<B.bottom-0.5&&B.top<A.bottom-0.5){const g=Math.max(A.left,B.left)-Math.min(A.right,B.right);minH=Math.min(minH,g);if(g<6)bad.push(a+"/"+b+" side by side, box gap "+g.toFixed(1))}}
  for(let a=0;a<out.length;a++)for(let b=a+1;b<out.length;b++)for(const A of out[a].ls)for(const B of out[b].ls){if(A.top<B.bottom-1&&B.top<A.bottom-1){const g=Math.max(A.left,B.left)-Math.min(A.right,B.right);if(g<6)bad.push("lines "+a+"/"+b+" hgap "+g.toFixed(1))}}
  return{n:out.length,dir:getComputedStyle(ol).flexDirection,bad,minH:minH===1e9?null:+minH.toFixed(1),unfit:out.filter(o=>!o.fit).map(o=>o.i),minFs:Math.min(...out.map(o=>o.fs)),
   outside:out.filter(o=>o.box.right>innerWidth+0.5||o.box.left<-0.5).length,doc:document.documentElement.scrollWidth,olScroll:ol.scrollWidth>ol.clientWidth+1}};
 const run=async(w,id)=>{const {c,p}=await pg(w,"/project/"+id);const o=await p.evaluate(fn=>{const ol=document.querySelector("ol.utl");return ol?(0,eval)("("+fn+")")(ol):null},probe.toString());return{c,p,o}};
 for(const w of [390,391,400,414,430])for(const id of ["p1","p2","p3","p4"]){const {c,p,o}=await run(w,id);
  ok(o&&o.dir==="row"&&o.n>=4,"Rec 2: "+w+" /project/"+id+" keeps the horizontal timeline",J(o));
  ok(o&&!o.bad.length&&o.minH!==null&&o.minH>=6,"Rec 2: "+w+" /project/"+id+" neighbouring phase labels have >= 6px horizontal clearance (min "+(o&&o.minH)+"px), no overlap",J(o&&o.bad));
  ok(o&&!o.unfit.length&&o.outside===0&&o.doc<=w&&!o.olScroll,"Rec 2: "+w+" /project/"+id+" every label fits its column, nothing outside the viewport, no horizontal overflow",J(o));
  ok(o&&o.minFs>=12,"Rec 2: "+w+" /project/"+id+" labels stay readable (font-size >= 12px)",o&&o.minFs);
  if(id==="p1"&&(w===390||w===391))await p.screenshot({path:path.join(os.tmpdir(),"v68-tl-p1-"+w+".png")});
  await c.close()}
 // p1 at 390/391 specifically: Excavation vs Plumbing & electrical rough-in, comfortable (>= 8px) gap
 for(const w of [390,391]){const {c,p}=await pg(w,"/project/p1");
  const g=await p.evaluate(()=>{const bs=[...document.querySelectorAll("ol.utl li b")];const x=bs.find(b=>/^Excavation/.test(b.textContent)),y=bs.find(b=>/^Plumbing/.test(b.textContent));if(!x||!y)return null;return +(y.getBoundingClientRect().left-x.getBoundingClientRect().right).toFixed(1)});
  ok(g!==null&&g>=8,"Rec 2: "+w+" /project/p1 Excavation / Plumbing & electrical rough-in box gap is >= 8px (was ~0.7px in v67)",g);
  await c.close()}
 // the vertical stepper below 390px still works
 for(const w of [320,375,389])for(const id of ["p1","p4"]){const {c,o}=await run(w,id);
  ok(o&&o.dir==="column"&&o.n>=4&&!o.bad.length&&o.outside===0&&o.doc<=w&&!o.olScroll,"Rec 2: "+w+" /project/"+id+" is the vertical stepped timeline with no overlap or overflow",J(o));
  await c.close()}
 // 480px and desktop unchanged: horizontal, no overflow
 for(const w of [480,1440]){const {c,o}=await run(w,"p1");ok(o&&o.dir==="row"&&o.n===5&&!o.bad.length&&o.doc<=w,"Rec 2: "+w+" /project/p1 horizontal timeline, no overlap",J(o));await c.close()}

 // --- axe-core WCAG A/AA
 for(const [w,u] of [[390,"/project/p1"],[391,"/project/p1"],[414,"/project/p1"],[389,"/project/p1"],[390,"/"],[390,"/find"]]){
  const {c,p}=await pg(w,u);await p.addScriptTag({content:AXE});
  const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:["wcag2a","wcag2aa","wcag21aa"]})).violations.map(x=>x.id+":"+x.nodes.length));
  ok(!v.length,w+" "+u+": axe-core finds no WCAG A/AA violations",J(v));
  ok(!(errs.get(p)||[]).length,w+" "+u+": no page errors",J(errs.get(p)));
  await c.close()}

}catch(e){ok(false,"crashed: "+(e&&e.stack||e))}finally{try{if(br)await br.close()}catch(e){}for(const s of SERVERS)await stopApp(s);console.log(failed?failed+" FAIL":"ALL PASS");process.exit(failed?1:0)}})();
