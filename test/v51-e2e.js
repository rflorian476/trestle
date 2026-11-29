// v51 end-to-end. Self-contained: starts its own Sawyer server (local test mode, no real email or SMS, payments in test
// mode). Covers health 2.34.0-sawyer / SW cache sawyer-v51 (or later), SW-108 (the service worker must not store a
// signed-in or tokenized page, or any no-store/private response, under "/"; only the public shell lives there; activate
// drops old caches; sign-out clears them), and a regression that fails on the old "put every navigation under /" logic.
// Usage: node test/v51-e2e.js [shots dir]
"use strict";
const {spawn}=require("child_process"),http=require("http"),fs=require("fs"),os=require("os"),path=require("path"),zlib=require("zlib"),vm=require("vm"),{chromium}=require("playwright");
const ROOT=path.join(__dirname,"..");
let failed=0;
const ok=(c,n,extra)=>{console.log((c?"PASS ":"FAIL ")+n+(c||extra===undefined?"":" :: "+String(extra).slice(0,400)));if(!c)failed++};
function freePort(){return new Promise((res,no)=>{const s=http.createServer();s.listen(0,"127.0.0.1",()=>{const p=s.address().port;s.close(()=>res(p))});s.on("error",no)})}
const STRIP=["NODE_ENV","RENDER","AUTH_TEST_MODE","STAFF_DEMO_PASSWORD","RESEND_API_KEY","SENDGRID_API_KEY","EMAIL_FROM","MAIL_FROM","RESEND_API_URL","TWILIO_ACCOUNT_SID","TWILIO_AUTH_TOKEN","TWILIO_FROM","TWILIO_MESSAGING_SERVICE_SID","TEST_NOW","SAWYER_BASE_URL","PUBLIC_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","APPLE_CLIENT_ID","MICROSOFT_CLIENT_ID","FACEBOOK_APP_ID","VAPID_PRIVATE_KEY","VAPID_PUBLIC_KEY","VAPID_SUBJECT","PUSH_DEBUG","PUSH_TEST_ORIGIN","PUSH_RETRY_MS","SAWYER_PERSISTENT","EMAIL_DELIVERY_VERIFIED","SMS_DELIVERY_VERIFIED"];
async function startApp(extra,dir){const port=await freePort();
 const created=!dir;dir=dir||fs.mkdtempSync(path.join(os.tmpdir(),"sawyer-v51-"));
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

const ORIGIN="http://127.0.0.1:1";
const PUBLIC_SHELL='<!doctype html><html><head><title>Find trusted local contractors · Sawyer</title></head><body><h1>Find trusted local contractors</h1><p>Pros pay a flat $20/mo</p></body></html>';
const OFFICE_HTML='<!doctype html><html><head><title>The Office · Sawyer</title></head><body><div id="pre11"><h1>Chen Drywall l51-leak</h1><p>$10,000 net profit</p></div></body></html>';
const DASH_HTML='<!doctype html><html><head><title>Dashboard · Sawyer</title></head><body><div id="pre11"><h1>Welcome back, Chen</h1></div></body></html>';
const INV_HTML='<!doctype html><html><head><title>INV-1001 · Sawyer</title></head><body><div id="paper">Balance $480 due May 1</div></body></html>';
const SIGNED_HOME='<!doctype html><html><head><title>Sawyer</title></head><body><div class="sk11 wrap" aria-hidden="true"></div><!-- signed-in Chen Drywall l51-leak --></body></html>';
const OLD_SW=`const C="sawyer-v50";const SHELL=["/","/icons/icon-192.png","/img/hero.webp","/fonts/plus-jakarta-sans-400.woff2","/fonts/plus-jakarta-sans-800.woff2"];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).catch(()=>{}))});
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);if(u.origin!==location.origin||u.pathname.startsWith("/api/")||u.pathname.startsWith("/auth/"))return;
 if(r.mode==="navigate"){e.respondWith(fetch(r).then(x=>{const y=x.clone();caches.open(C).then(c=>c.put("/",y));return x}).catch(()=>caches.match("/")));return}
 if(/^\\/(img|icons|u|fonts|js|css)\\//.test(u.pathname))e.respondWith(caches.match(r).then(h=>h||fetch(r).then(x=>{if(x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r,y))}return x})))});`;

function headerObj(res){const o={};if(!res||!res.headers)return o;if(typeof res.headers.get==="function"){const cc=res.headers.get("Cache-Control")||res.headers.get("cache-control");if(cc)o["cache-control"]=cc;return o}for(const [k,v] of Object.entries(res.headers))o[k.toLowerCase()]=v;return o}
function makeResponse(body,init){const status=(init&&init.status)||200;const headers=new Headers(init&&init.headers||{});const url=(init&&init.url)||"";const rec={status,headers,body:String(body||""),url};
 const res={ok:status>=200&&status<300,status,url,headers:{get:n=>{const v=headers.get(n);return v==null?null:v},has:n=>headers.has(n)},text:async()=>rec.body,clone(){return makeResponse(rec.body,{status:rec.status,headers,url:rec.url})},arrayBuffer:async()=>Buffer.from(rec.body)};
 return res}
function makeRequest(input,init){if(input&&typeof input==="object"&&input.url&&!init)return input;
 const url=typeof input==="string"?new URL(input,ORIGIN).href:input.url;const i=init||{};
 return{url,method:(i.method||"GET"),mode:i.mode||"cors",credentials:i.credentials||"same-origin",headers:new Headers(i.headers||{}),cache:i.cache||"default"}}

async function loadSW(src,opts){
 const pages=opts&&opts.pages||{};
 const seed=opts&&opts.seed||{}; // cacheName -> {url -> {body,cc}}
 const store=new Map();
 for(const [name,ents] of Object.entries(seed)){const m=new Map();for(const [u,v] of Object.entries(ents))m.set(new URL(u,ORIGIN).href,v);store.set(name,m)}
 const puts=[];
 const listeners={};
 const location={origin:ORIGIN,href:ORIGIN+"/sw.js"};
 const canon=u=>{if(u==null)return ORIGIN+"/";if(typeof u==="object"&&u.url)return new URL(u.url,ORIGIN).href;const s=String(u);if(s==="/"||s==="")return ORIGIN+"/";return new URL(s,ORIGIN).href};
 const fetchImpl=async(input,init)=>{
  const req=makeRequest(input,init);
  const u=new URL(req.url,ORIGIN);
  const rec=typeof (opts&&opts.fetch)==="function"?await opts.fetch(req,u):null;
  if(rec)return rec;
  if((u.pathname==="/"||u.pathname==="/index.html")&&req.credentials==="omit")
   return makeResponse(PUBLIC_SHELL,{status:200,headers:{"Cache-Control":"no-cache","Content-Type":"text/html"},url:ORIGIN+"/"});
  const page=pages[u.pathname]||pages[u.pathname.replace(/\/$/,"")]||pages["*"];
  if(page)return makeResponse(page.body,{status:page.status||200,headers:{"Cache-Control":page.cc||"no-cache","Content-Type":page.type||"text/html"},url:req.url});
  if(/^\/(icons|img|fonts|js|css)\//.test(u.pathname))return makeResponse("asset",{status:200,headers:{"Cache-Control":"public, max-age=86400"},url:req.url});
  return makeResponse("not found",{status:404,headers:{"Cache-Control":"no-store"},url:req.url});
 };
 const cacheAPI=name=>{
  if(!store.has(name))store.set(name,new Map());
  const m=store.get(name);
  return{
   async put(req,res){const url=canon(req);const body=typeof res.text==="function"?await res.clone().text():String(res.body||"");const rec={url,status:res.status||200,cc:(res.headers&&res.headers.get&&(res.headers.get("Cache-Control")||res.headers.get("cache-control")))||"",body};puts.push(Object.assign({cache:name},rec));m.set(url,rec);},
   async addAll(urls){for(const u of urls){const res=await fetchImpl(makeRequest(canon(u),{credentials:"same-origin"}));if(!res.ok)throw new Error("addAll failed "+canon(u));await this.put(u,res)}},
   async match(req){const rec=m.get(canon(req));return rec?makeResponse(rec.body,{status:rec.status,headers:{"Cache-Control":rec.cc},url:rec.url}):undefined},
   async keys(){return[...m.keys()].map(u=>makeRequest(u))}
  };
 };
 const caches={
  open:async name=>cacheAPI(name),
  keys:async()=>[...store.keys()],
  delete:async name=>store.delete(name),
  match:async req=>{for(const m of store.values()){const rec=m.get(canon(req));if(rec)return makeResponse(rec.body,{status:rec.status,headers:{"Cache-Control":rec.cc},url:rec.url})}}
 };
 const claimed={n:0};
 const self={skipWaiting:()=>{},clients:{claim:async()=>{claimed.n++},matchAll:async()=>[],openWindow:async()=>{}},registration:{showNotification:async()=>{},pushManager:{subscribe:async()=>({toJSON:()=>({})})}},addEventListener:(t,fn)=>{ (listeners[t]=listeners[t]||[]).push(fn)}};
 const ctx={self,caches,fetch:fetchImpl,Request:function(i,n){return makeRequest(i,n)},Response:function(b,i){return makeResponse(b,i)},URL,Headers,location,atob,btoa,console,Promise,Map,Set,Object,Array,JSON,String,Date,Math,Error,Uint8Array,setTimeout,clearTimeout};
 ctx.self=self;ctx.caches=caches;ctx.fetch=fetchImpl;ctx.location=location;
 vm.runInNewContext(src+"\n;this.__listeners=self.__L||null;",Object.assign(ctx,{__listeners:null}));
 // rebind listeners from self (already populated)
 async function fire(type,event){const waits=[];const e=Object.assign({waitUntil(p){waits.push(Promise.resolve(p))},respondWith(p){e._resp=Promise.resolve(p)}},event);
  for(const fn of (listeners[type]||[]))fn(e);
  await Promise.all(waits);
  await new Promise(r=>setImmediate(r));
  await new Promise(r=>setImmediate(r));
  const resp=e._resp?await e._resp:undefined;
  await new Promise(r=>setImmediate(r));
  await new Promise(r=>setImmediate(r));
  return resp}
 const dump=()=>{const out=[];for(const [name,m] of store){for(const rec of m.values())out.push(Object.assign({cache:name},rec))}return out};
 return{fire,dump,puts,store,claimed,listeners,fetchImpl};
}

async function boot(sw,extra){const env=await loadSW(sw,extra||{});await env.fire("install",{});await env.fire("activate",{});return env}
async function nav(env,path,mode){return env.fire("fetch",{request:makeRequest(ORIGIN+path,{mode:mode||"navigate",credentials:"same-origin",cache:"no-store"})})}
function docs(dump){return dump.filter(e=>/text\/html/i.test(e.cc) || /<!doctype html/i.test(e.body) || /<html/i.test(e.body) || e.url.endsWith("/") || /\/index\.html$/.test(e.url))}
function hasLeak(dump,needles){const n=needles||["Chen Drywall","$10,000 net profit","Welcome back, Chen","Balance $480"];return dump.filter(e=>n.some(s=>e.body.includes(s)))}

const SERVERS=[];let br=null;
(async()=>{try{
 const run=Math.random().toString(36).slice(2,8);
 const SH=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),"v51-shots-"));fs.mkdirSync(SH,{recursive:true});
 const L=await startApp();SERVERS.push(L);

 // --- release
 const swRes=await req(L.port,"GET","/sw.js");
 const hz=(await req(L.port,"GET","/healthz")).json||{};
 ok(/^2\.(3[4-9]|[4-9]\d)\.\d+-sawyer$/.test(hz.v||""),"healthz reports a Sawyer version from 2.34.0 on",J(hz));
 ok(swRes.status===200&&/const C="sawyer-v(5[1-9]|[6-9]\d)"/.test(swRes.body),"service worker cache is sawyer-v51 or later");
 ok(/function noStore/.test(swRes.body)&&/\bno-store\|private\b/.test(swRes.body),"SW refuses Cache-Control no-store and private");
 ok(/function privPath/.test(swRes.body)&&/office\|project\|dash\|i\|/.test(swRes.body),"SW lists /office, /project, /dash and /i as private navigations");
 ok(/credentials:"omit"/.test(swRes.body)&&/sawyer-clear/.test(swRes.body),"public shell is fetched without credentials, and sign-out can clear the caches");
 ok(!/c\.put\("\/",y\)/.test(swRes.body),"the old unguarded put-navigation-under-/ is gone");

 // --- regression: the old SW logic stores a no-store Office prerender under "/"; the new one must not
 const pages={
  "/":{body:PUBLIC_SHELL,cc:"no-cache"},
  "/index.html":{body:PUBLIC_SHELL,cc:"no-cache"},
  "/office/reports":{body:OFFICE_HTML,cc:"no-store"},
  "/office":{body:OFFICE_HTML,cc:"no-store"},
  "/dash":{body:DASH_HTML,cc:"no-store"},
  "/project/p3":{body:OFFICE_HTML.replace("The Office","Project"),cc:"no-store"},
  "/i/tok48abc":{body:INV_HTML,cc:"no-store, private"},
  "/myhome":{body:SIGNED_HOME,cc:"no-cache"},
  "/account":{body:SIGNED_HOME,cc:"no-store"},
  "/css/app.abc1234567.css":{body:"body{}",cc:"public, max-age=31536000, immutable",type:"text/css"},
  "/css/secret.css":{body:".secret{color:red}",cc:"private, no-store",type:"text/css"}
 };
 {const old=await boot(OLD_SW,{pages});
  // Seed "/" with the public shell, then navigate to Office the way a signed-in pro would.
  const c=await old.store; // boot already installed (addAll("/") may have used same-origin public or 404)
  await nav(old,"/office/reports");
  const leak=hasLeak(old.dump());
  ok(leak.some(e=>e.url===ORIGIN+"/"||e.url.endsWith("/")),"REGRESSION (old SW): a no-store /office/reports navigation is stored under /",J(leak.map(e=>({url:e.url,cache:e.cache,snip:e.body.slice(0,80)}))));
 }
 {const env=await boot(swRes.body,{pages});
  await nav(env,"/office/reports");
  await nav(env,"/dash");
  await nav(env,"/project/p3");
  await nav(env,"/i/tok48abc");
  await nav(env,"/myhome");
  await nav(env,"/account");
  const d=env.dump(),leaks=hasLeak(d);
  ok(leaks.length===0,"new SW: no cache entry holds the Office, dashboard, project, invoice or account body after those navigations",J(leaks.map(e=>({url:e.url,cache:e.cache,snip:e.body.slice(0,120)}))));
  const root=d.filter(e=>new URL(e.url).pathname==="/"||new URL(e.url).pathname==="/index.html");
  ok(root.every(e=>e.body.includes("Find trusted local contractors")&&!e.body.includes("Chen Drywall")),"new SW: / stays the public shell",J(root.map(e=>({url:e.url,snip:e.body.slice(0,120)}))));
 }
 {const env=await boot(swRes.body,{pages});
  // signed-in "/" is no-cache (not no-store) and must still not overwrite the public shell
  env.pagesWait=1;
  const env2=await boot(swRes.body,{pages,fetch:async(req,u)=>{
   if((u.pathname==="/"||u.pathname==="/index.html")&&req.credentials!=="omit")
    return makeResponse(SIGNED_HOME,{status:200,headers:{"Cache-Control":"no-cache"},url:req.url});
   return null;
  }});
  await nav(env2,"/");
  const root=env2.dump().filter(e=>new URL(e.url).pathname==="/");
  ok(root.length>=1&&root.every(e=>e.body.includes("Find trusted local contractors")&&!e.body.includes("Chen Drywall l51-leak")),"new SW: a signed-in visit to / does not store the signed-in document under /",J(root.map(e=>({creds:"dump",snip:e.body.slice(0,160)}))));
 }
 {const env=await boot(swRes.body,{pages,seed:{"sawyer-v50":{"/":{url:ORIGIN+"/",status:200,cc:"no-cache",body:OFFICE_HTML}},"sawyer-v49":{"/x":{url:ORIGIN+"/x",status:200,cc:"no-cache",body:"old"}}}});
  // boot already fired activate; old caches should be gone
  const names=[...env.store.keys()];
  ok(names.every(n=>n!=="sawyer-v50"&&n!=="sawyer-v49")&&names.some(n=>n==="sawyer-v51"||/^sawyer-v(5[1-9]|[6-9]\d)$/.test(n)),"activate deletes every older cache name",J(names));
 }
 {const env=await boot(swRes.body,{pages});
  // poison the current cache, then sign-out
  const c=await env.store.get([...env.store.keys()][0]);
  if(c)c.set(ORIGIN+"/office/reports",{url:ORIGIN+"/office/reports",status:200,cc:"no-store",body:OFFICE_HTML});
  await env.fire("message",{data:{type:"sawyer-clear"}});
  const d=env.dump(),leaks=hasLeak(d);
  ok(leaks.length===0,"sawyer-clear drops poisoned entries and recaches only the public shell",J(d.map(e=>({url:e.url,cache:e.cache,snip:e.body.slice(0,80)}))));
 }
 {const env=await boot(swRes.body,{pages});
  await env.fire("fetch",{request:makeRequest(ORIGIN+"/css/app.abc1234567.css",{mode:"cors",credentials:"same-origin"})});
  await env.fire("fetch",{request:makeRequest(ORIGIN+"/css/secret.css",{mode:"cors",credentials:"same-origin"})});
  const d=env.dump();
  ok(d.some(e=>e.url.endsWith("/css/app.abc1234567.css")),"public immutable CSS is cached");
  ok(!d.some(e=>e.url.endsWith("/css/secret.css")||e.body.includes(".secret")),"a private/no-store stylesheet is not cached",J(d.filter(e=>/css/.test(e.url)).map(e=>e.url)));
 }

 // --- built client clears caches on sign-out
 {const js=fs.readdirSync(path.join(ROOT,"public/js")).filter(f=>/^a\d+\./.test(f)).map(f=>fs.readFileSync(path.join(ROOT,"public/js",f),"utf8")).join("\n");
  const post=fs.readFileSync(path.join(ROOT,"client-post.js"),"utf8");
  ok(/sawyer-clear/.test(post)&&/A\.logout=/.test(post),"A.logout in client-post.js posts sawyer-clear and deletes Cache Storage");
  ok(/sawyer-clear/.test(js),"the built app JS includes the sign-out cache clear");
  const tot=fs.readdirSync(path.join(ROOT,"public/js")).filter(f=>/^a\d+\./.test(f)).reduce((n,f)=>n+fs.statSync(path.join(ROOT,"public/js",f)).size,0);
  ok(tot<1120000,"app JS stays under the 1.12 MB budget",tot)}

 // --- HTTP: signed-in Office is no-store
 const signup=async(S,tag,extra)=>{const email="v51-"+tag+"-"+run+"@example.com";const data=Object.assign({name:"Val "+tag,email,zip:"78704",biz:"Chen Drywall "+tag+" "+run,trade:"Drywall & Plaster",phone:"5125550199",plan:"founding"},extra||{});
  const r=await req(S.port,"POST","/api/signup",JH,J({kind:"pro",password:"v51-correct-horse",data}));return{status:r.status,error:r.json&&r.json.error,ck:sigCk(r),id:stateOf(r).me,st:stateOf(r),email,biz:data.biz,name:data.name}};
 const PRO=await signup(L,"pro");
 ok(PRO.ck&&PRO.status===200,"a throwaway pro signs up",J({status:PRO.status,error:PRO.error,id:PRO.id}));
 {const r=await req(L.port,"GET","/office/reports",{Cookie:PRO.ck,Accept:"text/html"});
  const cc=String(r.headers["cache-control"]||"");
  ok(r.status===200&&/no-store/i.test(cc),"signed-in /office/reports is sent Cache-Control: no-store",cc);
  ok(r.body.includes("pre11")&&r.body.includes(PRO.biz),"the Office prerender includes this pro's business name",PRO.biz)}

 // --- Playwright: the QA repro (sign in, open /office/reports, inspect Cache Storage)
 br=await chromium.launch();
 const page=async(S,w,ck)=>{const c=await br.newContext({viewport:{width:w,height:w<500?844:900},deviceScaleFactor:w<500?2:1,bypassCSP:true,hasTouch:w<500,serviceWorkers:"allow"});
  if(ck){const [k,v]=ck.split("=");await c.addCookies([{name:k,value:v,url:S.B}])}
  const p=await c.newPage();p.on("dialog",d=>d.accept().catch(()=>{}));return{c,p}};
 const dumpCaches=async p=>p.evaluate(async()=>{const out=[];for(const name of await caches.keys()){const c=await caches.open(name);for(const req of await c.keys()){const res=await c.match(req);const body=await res.text();out.push({cache:name,url:req.url,path:new URL(req.url).pathname,cc:res.headers.get("Cache-Control")||"",body})}}return out});
 const leaksOf=(entries,needles)=>entries.filter(e=>needles.some(n=>e.body.includes(n)));
 {const {c,p}=await page(L,390,PRO.ck);
  await p.goto(L.B+"/",{waitUntil:"networkidle"});
  await p.evaluate(async()=>{try{await navigator.serviceWorker.register("/sw.js")}catch(e){}try{await navigator.serviceWorker.ready}catch(e){}});
  // clients.claim should take control; if not, reload once
  if(!await p.evaluate(()=>!!navigator.serviceWorker.controller)){await p.reload({waitUntil:"networkidle"});await p.evaluate(()=>navigator.serviceWorker.ready.catch(()=>{}))}
  ok(await p.evaluate(()=>!!(navigator.serviceWorker&&navigator.serviceWorker.controller))||await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration("/");return !!(r&&(r.active||r.installing||r.waiting))}),"the service worker is registered on this device");
  await p.goto(L.B+"/office/reports",{waitUntil:"networkidle"});
  await p.waitForFunction(()=>typeof me==="function"&&me()&& /office/i.test(document.body.innerText||""),null,{timeout:60000}).catch(()=>{});
  await p.waitForTimeout(800);
  const entries=await dumpCaches(p);
  const needles=[PRO.biz,PRO.name,"$10,000 net profit"];
  const leaked=leaksOf(entries,needles);
  ok(leaked.length===0,"SW-108: after a signed-in /office/reports visit, Cache Storage has no entry with this pro's name or profit",J(leaked.map(e=>({cache:e.cache,path:e.path,cc:e.cc,snip:e.body.replace(/\s+/g," ").slice(0,180)}))));
  const root=entries.filter(e=>e.path==="/"||e.path==="/index.html");
  ok(root.every(e=>!needles.some(n=>e.body.includes(n))&&!/id="pre11"[\s\S]*The Office/i.test(e.body)),"SW-108: / in Cache Storage is not a signed-in Office prerender",J(root.map(e=>({cache:e.cache,cc:e.cc,title:(e.body.match(/<title>([^<]+)/)||[])[1],hasPre11:/id="pre11"/.test(e.body)}))));
  ok(root.length===0||root.some(e=>/Find trusted local contractors|Pros pay a flat/i.test(e.body)||(/Sawyer/.test(e.body)&&!/The Office/.test(e.body))),"SW-108: if / is cached, it is the public shell",J(root.map(e=>({title:(e.body.match(/<title>([^<]+)/)||[])[1],snip:e.body.replace(/\s+/g," ").slice(0,160)}))));
  await p.screenshot({path:path.join(SH,"v51-office-reports-390.png"),fullPage:false});
  // sign out must clear private cache entries (and recache only the public shell)
  // v52 (SW-109): sign-out now reloads the tab to "/" once the caches are cleared, so the page context may go away mid-evaluate
  await p.evaluate(async()=>{if(typeof A==="object"&&A.logout)await A.logout();else await fetch("/api/logout",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:"{}"});await new Promise(r=>setTimeout(r,800))}).catch(()=>{});
  await p.waitForLoadState("networkidle").catch(()=>{});await p.waitForTimeout(500);
  const after=await dumpCaches(p);
  ok(leaksOf(after,needles).length===0,"after sign-out, Cache Storage still has no signed-in Office content",J(leaksOf(after,needles).map(e=>({path:e.path,cache:e.cache}))));
  await c.close()}

 {const {c,p}=await page(L,1300,null);
  await p.goto(L.B+"/",{waitUntil:"networkidle"});
  await p.screenshot({path:path.join(SH,"v51-home-signed-out-1300.png"),fullPage:false});
  await c.close()}

 if(failed)throw new Error(failed+" check(s) failed");
 console.log("OK v51-e2e");
}catch(e){if(!/check\(s\) failed$/.test(String(e&&e.message)))console.log("FAIL crashed: "+String(e&&e.message||e).split("\n")[0].slice(0,300));console.error(e&&e.stack||e);failed++;}
finally{if(br)await br.close().catch(()=>{});await Promise.all(SERVERS.map(s=>stopApp(s)));process.exit(failed?1:0)}})();
