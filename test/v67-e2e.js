// v67 end-to-end. Self-contained. Covers the v67 round (Dec 23 2026):
// - Version 2.50.0-sawyer (or later) & SW cache sawyer-v67 (or later)
// - Rec 1: /terms, /privacy, /contact body text is computed Navy #0F2A44, their HTML/CSS has no #0E1B2B, and the dead base .brand rule is gone
// - Rec 2: /project/* phase timeline below 390px is a vertical stepped timeline; at 320 and 375px labels don't overlap and have breathing room, no horizontal overflow; 390px+ keeps the horizontal timeline
// - Rec 3: the 404 page's Skip to content link shows a 3px solid #1D4E89 focus outline with offset (same as legal/contact)
// - axe-core WCAG A/AA on /project/p1 at 320, /terms and 404
// Usage: node test/v67-e2e.js
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["CONTACT_TO","NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v67-"));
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

 // --- Version & SW cache
 {const hz=(await req(L.port,"GET","/healthz")).json||{};const pk=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8"));
  ok(/^2\.(50|5[1-9]|[6-9]\d)\.\d+-sawyer$/.test(hz.v||"")&&hz.v===pk.version+"-sawyer","healthz reports package.json Sawyer version >= 2.50.0-sawyer",J({hz,pk:pk.version}));
  const sw=await req(L.port,"GET","/sw.js");ok(sw.status===200&&/const C="sawyer-v(6[7-9]|[7-9]\d)"/.test(sw.body),"service worker cache is sawyer-v67 or later",(sw.body.match(/const C="[^"]*"/)||[""])[0])}

 // --- Rec 1: palette unification on legal/contact pages
 for(const u of ["/terms","/privacy","/contact"]){const r=await req(L.port,"GET",u,H);
  const css=(r.body.match(/<style[^>]*>[\s\S]*?<\/style>/g)||[]).join("");
  ok(r.status===200&&!/#0E1B2B/i.test(r.body),"Rec 1: "+u+" HTML/CSS has no #0E1B2B",(r.body.match(/.{0,60}#0E1B2B.{0,30}/i)||[""])[0]);
  ok(!/(^|[},])\s*\.brand\s*\{/.test(css)&&/header\.c64h \.brand\{/.test(css),"Rec 1: "+u+" has no dead base .brand rule (header.c64h .brand stays)");
  for(const w of [1440,390]){const {c,p}=await pg(w,u);
   const o=await p.evaluate(()=>{const b=getComputedStyle(document.body),br=document.querySelector("header.c64h .brand");return{body:b.color,brand:br&&getComputedStyle(br).color}});
   ok(o.body==="rgb(15, 42, 68)"&&o.brand==="rgb(15, 42, 68)","Rec 1: "+w+" "+u+" computed body and brand text color is Navy #0F2A44",J(o));
   await c.close()}}

 // --- Rec 2: phase timeline breathing room on very narrow phones
 const lines=ol=>{const out=[];[...ol.children].forEach((li,i)=>{const e=li.querySelector("b");if(!e)return;const ls=[];const wk=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);let n;
   while(n=wk.nextNode()){const t=n.textContent;for(let k=0;k<t.length;k++){if(!t[k].trim())continue;const r=document.createRange();r.setStart(n,k);r.setEnd(n,k+1);const b=r.getBoundingClientRect();let X=ls.find(l=>Math.abs(l.top-b.top)<3);if(!X){X={top:b.top,bottom:b.bottom,left:b.left,right:b.right};ls.push(X)}X.left=Math.min(X.left,b.left);X.right=Math.max(X.right,b.right);X.bottom=Math.max(X.bottom,b.bottom)}}
   out.push({i,ls,box:e.getBoundingClientRect()})});
  const bad=[];let minV=1e9;
  for(let a=0;a<out.length;a++)for(let b=a+1;b<out.length;b++){const A=out[a].box,B=out[b].box;
   if(A.left<B.right-0.5&&B.left<A.right-0.5){const g=Math.max(A.top,B.top)-Math.min(A.bottom,B.bottom);minV=Math.min(minV,g);if(g<8)bad.push(a+"/"+b+" vertical gap "+g.toFixed(1))}
   else if(A.top<B.bottom-0.5&&B.top<A.bottom-0.5){const g=Math.max(A.left,B.left)-Math.min(A.right,B.right);if(g<8)bad.push(a+"/"+b+" side by side, gap "+g.toFixed(1))}}
  // glyph-level: no two label lines from different phases may sit side by side within 6px
  for(let a=0;a<out.length;a++)for(let b=a+1;b<out.length;b++)for(const A of out[a].ls)for(const B of out[b].ls){if(A.top<B.bottom-1&&B.top<A.bottom-1){const g=Math.max(A.left,B.left)-Math.min(A.right,B.right);if(g<6)bad.push("lines "+a+"/"+b+" hgap "+g.toFixed(1))}}
  const outside=out.filter(o=>o.box.right>innerWidth+0.5||o.box.left<-0.5).length;
  return{n:out.length,dir:getComputedStyle(ol).flexDirection,bad,minV:minV===1e9?null:+minV.toFixed(1),outside,doc:document.documentElement.scrollWidth,olScroll:ol.scrollWidth>ol.clientWidth+1}};
 for(const w of [320,360,375])for(const id of ["p1","p2","p3","p4"]){const {c,p}=await pg(w,"/project/"+id);
  const o=await p.evaluate(fn=>{const ol=document.querySelector("ol.utl");return ol?(0,eval)("("+fn+")")(ol):null},lines.toString());
  ok(o&&o.n>=4&&o.dir==="column"&&!o.bad.length&&o.outside===0&&o.doc<=w&&!o.olScroll,"Rec 2: "+w+" /project/"+id+" phase labels are stacked vertically with breathing room, no overlap, no horizontal overflow",J(o));
  await c.close()}
 for(const w of [390,1440]){const {c,p}=await pg(w,"/project/p1");
  const o=await p.evaluate(()=>{const ol=document.querySelector("ol.utl");return ol&&{dir:getComputedStyle(ol).flexDirection,n:ol.children.length,doc:document.documentElement.scrollWidth}});
  ok(o&&o.dir==="row"&&o.n===5&&o.doc<=w,"Rec 2: "+w+" /project/p1 keeps the horizontal timeline",J(o));
  await c.close()}

 // --- Rec 3: 404 skip link focus ring
 for(const u of ["/this-page-does-not-exist-v67","/pro/nonexistent-v67","/terms","/contact"])for(const w of [1440,390]){const {c,p}=await pg(w,u);
  await p.keyboard.press("Tab");
  const o=await p.evaluate(()=>{const a=document.activeElement,s=getComputedStyle(a);return{cls:a.className,fv:a.matches(":focus-visible"),style:s.outlineStyle,w:s.outlineWidth,color:s.outlineColor,off:s.outlineOffset}});
  ok(o.cls==="c64skip"&&o.fv&&o.style==="solid"&&o.w==="3px"&&o.color==="rgb(29, 78, 137)"&&parseFloat(o.off)>0,"Rec 3: "+w+" "+u+" Skip to content focus outline is 3px solid #1D4E89 with offset",J(o));
  await c.close()}

 // --- axe-core WCAG A/AA on changed pages
 for(const [w,u] of [[320,"/project/p1"],[375,"/project/p1"],[1440,"/project/p1"],[390,"/terms"],[390,"/contact"],[390,"/nope-v67-404"]]){
  const {c,p}=await pg(w,u);await p.addScriptTag({content:AXE});
  const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:["wcag2a","wcag2aa","wcag21aa"]})).violations.map(x=>x.id+":"+x.nodes.length));
  ok(!v.length,w+" "+u+": axe-core finds no WCAG A/AA violations",J(v));
  ok(!(errs.get(p)||[]).length,w+" "+u+": no page errors",J(errs.get(p)));
  await c.close()}

}catch(e){ok(false,"crashed: "+(e&&e.stack||e))}finally{try{if(br)await br.close()}catch(e){}for(const s of SERVERS)await stopApp(s);console.log(failed?failed+" FAIL":"ALL PASS");process.exit(failed?1:0)}})();
