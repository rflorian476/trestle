// Sawyer live beta server: Node http + node:sqlite. No external deps.
"use strict";
const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto"),vm=require("vm");
const {DatabaseSync}=require("node:sqlite");
const PORT=+process.env.PORT||8787;
const HOST=process.env.HOST||"0.0.0.0";
const TRUST_PROXY=process.env.TRUST_PROXY!=="0"; // Render/Cloudflare terminate TLS and set x-forwarded-proto
// v34: DATA_DIR may be relative (./data) or absolute (/data on a Render persistent disk). It must be writable.
const DATA=path.resolve(__dirname,process.env.DATA_DIR||"data");{const err=require("./lib/persist.js").ensureDir(DATA);if(err){console.error("FATAL: "+err);process.exit(1)}}
// migrate earlier database names (trestle.db -> spanwise.db -> toolbelt.db -> <slug>.db) so no data is lost
{const dst=path.join(DATA,require("./brand.json").slug+".db");if(!fs.existsSync(dst))for(const old of ["toolbelt.db","spanwise.db","trestle.db"].filter(f=>f!==path.basename(dst))){const src=path.join(DATA,old);if(fs.existsSync(src)){for(const ext of ["","-wal","-shm"])if(fs.existsSync(src+ext))fs.renameSync(src+ext,dst+ext);console.log("migrated",old,"-> toolbelt.db");break}}}
const db=new DatabaseSync(path.join(DATA,require("./brand.json").slug+".db"));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS accounts(uid TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,role TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS appdata(k TEXT PRIMARY KEY,v TEXT NOT NULL,updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS uploads(name TEXT PRIMARY KEY,uid TEXT NOT NULL,type TEXT NOT NULL,size INTEGER NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pviews(pid TEXT NOT NULL,day TEXT NOT NULL,n INTEGER NOT NULL,PRIMARY KEY(pid,day));`);
const getKV=db.prepare("SELECT v FROM appdata WHERE k=?"),setKV=db.prepare("INSERT INTO appdata(k,v,updated) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v,updated=excluded.updated");
const COLS=["users","jobs","reviews","msgs","quotes","notifs","projects","pmsgs","estimates","tcalls","bills","bcust","bdocs","ledger","tsheets","lodging","creviews","visits","cases","crew","refs","consults","rreq12","reports12","rmrev12","odd70"];
const BRAND=require("./brand.json");const APP_VERSION=require("./package.json").version+"-"+BRAND.slug;
const UPLOADS=path.join(DATA,"uploads");fs.mkdirSync(UPLOADS,{recursive:true});
try{db.exec("ALTER TABLE uploads ADD COLUMN kind TEXT NOT NULL DEFAULT 'photo'")}catch(e){}

const MAX_UPLOAD=5*1024*1024;
const IMGSAFE=require("./lib/imgsafe.js");
const LIMITS=require("./lib/limits.js");
const mailer=require("./lib/mailer");
const WEBPUSH=require("./lib/webpush.js");
const LEGAL53=require("./lib/legal.js");
const FONT62=require("./lib/font62.js"); // v62 (SW-121): metric-matched fallback for Plus Jakarta Sans

/* ---- shared business rules: the same A.* actions the UI was built on, run server-side ---- */
let VER=Date.now(),allowAuto=false,dirty=false,PUB_ST={t:0,s:"",v:0};
function anyStub(){const f=function(){return p};const p=new Proxy(f,{get:(t,k)=>k===Symbol.toPrimitive?()=>"":k==="length"?0:p,set:()=>true,apply:()=>p,construct:()=>p});return p}
const store={};
const ctx={console,Date,Math,JSON,Object,Array,String,Number,Boolean,RegExp,Error,Set,Map,Promise,Intl,parseInt,parseFloat,isNaN,encodeURIComponent,decodeURIComponent,URLSearchParams,
 localStorage:{getItem:k=>{if(k.startsWith("sawyer_designs")){const o={};let any=false;for(const c of COLS){const r=getKV.get(c);if(r){o[c]=JSON.parse(r.v);any=true}}const m=getKV.get("meta");if(!any)return null;return JSON.stringify(Object.assign({v:1,me:null,theme:"light",recent:[]},m?JSON.parse(m.v):{},o))}return store[k]||null},
  setItem:(k,v)=>{if(k.startsWith("sawyer_designs"))dirty=true;else store[k]=v},removeItem:()=>{}},
 setTimeout:(fn,ms)=>{if(!allowAuto)return 0;return setTimeout(()=>{try{fn();persist()}catch(e){}},ms)},clearTimeout,setInterval:()=>0,requestAnimationFrame:()=>0,
 document:anyStub(),location:{hash:"",search:"",href:"",pathname:"/"},navigator:{userAgent:"node"},matchMedia:()=>({matches:false,addEventListener(){}}),history:anyStub(),
 addEventListener(){},removeEventListener(){},getComputedStyle:()=>anyStub(),IntersectionObserver:function(){return anyStub()},ResizeObserver:function(){return anyStub()},MutationObserver:function(){return anyStub()},
 scrollTo(){},innerWidth:1280,innerHeight:800,performance:{now:()=>Date.now()},crypto:require("crypto").webcrypto,alert(){},confirm:()=>true,Image:function(){return anyStub()}};
ctx.window=ctx;ctx.globalThis=ctx;ctx.self=ctx;
/* SW-050: TEST_NOW is a test clock, ignored when NODE_ENV is production. */
ctx.__now=function(){const env=String(process.env.NODE_ENV||"").toLowerCase();
 if(env!=="production"&&env!=="prod"){const raw=String(process.env.TEST_NOW||"").trim();
  if(raw){const n=/^\d{10,}$/.test(raw)?Number(raw):Date.parse(raw);if(isFinite(n)&&n>0)return n}}
 return Date.now()};
vm.createContext(ctx);
try{vm.runInContext(fs.readFileSync(path.join(__dirname,"app-logic.js"),"utf8"),ctx,{filename:"app-logic.js"})}catch(e){console.error("logic load warning:",e.message)}
const api=ctx.__api;if(!api)throw new Error("app logic failed to load");
ctx.onData=null;
function DB(){return api.DB}
function persist(){const d=DB();for(const c of COLS)setKV.run(c,JSON.stringify(d[c]||[]),Date.now());setKV.run("meta",JSON.stringify({v:1,seeded:true,labeled:!!getKV.get("meta")}),Date.now());VER++;dirty=false;PUB_ST={t:0,s:"",v:0}}
function hashPw0(pw){const salt=crypto.randomBytes(16).toString("hex");return{salt,hash:crypto.scryptSync(pw,salt,64,{N:16384,r:8,p:1}).toString("hex")}}
// v34: storage check + wipe detection. FRESH_DB = this boot started from an empty database (first boot, or the data was
// wiped). boot34 counts boots on this database, so a restart that keeps data shows boots > 1.
const FRESH_DB=!getKV.get("meta");
const STORE=require("./lib/persist.js").check(DATA);
const BOOT34=(()=>{let o={};try{o=JSON.parse((getKV.get("boot34")||{}).v||"{}")}catch(e){}const n={since:o.since||Date.now(),boots:(o.boots||0)+1,last:Date.now()};setKV.run("boot34",JSON.stringify(n),Date.now());return n})();
// first boot: seed demo data, clearly labeled
{const d=DB();if(!getKV.get("meta")||!JSON.parse(getKV.get("meta").v).labeled){
  d.users.forEach(u=>{u.demo=true;u.email=u.id+"@demo.invalid"});(d.projects||[]).forEach(p=>{p.demo=true;if(!/^Demo: /.test(p.title))p.title="Demo: "+p.title});(d.jobs||[]).forEach(j=>j.demo=true);
  d.pmsgs=(d.pmsgs||[]);d.me=null;persist();setKV.run("meta",JSON.stringify({v:1,seeded:true,labeled:true}),Date.now());console.log("seeded demo data:",d.users.length,"users")}}
// demo logins (README): fixed accounts for the seeded homeowner, pro and project manager.
// The shared password is only for those demo people. Staff is separate: on a public host it stays
// disabled unless STAFF_DEMO_PASSWORD is set, and it never keeps the published demo password.
const DEMO_PW=BRAND.slug+"-demo-2026";
const isPublicHost=require("./lib/auth.js").isPublicHost;
for(const[uid_,email]of[["u1","demo-homeowner@"+BRAND.slug+".test"],["c1","demo-pro@"+BRAND.slug+".test"],["m1","demo-pm@"+BRAND.slug+".test"],["c26","demo-remodeler@"+BRAND.slug+".test"],["b1","demo-business@"+BRAND.slug+".test"],["tv1","demo-traveler@"+BRAND.slug+".test"],["c2","demo-electrical@"+BRAND.slug+".test"]]){
 const u=DB().users.find(x=>x.id===uid_);if(!u||db.prepare("SELECT 1 FROM accounts WHERE uid=? OR email=?").get(uid_,email))continue;
 const h=hashPw0(DEMO_PW);db.prepare("INSERT INTO accounts(uid,email,salt,hash,role,created) VALUES(?,?,?,?,?,?)").run(uid_,email,h.salt,h.hash,u.role,Date.now());u.email=email;persist()}
{const uid_="a1",email="demo-trust@"+BRAND.slug+".test",u=DB().users.find(x=>x.id===uid_);
 if(u){const row=db.prepare("SELECT uid FROM accounts WHERE uid=? OR email=?").get(uid_,email);
  const pw=isPublicHost()?String(process.env.STAFF_DEMO_PASSWORD||"").trim():DEMO_PW;
  // Unset on a public host: claim the email with a random secret so the shared demo password cannot open it.
  const secret=pw||crypto.randomBytes(24).toString("hex");
  if(!row){if(pw||isPublicHost()){const h=hashPw0(secret);db.prepare("INSERT INTO accounts(uid,email,salt,hash,role,created) VALUES(?,?,?,?,?,?)").run(uid_,email,h.salt,h.hash,u.role,Date.now());u.email=email;persist()}}
  else if(isPublicHost()){const h=hashPw0(secret);db.prepare("UPDATE accounts SET email=?,salt=?,hash=? WHERE uid=?").run(email,h.salt,h.hash,row.uid);if(u.email!==email){u.email=email;persist()}}}}
function demoSharedOk(uid){const u=DB().users.find(x=>x.id===uid);return !!(u&&u.demo&&!(u.staff&&isPublicHost()))}
// v5: travel work collection added to existing databases
if(!getKV.get("tcalls")){if(!Array.isArray(DB().tcalls)&&ctx.__v5)ctx.__v5.seedTravel();persist();console.log("travel work seeded:",(DB().tcalls||[]).length,"calls")}
// v12: consults, review requests, reports and the trust account added to existing databases
if(!getKV.get("consults")){persist();console.log("v12 data seeded")}
// SW-047: older deleted-account rows may have no email; empty-string them so sign-up lookups never throw.
if(typeof ctx.sanitizeUsers==="function"&&ctx.sanitizeUsers())persist();
// v34 (SW-072): projects left behind by accounts deleted before v34 are removed or closed + unlisted once at start.
if(typeof ctx.v34Orphans==="function"){const n=ctx.v34Orphans();if(n){persist();console.log("SW-072: tidied",n,"project(s) whose owner deleted their account")}}
// v36 (SW-082): traveler calls left behind by accounts deleted before v36 are removed or closed + unlisted once at start.
if(typeof ctx.v36CallOrphans==="function"){const n=ctx.v36CallOrphans();if(n){persist();console.log("SW-082: tidied",n,"traveler call(s) whose contractor deleted their account")}}
// v38 (SW-088): hired jobs whose every party deleted their account before v38 are removed once at start.
if(typeof ctx.v38JobOrphans==="function"){const n=ctx.v38JobOrphans();if(n){persist();console.log("SW-088: removed",n,"job(s) nobody on them still has an account for")}}
// v36 (SW-081): Office customer rows linked to a staff account before the fix are unlinked once at start.
if(typeof ctx.v36StaffUnlink==="function"){const n=ctx.v36StaffUnlink();if(n){persist();console.log("SW-081: unlinked",n,"record(s) from staff accounts")}}
// v43 (SW-106): two bills that share a business, type and number — the newer one gets a new number once at start.
if(typeof ctx.v7RepairNos==="function"){const n=ctx.v7RepairNos();if(n){persist();console.log("SW-106: renumbered",n,"bill(s) that shared a number with an older bill")}}
// v71 (SW-156): repair odd jobs left by accounts deleted before v71
if(typeof ctx.odd71Orphans=="function"){const n=ctx.odd71Orphans();if(n){persist();console.log("SW-156: tidied",n,"odd job(s) of deleted accounts")}}
// v71: older bookings fell back to the pro's ZIP when the customer's ZIP wasn't in the built-in list.
{let n=0;const d=DB(),Z=vm.runInContext("ZIPS",ctx);for(const c of d.consults||[]){if(!c)continue;const cu=d.users.find(u=>u.id===c.cu),pr=d.users.find(u=>u.id===c.pro);if(cu&&pr&&cu.role!=="deleted"&&/^\d{5}$/.test(String(cu.zip||""))&&c.zip!==cu.zip&&c.zip===pr.zip&&!Z[cu.zip]){c.zip=String(cu.zip);n++}}if(n)persist()}
// keep meta flag on later persists
const _p=persist;persist=function(){_p();setKV.run("meta",JSON.stringify({v:1,seeded:true,labeled:true}),Date.now())};

/* ---- auth ---- */
const scrypt=(pw,salt)=>crypto.scryptSync(pw,salt,64,{N:16384,r:8,p:1}).toString("hex");
const hashPw=pw=>{const salt=crypto.randomBytes(16).toString("hex");return{salt,hash:scrypt(pw,salt)}};
const checkPw=(pw,salt,hash)=>{const h=Buffer.from(scrypt(pw,salt),"hex");return crypto.timingSafeEqual(h,Buffer.from(hash,"hex"))};
const SESS_DAYS=30;
function newSession(uid){const t=crypto.randomBytes(32).toString("base64url");db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(t,uid,Date.now()+SESS_DAYS*864e5);return t}
function cookies(req){const o={};(req.headers.cookie||"").split(";").forEach(s=>{const i=s.indexOf("=");if(i>0)o[s.slice(0,i).trim()]=decodeURIComponent(s.slice(i+1).trim())});return o}
function sessionUid(req){const t=cookies(req).swsid;if(!t)return null;const r=db.prepare("SELECT uid,expires FROM sessions WHERE token=?").get(t);if(!r||r.expires<Date.now())return null;return r.uid}
const isHttps=req=>!!(req.socket.encrypted||(TRUST_PROXY&&(String(req.headers["x-forwarded-proto"]||"").split(",")[0].trim()==="https"||/https/.test(req.headers["cf-visitor"]||""))));
function setCookie(res,req,t,maxAge){const secure=isHttps(req)?"; Secure":"";res.setHeader("Set-Cookie",`swsid=${t}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`)}
const hits=new Map();
const NEW_THREAD_MAX=Math.max(1,+process.env.NEW_THREAD_MAX||20);// v14: new conversations a sender may start per 24 h
const RATE_X=Math.max(1,+process.env.RATE_X||1);// RATE_X: loosen limits for local e2e runs only
function limited(key,max,winMs){max*=RATE_X;const now=Date.now();const a=(hits.get(key)||[]).filter(t=>now-t<winMs);a.push(now);hits.set(key,a);return a.length>max}
// SW-009: login throttling counts FAILED attempts only, per IP+account (tight) and per IP (looser, for spraying). Successful logins never count.
// (Not loosened by RATE_X: test runs log in successfully as often as they like, so they never need it.)
function overLimit(key,max,winMs){const now=Date.now();const a=(hits.get(key)||[]).filter(t=>now-t<winMs);hits.set(key,a);return a.length>=max}
function addHit(key){const a=hits.get(key)||[];a.push(Date.now());hits.set(key,a)}
const ip=req=>(TRUST_PROXY&&(req.headers["cf-connecting-ip"]||(req.headers["x-forwarded-for"]||"").split(",")[0].trim()))||req.socket.remoteAddress;

/* ---- v18: account data export ---- */
function involves(x,uid,depth){if(depth>3||x==null)return false;if(typeof x==="string")return x===uid;if(Array.isArray(x))return x.some(v=>involves(v,uid,depth+1));
 if(typeof x==="object"){for(const k of Object.keys(x)){if(k==="an"||k==="demo")continue;if(involves(x[k],uid,depth+1))return true}}return false}
function exportData(uid){const st=snapshot(uid);const a=db.prepare("SELECT email,phone,created FROM accounts WHERE uid=?").get(uid)||{};
 const me_=(st.users||[]).find(u=>u.id===uid)||null;const out={exported:new Date().toISOString(),app:"Sawyer",note:"Your Sawyer data. Records list other people only by id or short name, the way the app shows them to you.",
  account:{id:uid,email:/@phone\.invalid$/.test(a.email||"")?null:(a.email||null),phone:a.phone||null,created:a.created?new Date(a.created).toISOString():null,
   password:!!db.prepare("SELECT 1 FROM accounts WHERE uid=? AND hash<>''").get(uid),
   passkeys:AUTH.pkList(uid).map(k=>({label:k.label||"Passkey",created:k.created?new Date(k.created).toISOString():null,lastUsed:k.last_used?new Date(k.last_used).toISOString():null})),
   linkedSignIns:AUTH.linked(uid).map(l=>({provider:l.provider,created:l.created?new Date(l.created).toISOString():null}))},
  profile:me_,
  alerts:{devices:db.prepare("SELECT endpoint,created,last_ok FROM pushsubs WHERE uid=? ORDER BY created").all(uid).map(r=>({service:(()=>{try{return new URL(r.endpoint).hostname}catch(e){return ""}})(),turnedOn:new Date(r.created).toISOString(),lastDelivered:r.last_ok?new Date(r.last_ok).toISOString():null})),choices:pushPrefs(uid)},
  uploads:db.prepare("SELECT name,type,size,created,kind FROM uploads WHERE uid=? ORDER BY created").all(uid).map(u=>({url:(u.kind==="coi"?"/api/coi/":"/u/")+u.name,type:u.type,bytes:u.size,created:new Date(u.created).toISOString(),kind:u.kind||"photo"}))};
 for(const [k,v] of Object.entries(st)){if(k==="users"||!Array.isArray(v))continue;const mine=v.filter(x=>involves(x,uid,0));if(mine.length)out[k]=mine}
 return out}

/* ---- validation ---- */
const EMAIL=/^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,}$/i;
function clean(v,depth=0){ // strings capped, control chars removed, structure bounded
 if(depth>8)return null;
 if(typeof v==="string")return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,"").slice(0,4000);
 if(typeof v==="number")return Number.isFinite(v)?v:0;
 if(typeof v==="boolean"||v===null)return v;
 if(Array.isArray(v))return v.slice(0,60).map(x=>clean(x,depth+1));
 if(typeof v==="object"){const o={};for(const k of Object.keys(v).slice(0,60)){if(k==="__proto__"||k==="constructor"||k==="prototype")continue;o[k]=clean(v[k],depth+1)}return o}
 return null}
const ACTIONS=new Set(["odd70Post","odd70Claim","odd70Accept","odd70Done","odd70End","odd70Withdraw","pl50Add","pl50Fix","pl50Ok","pl50Open","pl50Del","off49","link48","claim48","pr47Pay","pr47Undo","apSave46","apPay46","apUndo46","apDel46","lateSet45","lateAdd45","lateWaive45","dupBill42","editLedger40","setTz38","w9Set38","visitConfirm37","visitAsk37","visitPick37","home37Prop","home37PropDel","home37Assign","home37Note","home37NoteDel","mk36","billPhotos36","pbSave35","pbDel35","pbImport35","leadFilters35","stmt35","tlogDay35","tlogCheck35","tlogSet35","followUp33","updatePro","fav","postJob","interest","quote","hire","complete","review","reply","send","readNotifs","readNotif","postProject","applyRole","acceptApp","declineApp","markDone","reviewCrew","advancePhase","crewSend","inviteCrew","respondInvite","addPhoto","confirmDone","setMilestones","fundMilestone","requestRelease","releaseMilestone","saveEstimate","setBusy","flagLead","reportNoShow","disputeReview","sharePhone","cancelPlan","resumePlan","requestCOI","sendCOI","addLocation","addRecurring","updateMe","saveTravel","travAvail","postTravel","applyTravel","withdrawTravel","decideTravel","inviteTraveler","closeTravel","saveCall","setAlert","delAlert","stageTravel","saveCust","addCustNote","addCustPhoto","saveDoc","delDoc","saveBill","sendBill","remindBill","recordPay","payBill","approveEst","convertEst","voidBill","addLedger","delLedger","logTime","approveTime","delTime","postLodging","closeLodging","reviewCo","setCallDetails","setCrew","tripCheck","setAlertPrefs","saveVisit","visitStatus","delVisit","setFocus","custFromJob","setRecurring","setAutoRemind","sweep9","openCase","caseReply","caseAccept","caseEscalate","caseWithdraw","signEst","travStatus","setNotifPrefs","inviteQuote","crewSave","crewDel","crewClock","refAsk","refGive","refDecline","setMenu12","setGal12","setConsult12","consultBook","consultSet","homeTask12","homeItem12","homeItemDel12","importProfile12","rreqSend12","rreqRemind12","reportReview12","modDecide12","setRoleDates12","submitVerify19","modVerify19","sweepVerify19","seenJobs28"]);
// SW-001: pro profile edits are an ALLOWLIST. Privilege and trust flags (staff, verified, bg, paid, plan, role, ...) are
// never taken from the client; "verified" only changes through the staff-only POST /api/staff/verify, never from license text.
const PRO_EDITABLE=["bio","rate","phone","license","insurance","availNow"];
function pickPro(o){const r={};if(!o||typeof o!=="object"||Array.isArray(o))return r;for(const k of PRO_EDITABLE)if(Object.prototype.hasOwnProperty.call(o,k))r[k]=o[k];return r}
// strip privilege keys from any top-level object argument of any action (defence in depth for every action, not just updatePro)
function stripPriv(args){for(const a of args)if(a&&typeof a==="object"&&!Array.isArray(a))for(const k of ["staff","admin","verified","founding","bg","planStatus","planEnds","credits"])delete a[k];return args}

const PRO_PRIVATE=["email","sharedWith","credits","coiReqs","cois","flags","favs","plan","planStatus","planEnds","paidThru","tsaved","talerts","trip","aprefs","focus8","crew8","nprefs11","home12","rrTpl12","locations","recurring","saved","autoRem9","needsSetup","emailHidden","staff","admin","verifyReject","verifyBy","verifyNote","jobsSeen28","pb35","lf35","tlog35","mk36","home37","tz38","w938","lf45","ap46","pr47"];
/* SW-049: license number, insurer, policy number and COI file are owner + staff only. */
const PACKET_PRIVATE=["license","licState","insurance","coiNum","coiCarrier","coiFile","verifyReject","verifyBy","verifyNote","verifyPending","verifySubmitted","verifyDecided","verifyRem19"];
function stripPacket(c){for(const k of PACKET_PRIVATE)delete c[k];
 if(c.verifyChecked&&typeof c.verifyChecked==="object")c.verifyChecked={license:!!c.verifyChecked.license,coi:!!c.verifyChecked.coi,at:c.verifyChecked.at||null};
 return c}
const UPLOAD_NAME=/^\/(?:u|api\/coi)\/([a-f0-9]{32}\.(?:jpg|png|webp))$/;
function uploadName(url){const m=UPLOAD_NAME.exec(String(url||""));return m?m[1]:null}
function isCoiName(name){if(!name)return false;const r=db.prepare("SELECT kind FROM uploads WHERE name=?").get(name);return !!(r&&r.kind==="coi")}
function markCoi(name){if(name)db.prepare("UPDATE uploads SET kind='coi' WHERE name=?").run(name)}
function migrateCoi(){let n=0;for(const u of (DB().users||[])){const name=uploadName(u&&u.coiFile);if(!name)continue;markCoi(name);const next="/api/coi/"+name;if(u.coiFile!==next){u.coiFile=next;n++}}if(n)persist();return n}
try{migrateCoi()}catch(e){console.error("coi migrate:",e.message)}

const PUBLIC_USER=["id","role","acct","name","biz","zip","bio","demo","joined","created","trav","avatar","photo"];
/* ---- v16: real profile views (the pro dashboard used to show a made-up number). One view per visitor per pro per day,
   counted when the profile actually renders in a browser (crawlers and the pro's own visits don't count). Kept in their own
   table so a view never bumps the data version (no state refetch for everyone).
   v17 (SW-042): signed-out views dedupe per IP and pro per day. The User-Agent is not part of the key, so rotating it
   from the same address does not invent extra views. Signed-in viewers are still keyed by account. ---- */
const PV_SEEN=new Set();const pvAdd=db.prepare("INSERT INTO pviews(pid,day,n) VALUES(?,?,1) ON CONFLICT(pid,day) DO UPDATE SET n=n+1"),pvGet=db.prepare("SELECT day,n FROM pviews WHERE pid=? AND day>=?");
const pvDay=t=>new Date(t).toISOString().slice(0,10);
function pvOf(pid){const o={};for(const r of pvGet.all(pid,pvDay(Date.now()-62*864e5)))o[r.day]=r.n;return o}
// demo pro sample: about 4 views a day for the last 60 days (fictional, like all seed data)
if(!db.prepare("SELECT 1 FROM pviews LIMIT 1").get()&&DB().users.some(u=>u.id==="c1")){const ins=db.prepare("INSERT OR IGNORE INTO pviews(pid,day,n) VALUES(?,?,?)");for(let i=1;i<=60;i++)ins.run("c1",pvDay(Date.now()-i*864e5),2+((i*7)%5)+(i<=30?1:0))}
// A project is fully visible to its PM, crew, applicants, and to signed-in pros (they apply from the public board).
function onProject(p,uid){if(!uid||!p)return false;if(p.pm===uid)return true;return(p.roles||[]).some(r=>(r.filled||[]).includes(uid)||(r.done||[]).includes(uid)||(r.apps||[]).some(a=>a&&a.cid===uid)||(r.invites||[]).some(i=>i&&(i.cid===uid||i===uid)))}
// Signed-out (and other non-parties): no description, no PM id, no applicant notes. Demo rows keep the town so the board still browses; a real project's ZIP does not.
// v52 (SW-110): the PM id is withheld here, which is not the same as "the PM deleted their account". pmHid52 tells the
// page the owner is fine; projects whose owner is gone never reach a guest (ownerGone below) and carry ownerGone34.
function pubProject(p){const c=Object.assign({},p);c.desc="";c.notes="";c.pm=null;c.pmHid52=true;if(!p.demo)c.zip="";c.roles=(p.roles||[]).map(r=>{const x=Object.assign({},r);x.apps=[];x.invites=[];x.done=[];x.note="";return x});return c}
// v34 (SW-072): a project whose owner deleted their account is never a public listing. Only its crew, applicants and staff
// still get the (closed, anonymized) record. Also covers owners deleted before v34 or a missing account row.
function ownerGone(p,d){if(!p)return true;if(p.ownerGone34)return true;if(!p.pm)return !p.demo;const u=(d.users||[]).find(x=>x.id===p.pm);return !u||u.role==="deleted"}
// v53 (QA v52 idea 1): a bookmarked /project/<id> whose project manager deleted their account explains why it's gone
// instead of a generic "Page not found". Projects nobody was hired onto are deleted with the account (v34), so their ids
// are kept here (ids only, no title or owner; newest 5,000) to tell "closed because the PM left" apart from a mistyped link.
// Staffed ones stay as the closed record (ownerGone34) for their crew, applicants and staff; everyone else gets the page.
// It's a 410 Gone, noindex, never cached, and never in a listing or the sitemap.
const PGONE53=(()=>{try{const a=JSON.parse((getKV.get("pgone53")||{}).v||"[]");return new Set(Array.isArray(a)?a.filter(x=>typeof x==="string"):[])}catch(e){return new Set()}})();
function pgone53Add(ids){let n=0;for(const id of ids)if(typeof id==="string"&&id&&!PGONE53.has(id)){PGONE53.add(id);n++}if(!n)return;const a=[...PGONE53].slice(-5000);if(a.length<PGONE53.size){PGONE53.clear();a.forEach(x=>PGONE53.add(x))}setKV.run("pgone53",JSON.stringify(a),Date.now())}
function projGone53(id,uid,d){const p=(d.projects||[]).find(x=>x&&x.id===id);if(!p)return PGONE53.has(id);if(p.demo||!ownerGone(p,d))return false;
 if(!uid)return true;const u=(d.users||[]).find(x=>x.id===uid);return !(u&&u.staff)&&!onProject(p,uid)}
function projGone53Page(res){return htmlPage(res,410,"This project is closed","<p>Its project manager deleted their Sawyer account, so this project no longer takes applications and isn't listed on Sawyer anymore.</p><p><a href=\"/projects\">See projects that need crews</a></p><p><a href=\"/find\">Find a pro near you</a></p>",{desc:"This crew project is closed: its project manager deleted their Sawyer account. See other projects that need crews on Sawyer."})}
function pubLodging(l){const c=Object.assign({},l);c.notes="";if(!l.demo){c.loc="";c.near=""}return c}
/* ---- user-scoped snapshot: no password data, no other people's private messages/emails ---- */
function priv71Links(d,uid){const out=new Set(),arr=x=>Array.isArray(x)?x:[];
 const group=ids=>{ids=ids.filter(x=>typeof x==="string"&&x);if(ids.includes(uid))for(const x of ids)if(x!==uid)out.add(x)};
 const me=d.users.find(u=>u.id===uid)||{};
 for(const u of d.users)if(arr(u.sharedWith).includes(uid)||arr(me.sharedWith).includes(u.id))out.add(u.id);
 for(const m of arr(d.msgs))if(m)group([m.a,m.b]);
 const qs=new Map();for(const q of arr(d.quotes))if(q&&q.cid){if(!qs.has(q.job))qs.set(q.job,[]);qs.get(q.job).push(q.cid)}
 for(const j of arr(d.jobs))if(j){group([j.cust,j.hired]);for(const p of [...arr(j.invited),...(qs.get(j.id)||[])])group([j.cust,p])}
 for(const r of arr(d.reviews))if(r)group([r.uid,r.cid]);
 for(const c of arr(d.consults))if(c)group([c.pro,c.cu]);
 for(const p of arr(d.projects))if(p){const ids=[p.pm];for(const r of arr(p.roles))if(r){ids.push(...arr(r.filled),...arr(r.done));for(const a of arr(r.apps))if(a)ids.push(a.cid||a.uid);for(const a of arr(r.invites))if(a)ids.push(typeof a==="string"?a:a.cid)}group(ids)}
 for(const c of arr(d.tcalls))if(c){for(const a of arr(c.apps))if(a)group([c.by,a.uid]);for(const a of arr(c.invites))group([c.by,a])}
 for(const x of arr(d.odd70))if(x){group([x.by,x.helper]);for(const f of arr(x.offers))if(f)group([x.by,f.uid])}
 for(const [col,a,b] of [["bills","by","cuid"],["bcust","by","uid"],["bdocs","by","cuid"],["visits","by","cuid"],["cases","cu","pro"],["refs","trav","by"],["rreq12","by","cu"],["creviews","by","cuid"],["creviews","uid","cid"],["creviews","cid","uid"]])
  for(const r of arr(d[col]))if(r)group([r[a],r[b]]);
 return out}
function snapshot(uid){const d=DB();const own=a=>uid?(a||[]).filter(x=>x.by===uid):[];const crewOf=p=>(p.roles||[]).flatMap(r=>r.filled||[]);
 const rc=ctx.__v2&&ctx.__v2.respCalc;const staff=!!(uid&&(d.users.find(u=>u.id===uid)||{}).staff);
 // SW-006: other people's records are reduced to what public pages need. Customers/PMs/travelers: an allowlist.
 // Pros: business profile minus private/billing fields. Phone numbers only for signed-in viewers (pros' business line)
 // or when the person shared it with the viewer. Business locations (street addresses) never leave the owner.
 const viewer=uid&&d.users.find(u=>u.id===uid),isPro=!!(viewer&&viewer.role==="contractor");
 // v19: deleted ("Former Sawyer member") rows stay out of the public signed-out payload. Parties who share a job,
 // review or message thread (and staff) still see the anonymized card so old reviews and threads make sense.
 const linked=(a,b)=>{if(!a||!b)return false;if(a===b)return true;
  if((d.jobs||[]).some(j=>(j.cust===a||j.hired===a)&&(j.cust===b||j.hired===b)))return true;
  if((d.reviews||[]).some(r=>(r.uid===a||r.cid===a)&&(r.uid===b||r.cid===b)))return true;
  if((d.msgs||[]).some(m=>(m.a===a||m.b===a)&&(m.a===b||m.b===b)))return true;
  if((d.consults||[]).some(c=>(c.pro===a||c.cu===a)&&(c.pro===b||c.cu===b)))return true;
  return false};
 // v71: signed-in viewers keep the details of customers they are actually connected with.
 let priv71Set=null;
 const priv71Linked=id=>{if(!uid)return false;if(!priv71Set)priv71Set=priv71Links(d,uid);return priv71Set.has(id)};
 const users=d.users.filter(u=>u.role!=="deleted"||(uid&&(staff||linked(uid,u.id)))).map(u=>{if(u.id===uid){const c=Object.assign({},u);if(u.role==="contractor"&&rc){try{c.rs=rc(u.id)}catch(e){}}if(u.role==="contractor")c.pv16=pvOf(u.id);return c}
  let c;if(u.role==="contractor"){c=Object.assign({},u);for(const k of PRO_PRIVATE)delete c[k];if(!staff)stripPacket(c);if(!uid)delete c.phone;if(Array.isArray(c.busy))c.busy=c.busy.map(x=>({start:x&&x.start,end:x&&x.end}));if(rc){try{c.rs=rc(u.id)}catch(e){}}}
   else{c={};for(const k of PUBLIC_USER)if(u[k]!==undefined)c[k]=u[k];if(uid&&(u.sharedWith||[]).includes(uid)&&u.phone)c.phone=u.phone;
    // v71: real (non-demo) customers and project managers are anonymous to the public and to unrelated accounts.
    if(!u.demo&&u.role!=="deleted"&&!staff&&!priv71Linked(u.id)){
     if(u.trav)delete c.zip; // an opt-in traveler profile is a public work listing; the account ZIP is still private
     else{c={id:u.id,role:u.role,name:u.role==="pm"?"Project manager":"A neighbor",zip:"",anon71:true};if(u.acct!==undefined)c.acct=u.acct}}
   }
  return c});
 // Jobs: parties see everything. Signed-in pros see open requests to quote (no escrow, no customer contact).
 // Everyone else (signed out, other customers) gets a redacted card: no description, no customer id, no exact budget.
 const jobs=d.jobs.map(j=>{const party=uid&&(j.cust===uid||j.hired===uid);if(party)return j;const c=Object.assign({},j);delete c.escrow;delete c.cases;const done=j.status==="completed"&&j.custConfirmed;if(!done){delete c.photos;delete c.rphotos}
  if(!isPro){c.cust=null;c.desc="";delete c.interested;delete c.invited;delete c.rphotos;delete c.est11;delete c.noShow;delete c.flags}return c});
 const myJobs=new Set(d.jobs.filter(j=>j.cust===uid).map(j=>j.id));
 const quotes=d.quotes.map(q=>{if(q.cid===uid||myJobs.has(q.job))return q;const o=Object.assign({},q,{price:null,note:""});delete o.why;delete o.fu33;return o});// v33: when a pro followed up stays with that pro and the homeowner// v27: the owner's "why not hired" note goes to that pro only
 const pm=new Map((d.projects||[]).map(p=>[p.id,p]));
 const pmsgs=(d.pmsgs||[]).filter(m=>{const p=pm.get(m.pid);if(!p||!uid)return false;if(m.from===uid||m.to===uid)return true;return m.to==="all"&&(p.pm===uid||crewOf(p).includes(uid))});
 // SW-039: a review's author id stays with the parties (the author, the reviewed pro) and staff. Everyone else gets a
 // per-review token (not linkable across reviews or to users[]) plus the short display name ("Pat H.") the card shows.
 const uName=new Map(d.users.map(u=>[u.id,u.name]));const shortNm=n=>{const w=String(n||"").trim().split(/\s+/).filter(Boolean);return w.length?w[0]+(w[1]?" "+w[1][0]+".":""):"Customer"};
 const reviews=(d.reviews||[]).map(r=>(staff||(uid&&(r.uid===uid||r.cid===uid)))?r:Object.assign({},r,{uid:"rv-"+r.id,an:shortNm(uName.get(r.uid))}));
 return{v:1,_v:VER,users,jobs,estimates:uid?(d.estimates||[]).filter(e=>e.uid===uid):[],reviews,quotes,msgs:uid?d.msgs.filter(m=>m.a===uid||m.b===uid):[],notifs:uid?d.notifs.filter(n=>n.to===uid):[],projects:(d.projects||[]).filter(p=>!ownerGone(p,d)||staff||(uid&&onProject(p,uid))).map(p=>{let o=(uid&&(isPro||onProject(p,uid)))?p:pubProject(p);if(ownerGone(p,d)){o=Object.assign({},o,{ownerGone34:true});delete o.pmHid52}if(!o.pl50||staff||(uid&&(p.pm===uid||crewOf(p).includes(uid))))return o;const c=Object.assign({},o);delete c.pl50;return c}),pmsgs,tcalls:(d.tcalls||[]).filter(c=>c&&(!c.ownerGone36||staff||(uid&&(c.apps||[]).some(a=>a&&a.uid===uid&&a.status==="hired")))).map(c=>c.by===uid?c:Object.assign({},c,{napps:(c.apps||[]).filter(a=>a.status!=="withdrawn").length,nhired:(c.apps||[]).filter(a=>a.status==="hired").length,apps:uid?(c.apps||[]).filter(a=>a.status==="hired"||a.uid===uid).map(a=>a.uid===uid?a:{uid:a.uid,status:a.status,date:a.date}):[],invites:(c.invites||[]).filter(x=>x===uid)})),bills:uid?(d.bills||[]).filter(b=>b.by===uid||(b.cuid===uid&&b.status!=="draft")).map(b=>b.by===uid||!(b.lines||[]).some(l=>l&&l.l36)?b:Object.assign({},b,{lines:b.lines.map(l=>{if(!l||!l.l36)return l;const o=Object.assign({},l);delete o.l36;return o})})):[],bcust:own(d.bcust),bdocs:own(d.bdocs),ledger:own(d.ledger),tsheets:own(d.tsheets),lodging:(d.lodging||[]).map(l=>uid?l:pubLodging(l)),creviews:d.creviews||[],visits:uid?(d.visits||[]).filter(v=>v.by===uid||v.cuid===uid):[],cases:uid?(d.cases||[]).filter(c=>c.cu===uid||c.pro===uid):[],crew:own(d.crew),refs:(d.refs||[]).filter(r=>r.status==="given"||(uid&&(r.trav===uid||r.by===uid))).map(r=>r.status==="given"||(uid&&(r.trav===uid||r.by===uid))?r:null),consults:(d.consults||[]).map(c=>uid&&(c.pro===uid||c.cu===uid)?c:(c.status==="requested"||c.status==="confirmed")?{id:c.id,pro:c.pro,date:c.date,time:c.time,status:c.status}:null).filter(Boolean),rreq12:uid?(d.rreq12||[]).filter(r=>r.by===uid||r.cu===uid):[],reports12:staff?(d.reports12||[]):uid?(d.reports12||[]).filter(r=>r.by===uid):[],rmrev12:staff?(d.rmrev12||[]):[],odd70:(d.odd70||[]).filter(x=>x&&((x.status!=="done"&&x.status!=="canceled")||staff||(uid&&(x.by===uid||x.helper===uid)))).map(x=>{if(staff||(uid&&x.by===uid))return x;const o=Object.assign({},x,{offers:(x.offers||[]).filter(f=>uid&&f.uid===uid),nOffers:(x.offers||[]).filter(f=>f.status==="pending").length});if(!(uid&&x.helper===uid))o.helper=null;return o}),me:uid&&d.users.some(u=>u.id===uid)?uid:null,beta34:{persistent:STORE.persistent},theme:"light",recent:[]}}

function run(uid,name,args){const d=DB();d.me=uid;const pb=pushBefore();let r;try{r=api.A[name](...args)}catch(e){r={ok:false,msg:"That didn't work. The item may have changed, refresh and try again."}}finally{DB().me=null}if(dirty)persist();pushAfter(pb);return r}


/* ---- v32: browser push alerts (opt-in, per device). Standard Web Push with VAPID (lib/webpush.js), no paid service.
   A device subscription is tied to the session that turned it on: signing out (or the session expiring, or a password
   change that ends other sessions) stops alerts to that device. Three kinds, each one a switch on the account:
   msgs  = "New message from <name>" (never the message text)
   jobs  = a new job in the pro's trade and service area (the same match as the v28 bell notice)
   hires = "You're hired" / "This job was filled" / traveler-call decisions
   quotes = a pro sent the homeowner a quote. The VAPID private key stays in this process (never logged or sent). ---- */
db.exec(`CREATE TABLE IF NOT EXISTS pushsubs(endpoint TEXT PRIMARY KEY,uid TEXT NOT NULL,p256dh TEXT NOT NULL,auth TEXT NOT NULL,sess TEXT NOT NULL,created INTEGER NOT NULL,last_ok INTEGER,fails INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS pushprefs(uid TEXT PRIMARY KEY,cats TEXT NOT NULL);`);
// SW-069: `endpoint` holds the canonical key (WEBPUSH.canonEndpoint().key); `url` is where alerts are POSTed. Rows from
// v32 (raw endpoint, no url) are moved to the canonical key once at start; if two or more rows turn out to be the same
// device, the one turned on first keeps it (SW-070: even when a later row already stores the canonical key). Ties
// (same created) keep the lexicographically earlier original endpoint.
try{db.exec("ALTER TABLE pushsubs ADD COLUMN url TEXT")}catch(e){}
{const rows=db.prepare("SELECT endpoint,created FROM pushsubs WHERE url IS NULL").all();
 const groups=new Map();
 for(const r of rows){const c=WEBPUSH.canonEndpoint(r.endpoint);
  if(!c){db.prepare("DELETE FROM pushsubs WHERE endpoint=?").run(r.endpoint);continue}
  const g=groups.get(c.key);if(g)g.push({r,c});else groups.set(c.key,[{r,c}])}
 const del=db.prepare("DELETE FROM pushsubs WHERE endpoint=?"),move=db.prepare("UPDATE pushsubs SET endpoint=?,url=? WHERE endpoint=?"),setUrl=db.prepare("UPDATE pushsubs SET url=? WHERE endpoint=?"),get=db.prepare("SELECT endpoint,created FROM pushsubs WHERE endpoint=?");
 db.exec("BEGIN");
 try{for(const[key,g]of groups){
   g.sort((a,b)=>a.r.created-b.r.created||(a.r.endpoint<b.r.endpoint?-1:a.r.endpoint>b.r.endpoint?1:0));
   const keep=g[0];for(const x of g.slice(1))del.run(x.r.endpoint);
   if(keep.r.endpoint===key)setUrl.run(keep.c.url,key);
   else{const occ=get.get(key);if(!occ)move.run(key,keep.c.url,keep.r.endpoint);
    else if(occ.created<keep.r.created||(occ.created===keep.r.created&&occ.endpoint<=keep.r.endpoint))del.run(keep.r.endpoint);
    else{del.run(key);move.run(key,keep.c.url,keep.r.endpoint)}}}
  db.exec("COMMIT")}catch(e){try{db.exec("ROLLBACK")}catch(x){}throw e}}
const pushKey=ep=>{const c=WEBPUSH.canonEndpoint(ep);return c?c.key:""};
const VAPID=WEBPUSH.makeVapid(db);
const PUSH_CATS=["jobs","hires","quotes","msgs","visits"];
const sessHash=t=>crypto.createHash("sha256").update(String(t||"")).digest("base64url").slice(0,32);
function pushDefaults(uid){const u=DB().users.find(x=>x.id===uid)||{};return u.role==="contractor"?{jobs:true,hires:true,quotes:false,msgs:true,visits:true}:{jobs:false,hires:false,quotes:true,msgs:true,visits:true}}
function pushPrefs(uid){const r=db.prepare("SELECT cats FROM pushprefs WHERE uid=?").get(uid);let o=null;try{o=r&&JSON.parse(r.cats)}catch(e){}const d=pushDefaults(uid);const out={};for(const k of PUSH_CATS)out[k]=o&&typeof o[k]==="boolean"?o[k]:d[k];return out}
function pushKind(n){const t=String(n&&n.text||"");if(n&&n.kind28==="newjob"||/^New (URGENT )?job (near you|in your area): /i.test(t))return "jobs";
 if(/^You're hired: /.test(t)||/^This job was filled: /.test(t)||/the contractor went another way/.test(t))return "hires";
 if(/ sent a quote: /.test(t)&&/^job:/.test(String(n.link||"")))return "quotes";
 // msgs: only "New message from <name>". The message itself never goes in the push (lock screens are public).
 if(/^New message from /.test(t)&&/^chat:/.test(String(n.link||"")))return "msgs";
 // v37: appointment updates (scheduled, moved, confirmed, reschedule asked, on the way, arrived, canceled). The text names the
 // business and the visit title only; a customer's reschedule note never goes in a push.
 if(/^visit:/.test(String(n.link||""))&&/ (scheduled|moved|confirmed|asked to move|is on the way|has arrived|finished|canceled)\b/.test(t))return "visits";return null}
function pushUrl(link){const m=/^(job|tcall|project|profile|traveler|chat|visit):([\w.-]{1,60})$/.exec(String(link||""));if(!m)return "/inbox";return "/"+(m[1]==="profile"?"pro":m[1]==="chat"?"msgs":m[1]==="visit"?"track":m[1]==="tcall"?"t":m[1])+"/"+encodeURIComponent(m[2])}/* v48: calls open at their canonical /t/<id> (no redirect hop) */
const PUSH_TITLE={jobs:"New job in your area",hires:"Job update",quotes:"New quote",msgs:"New message",visits:"Appointment update"};
function pushPayload(n,k){let title=PUSH_TITLE[k];const t=String(n.text||"");if(/^You're hired/.test(t))title="You're hired";else if(/^This job was filled/.test(t))title="Job filled";else if(k==="visits"&&/ is on the way/.test(t))title="On the way";
 return{title,body:t.slice(0,240),url:pushUrl(n.link),tag:k+":"+String(n.link||"").slice(0,60)}}
let pushAny=!!db.prepare("SELECT 1 FROM pushsubs LIMIT 1").get();
function pushBefore(){return pushAny?new Set((DB().notifs||[]).map(n=>n.id)):null}
function pushAfter(before){if(!before)return;const fresh=(DB().notifs||[]).filter(n=>n&&!before.has(n.id));if(fresh.length)pushDeliver(fresh).catch(()=>console.error("push: batch failed"))}
function liveSessHashes(uid){return new Set(db.prepare("SELECT token FROM sessions WHERE uid=? AND expires>?").all(uid,Date.now()).map(r=>sessHash(r.token)))}
function pushSubject(){const s=String(process.env.VAPID_SUBJECT||"").trim();if(/^(mailto:|https:\/\/)/.test(s))return s;const o=configuredOrigin();return /^https:/.test(o)?o:"mailto:support@sawyer.invalid"}
let PUSH_SENT=0;
async function pushTo(uid,payload,opts){const subs=db.prepare("SELECT * FROM pushsubs WHERE uid=?").all(uid);if(!subs.length)return{sent:0,devices:0};const live=liveSessHashes(uid);let sent=0;
 for(const s of subs){if(!live.has(s.sess)){db.prepare("DELETE FROM pushsubs WHERE endpoint=?").run(s.endpoint);continue}
  const sub={endpoint:s.url||s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},o=Object.assign({subject:pushSubject()},opts||{});let r=await WEBPUSH.send(VAPID,sub,payload,o);
  // A brand-new subscription can briefly read as 404/410 at the push service while it propagates (seen with FCM right
  // after subscribing). Retry once after a short wait, and never delete a subscription younger than 10 minutes for it.
  const young=Date.now()-s.created<10*60e3;if(r.gone&&young){await new Promise(z=>setTimeout(z,+process.env.PUSH_RETRY_MS||3000));r=await WEBPUSH.send(VAPID,sub,payload,o);if(r.gone)r={ok:false,status:r.status,gone:false}}
  if(process.env.PUSH_DEBUG)console.log("push: "+new URL(s.url||s.endpoint).hostname+" -> "+r.status);
  if(r.ok){sent++;PUSH_SENT++;db.prepare("UPDATE pushsubs SET last_ok=?,fails=0 WHERE endpoint=?").run(Date.now(),s.endpoint)}
  else if(r.gone)db.prepare("DELETE FROM pushsubs WHERE endpoint=?").run(s.endpoint);
  else db.prepare("UPDATE pushsubs SET fails=fails+1 WHERE endpoint=?").run(s.endpoint)}
 db.prepare("DELETE FROM pushsubs WHERE fails>=8").run();pushAny=!!db.prepare("SELECT 1 FROM pushsubs LIMIT 1").get();return{sent,devices:subs.length}}
async function pushDeliver(list){for(const n of list.slice(0,200)){const k=pushKind(n);if(!k||!n.to)continue;if(!db.prepare("SELECT 1 FROM pushsubs WHERE uid=? LIMIT 1").get(n.to))continue;
  if(!pushPrefs(n.to)[k])continue;await pushTo(n.to,pushPayload(n,k),{urgency:k==="jobs"&&/\(urgent\)/.test(n.text||"")?"high":"normal",topic:k})}}
function pushStatus(uid,endpoint){const k=endpoint?pushKey(endpoint):"";const row=k?db.prepare("SELECT uid FROM pushsubs WHERE endpoint=?").get(k):null;
 return{key:VAPID.publicKey,on:!!(row&&row.uid===uid),devices:db.prepare("SELECT COUNT(*) n FROM pushsubs WHERE uid=?").get(uid).n,cats:pushPrefs(uid)}}
async function pushApi(req,res,p,uid,b){
 if(p==="/api/push/status")return send(res,200,pushStatus(uid,b.endpoint));
 if(p==="/api/push/subscribe"){if(limited("pushsub:"+uid,20,3600e3))return send(res,429,{error:"Too many tries. Try again later."});
  const sub=b.sub&&typeof b.sub==="object"?b.sub:{};const ep=String(sub.endpoint||"");const c=WEBPUSH.canonEndpoint(ep);
  if(!c||!WEBPUSH.endpointOk(ep)||!WEBPUSH.keysOk(sub.keys))return send(res,400,{error:"This browser's push service isn't supported."});
  // SW-068 + SW-069: the canonical key is unique, so any spelling of another account's device is a generic 409.
  const t=cookies(req).swsid;const up=db.prepare("INSERT INTO pushsubs(endpoint,url,uid,p256dh,auth,sess,created,fails) VALUES(?,?,?,?,?,?,?,0) ON CONFLICT(endpoint) DO UPDATE SET url=excluded.url,p256dh=excluded.p256dh,auth=excluded.auth,sess=excluded.sess,created=excluded.created,fails=0 WHERE pushsubs.uid=excluded.uid").run(c.key,c.url,uid,String(sub.keys.p256dh),String(sub.keys.auth),sessHash(t),Date.now());
  if(!up.changes)return send(res,409,{error:"Couldn't turn alerts on for this device. Try again."});
  // at most 10 devices per account: the oldest drops off
  const all=db.prepare("SELECT endpoint FROM pushsubs WHERE uid=? ORDER BY created DESC").all(uid);for(const r of all.slice(10))db.prepare("DELETE FROM pushsubs WHERE endpoint=?").run(r.endpoint);
  if(b.cats&&typeof b.cats==="object"){const o={};for(const k of PUSH_CATS)o[k]=!!b.cats[k];db.prepare("INSERT INTO pushprefs(uid,cats) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET cats=excluded.cats").run(uid,JSON.stringify(o))}
  pushAny=true;return send(res,200,Object.assign({ok:true},pushStatus(uid,ep)))}
 if(p==="/api/push/unsubscribe"){const ep=String(b.endpoint||"");if(b.all===true)db.prepare("DELETE FROM pushsubs WHERE uid=?").run(uid);else if(ep)db.prepare("DELETE FROM pushsubs WHERE endpoint=? AND uid=?").run(pushKey(ep)||ep,uid);
  pushAny=!!db.prepare("SELECT 1 FROM pushsubs LIMIT 1").get();return send(res,200,Object.assign({ok:true},pushStatus(uid,ep)))}
 if(p==="/api/push/prefs"){const o={};const c=b.cats&&typeof b.cats==="object"?b.cats:{};for(const k of PUSH_CATS)o[k]=!!c[k];db.prepare("INSERT INTO pushprefs(uid,cats) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET cats=excluded.cats").run(uid,JSON.stringify(o));return send(res,200,Object.assign({ok:true},pushStatus(uid,b.endpoint)))}
 if(p==="/api/push/test"){if(limited("pushtest:"+uid,6,3600e3))return send(res,429,{error:"You've sent a few test alerts already. Try again in an hour."});
  const ep=String(b.endpoint||"");const k=pushKey(ep);const row=k&&db.prepare("SELECT uid FROM pushsubs WHERE endpoint=?").get(k);if(!row||row.uid!==uid)return send(res,400,{error:"Turn alerts on for this device first."});
  const r=await pushTo(uid,{title:"Sawyer alerts are on",body:"This is how new jobs, quotes and hiring news will show up on this device.",url:"/inbox",tag:"test"},{ttl:600});
  return send(res,200,{ok:r.sent>0,sent:r.sent})}
 return send(res,404,{error:"Not found"})}

/* ---- http ---- */
const INDEX=()=>fs.readFileSync(path.join(__dirname,"public/index.html"));
// SW-002: real HTTP status codes. Errors also keep "status" in the JSON body for older clients.
function send(res,code,obj,extra){if(code>=400&&obj&&typeof obj==="object")obj.status=code;res.writeHead(code,Object.assign({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"},extra||{}));res.end(JSON.stringify(obj))}
function body(req){return new Promise((ok,no)=>{let n=0,c=[];req.on("data",b=>{n+=b.length;if(n>256e3){no(new Error("too big"));req.destroy()}else c.push(b)});req.on("end",()=>{try{ok(c.length?JSON.parse(Buffer.concat(c).toString()):{})}catch(e){no(e)}})})}

// v8: SEO + PWA helpers
// Launch switch (one line), on the custom domain only, after demo listings are gone:
//   SAWYER_INDEXABLE=1
// Canonical and social URLs use SAWYER_BASE_URL (origin only), then PUBLIC_URL, then the request host.
// Unset, empty, or anything other than 1/true/yes/on keeps the whole host out of the index.
function indexable(){return /^(1|true|yes|on)$/i.test(String(process.env.SAWYER_INDEXABLE||"").trim())}
function configuredOrigin(){const raw=String(process.env.SAWYER_BASE_URL||process.env.PUBLIC_URL||"").trim();if(!raw)return "";try{const u=new URL(raw);if((u.protocol!=="https:"&&u.protocol!=="http:")||u.username||u.password)return "";return u.origin}catch(e){return ""}}
const ORIGIN=req=>{const set=configuredOrigin();if(set)return set;return ("http"+(req.headers["x-forwarded-proto"]==="https"?"s":"")+"://"+(req.headers.host||"localhost")).replace(/\/$/,"")};
function isDemo(rec){if(!rec)return false;if(rec.demo)return true;return /\(demo\)/i.test([rec.name,rec.biz,rec.title].filter(Boolean).join(" "))}
const xe=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const sj=o=>JSON.stringify(o).replace(/</g,"\\u003c");
// v11 perf: signed-out visitors to "/" get the real home hero inside <main> (public/pre-home.html, made by
// tools/prerender-hero.js) so the photo and headline paint before the app JS runs. Deep links (#/...) fall back to the skeleton.
// v21 SW-016: server-rendered fragments use the same pretty links as the app (#/home -> /, #/find -> /find)
const prettyHrefs=h=>h==null?h:String(h).replace(/href="#\/([^"]*)"/g,(m,r)=>'href="'+(r==="home"||r==="home/"?"/":r.startsWith("home?")?"/"+r.slice(4):"/"+r)+'"');
let PRE_HOME=null,PRE_TOP=null;try{PRE_HOME=prettyHrefs(fs.readFileSync(path.join(__dirname,"public/pre-home.html"),"utf8"));PRE_TOP=prettyHrefs(fs.readFileSync(path.join(__dirname,"public/pre-top.html"),"utf8"))}catch(e){}
const noJsPreload=h=>h.replace(/<link rel="preload" href="\/js\/[^"]+" as="script">/g,"");// v21: prerendered pages fetch app JS after first paint
function preHome(req,h){if(!PRE_HOME||sessionUid(req))return h;const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 if(PRE_TOP)h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP);
 return h.replace(re,()=>'<div id="pre11">'+PRE_HOME+'</div><script>if(location.hash.length>2){document.getElementById("top").classList.remove("on-home");var e=document.getElementById("pre11");e.outerHTML=\'<div class="sk11 wrap" aria-hidden="true"><i style="height:34px;width:42%"></i><i style="height:16px;width:64%"></i><i style="height:220px"></i></div>\'}</script>')}
// v13 perf: signed-out visitors to /p/<id> get that pro's real cover photos inside <main>, rendered by the same
// VIEWS.pro the browser runs, from the public (signed-out) snapshot only. The browser keeps those painted <img>s
// when the app mounts, so the profile's largest paint no longer waits for the app JS.
let PRE_PRO={k:"",v:null};
function proCover(id){const k=id+"|"+VER;if(PRE_PRO.k===k)return PRE_PRO.v;let v=null;const save=api.DB;
 try{if(api.VIEWS&&api.VIEWS.pro){try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}/* v16: same stock-cover order as the browser's first render */const s=JSON.parse(JSON.stringify(snapshot(null)));s.me=null;s.theme="light";s.recent=[];api.DB=s;
  const out=String(api.VIEWS.pro(id,{})||"");const m=out.match(/<div class="px-cover[^"]*">[\s\S]*?<div class="px-shade"><\/div><a class="backlink"[^>]*>[\s\S]*?<\/a><\/div>/);
  // v22 SW-055: the same IMGSET() pass the browser's render() runs, so the painted cover photos carry srcset/sizes
  if(m&&!/<script/i.test(m[0])){let html=typeof ctx.IMGSET==="function"?String(ctx.IMGSET(m[0])):m[0];
   // the first cover photo is the profile's largest paint: load it now (high priority) instead of lazily
   html=html.replace(/<img\b[^>]*>/,x=>/\sloading="lazy"/.test(x)?x.replace(/\sloading="lazy"/,' fetchpriority="high"'):x);const t=(html.match(/<img\b[^>]*>/)||[])[0]||"";const at=k=>(new RegExp("\\s"+k+'="([^"]*)"').exec(t)||[])[1]||"";
   const img=at("src");v={html:prettyHrefs(html),img:img&&/^\/(img|u)\//.test(img)?img:null,srcset:at("srcset"),sizes:at("sizes")}}}}
 catch(e){v=null}finally{api.DB=save}PRE_PRO={k,v};return v}
function prePro(req,h,id){if(sessionUid(req))return h;const c=proCover(id);if(!c)return h;const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;
 if(PRE_TOP)h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP.replace(" on-home",""));
 // v22 SW-055: a responsive preload (imagesrcset/imagesizes identical to the <img>, so the browser reuses it) with the
 // smallest copy as href, like the home hero. It goes right after the viewport meta so phones size it against the real viewport.
 if(c.img){const sm=c.srcset?(c.srcset.split(",")[0].trim().split(/\s+/)[0]||c.img):c.img;
  const tag=c.srcset?`<link rel="preload" as="image" href="${xe(sm)}" imagesrcset="${xe(c.srcset)}" imagesizes="${xe(c.sizes||"100vw")}" fetchpriority="high">`:`<link rel="preload" as="image" href="${xe(c.img)}" fetchpriority="high">`;
  h=h.replace(/<meta name="viewport"[^>]*>/,x=>x+tag)}
 // the cover gets the bandwidth first; the loader at the end of <body> fetches the app scripts right after it paints
 h=h.replace(/<link rel="preload" href="\/js\/[^"]+" as="script">/g,"");
 return h.replace(re,()=>'<div id="pre11"><section class="px">'+c.html+'</section></div>')}
// v13 (QA SW-018): the public snapshot is the same for every signed-out visitor, so build it at most every 3 s instead of per request
// v20 perf: signed-out /prices gets the real price-guide H1 and cards inside <main> (plus the site
// header), so the largest paint is the heading instead of waiting on app JS. That keeps the mobile
// Lighthouse median at 90+; without it, LCP and a ~0.085 header shift swing the score into the 80s.
let PRE_PRICES={v:-1,h:null};
function pricesHtml(){if(PRE_PRICES.v===VER&&PRE_PRICES.h)return PRE_PRICES.h;const save=api.DB;let h=null;
 try{if(api.VIEWS&&api.VIEWS.prices){try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}
  const s=JSON.parse(JSON.stringify(snapshot(null)));s.me=null;s.theme="light";s.recent=[];api.DB=s;
  const out=String(api.VIEWS.prices(null,{})||"");if(out&&!/<script/i.test(out))h=prettyHrefs(out)}}
 catch(e){h=null}finally{api.DB=save}PRE_PRICES={v:VER,h};return h}
function prePrices(req,h){if(sessionUid(req)||!PRE_TOP)return h;const body=pricesHtml();if(!body)return h;
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP.replace(" on-home",""));
 return h.replace(re,()=>'<div id="pre11">'+body+'</div>')}
// v27 perf: signed-out /pros and /jobs get the same treatment as /prices: the real page (rendered by the same VIEWS.<view>
// the browser runs, from the public signed-out snapshot only) plus the site header inside <main>, so the heading paints
// before the app JS. Without it the mobile Lighthouse LCP (the hero subtitle) waits on the app bundle and lands near 3.6 s.
// v38 perf: signed-out /myhome (the sign-in card) is prerendered the same way, with the same sign-in methods the page carries.
let PRE_VIEW={v:-1,m:new Map()};const PRE_VIEWS=new Set(["pros","jobs","myhome","signup","dash","estimate","post","travel","odd"]);
// v70 perf: signed-out /odd is prerendered too: its first HTML has the Odd jobs heading and the list placeholder (VIEWS.odd before the lz70 chunk), so the heading paints before the app JS (mobile Lighthouse was 75-87, LCP ~4.1 s).
// v60 perf (QA v59 idea 1): signed-out /post (the request wizard's first step) is prerendered the same way (mobile Lighthouse was
// 87 local / 93 live, LCP 3.1-4.0 s waiting on app JS). The server has no sessionStorage, so it always renders step 1 of a fresh
// request; a visitor with a draft in progress (sw11post) gets the skeleton back before first paint, as the app renders their step.
// v57 (QA deep batch 2 idea 1): /estimate (photo-to-quote) is prerendered too, signed out from the public snapshot and signed in
// (/estimate and /estimate/<id>) from that person's own snapshot like /office (mobile Lighthouse was 87-88, LCP ~3.9 s).
// v58 (SW-119): each page starts from the prefilled sample form (EST58 in src/v2.js), so the ballpark is in the first HTML.
const EST57_RESET='ESTF=Object.assign({},EST58);ESTPHOTO=null';
// v40: signed-out /signup is prerendered too, so its first HTML carries the same honest sign-in card the app renders.
const PRE_AUTHV=new Set(["myhome","signup","dash"]);
// v47 perf: signed-out /dash is the same sign-in card, so it is prerendered too (mobile Lighthouse was 88-89, LCP ~3.8 s, waiting on app JS).
// The live "Log in" card (client-post.js LOGINF) is added to /signup by the app after it mounts; the prerender carries the same static
// markup in the same place, so the first paint already has the password log-in and the app's takeover doesn't move anything.
const PRE_LOGINF=(()=>{try{const m=/const LOGINF=`([^`$]*)`;/.exec(fs.readFileSync(path.join(__dirname,"client-post.js"),"utf8"));return m?m[1]:""}catch(e){return""}})();
function viewHtml(v,sub){if(PRE_VIEW.v!==VER)PRE_VIEW={v:VER,m:new Map()};if(PRE_VIEW.m.size>400)PRE_VIEW.m.clear();/* v39: the sign-in card copy depends on whether codes can be delivered right now */const ck=PRE_AUTHV.has(v)?v+"|"+JSON.stringify(AUTH.methods()):sub?v+"|"+sub:v;if(PRE_VIEW.m.has(ck))return PRE_VIEW.m.get(ck);const save=api.DB;let h=null;
 try{if((PRE_VIEWS.has(v)||v==="hire")&&api.VIEWS&&api.VIEWS[v]){try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}
  if(PRE_AUTHV.has(v)){try{vm.runInContext("AUTHM="+JSON.stringify(AUTH.methods()),ctx)}catch(e){}}
  if(v==="estimate"){try{vm.runInContext(EST57_RESET,ctx)}catch(e){}}
  const s=JSON.parse(JSON.stringify(snapshot(null)));s.me=null;s.theme="light";s.recent=[];api.DB=s;
  let out=String(api.VIEWS[v](sub||null,{})||"");if(PRE_AUTHV.has(v)){if(v==="signup"&&PRE_LOGINF&&!out.includes('id="loginf"')){const k=out.indexOf('<div class="authgrid');if(k>=0)out=out.slice(0,k)+PRE_LOGINF+out.slice(k)}
   // the same password fields build-live.js adds to the browser's sign-up forms (cu-p, pms-p), so the first paint matches
   if(!out.includes('id="cu-p"'))out=out.split('<div class="fld"><label for="cu-z">').join('<div class="fld"><label for="cu-p">Password (8+ characters)</label><input id="cu-p" name="password" type="password" autocomplete="new-password" minlength="8" required></div><div class="fld"><label for="cu-z">');
   if(!out.includes('id="pms-p"'))out=out.split('<div class="fld"><label for="pms-z"').join('<div class="fld"><label for="pms-p">Password (8+ characters)</label><input id="pms-p" name="password" type="password" autocomplete="new-password" minlength="8"></div><div class="fld"><label for="pms-z"')}
  if(out&&!/<script/i.test(out)&&(out.match(/<h1[\s>]/g)||[]).length===1)h=prettyHrefs(typeof ctx.IMGSET==="function"?String(ctx.IMGSET(out)):out)}}
 catch(e){h=null}finally{api.DB=save}PRE_VIEW.m.set(ck,h);return h}
const CRIT61=require("./lib/crit61.js").make(path.join(__dirname,"public/css")),CRIT61_V=new Set(["post","estimate","signup","pros","jobs","myhome","travel"]);
function preView(req,h,v){if(sessionUid(req)||!PRE_TOP)return h;const body=viewHtml(v);if(!body)return h;
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP.replace(" on-home",""));
 // v63 perf: signed-out /travel is prerendered too (mobile Lighthouse was 90, LCP ~3.5 s waiting on app JS); its hero photo is the
 // largest paint, so it loads at high priority like the /p/<id> cover.
 const b63=v==="travel"?body.replace(/<img\b[^>]*>/,x=>/\sloading="lazy"|fetchpriority=/.test(x)?x:x.replace(/^<img/,'<img fetchpriority="high"')):body;
 h=h.replace(re,()=>'<div id="pre11">'+b63+'</div>'+(v==="post"?PRE60_DRAFT:""));
 // v61 perf: the first paint of signed-out /post, /estimate and /signup uses an inlined critical CSS subset (lib/crit61.js)
 return CRIT61_V.has(v)?CRIT61.apply(h):h}
const PRE60_DRAFT='<script>try{var d60=JSON.parse(sessionStorage.getItem("sw11post")||"null");if(d60&&(d60.cat||d60.step)){var e60=document.getElementById("pre11");e60.outerHTML=\'<div class="sk11 wrap" aria-hidden="true"><i style="height:34px;width:42%"></i><i style="height:16px;width:64%"></i><i style="height:220px"></i></div>\'}}catch(e){}</script>';
// v45: /hire pages are prerendered for signed-out visitors the same way (header + the page from the public snapshot).
function preHire(req,h,sub){if(sessionUid(req)||!PRE_TOP)return h;let body=viewHtml("hire",sub||"");if(!body)return h;
 // the first pro photo is the largest paint on a phone (like /find): fetch it now instead of lazily
 body=body.replace(/<img\b[^>]*>/,x=>/\sloading="lazy"/.test(x)?x.replace(/\sloading="lazy"/,' fetchpriority="high"'):x);
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP.replace(" on-home",""));
 return h.replace(re,()=>'<div id="pre11">'+body+'</div>')}
// v45: launch SEO. Structured data only ever reaches a page when withMeta allows it (SAWYER_INDEXABLE=1 and not noindex).
const SEO45=(()=>{const V=n=>{try{return vm.runInContext(n,ctx)}catch(e){return null}};const ORG=o=>({"@type":"Organization","@id":o+"/#org",name:BRAND.name,url:o,logo:o+"/icons/icon-512.png"});
 const strip=s=>String(s||"").replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim();
 const crumbs=(o,list)=>({"@type":"BreadcrumbList",itemListElement:list.map(([n,u],i)=>({"@type":"ListItem",position:i+1,name:n,item:o+u}))});
 const realPros=(t,c)=>{const f=V("h45Pros");try{return (f?f(t,c):[]).filter(x=>x&&x.u&&!isDemo(x.u))}catch(e){return[]}};
 return{
  home:o=>({"@context":"https://schema.org","@graph":[ORG(o),{"@type":"WebSite","@id":o+"/#site",name:BRAND.name,url:o+"/",publisher:{"@id":o+"/#org"},potentialAction:{"@type":"SearchAction",target:{"@type":"EntryPoint",urlTemplate:o+"/find?q={search_term_string}"},"query-input":"required name=search_term_string"}}]}),
  view:(req,v,p)=>{const o=ORIGIN(req);if(!/^\/[a-z]+\/?$/.test(p))return null;
   if(v==="faq"){const F=V("FAQS");if(!Array.isArray(F)||!F.length)return null;return{"@context":"https://schema.org","@type":"FAQPage",mainEntity:F.map(([q,a])=>({"@type":"Question",name:strip(q),acceptedAnswer:{"@type":"Answer",text:strip(a)}}))}}
   if(v==="pros"||v==="pricing")return{"@context":"https://schema.org","@type":"Service",name:BRAND.name+" Pro plan",serviceType:"Contractor listing, job leads and business tools",url:o+"/"+v,provider:ORG(o),areaServed:{"@type":"Country",name:"United States"},offers:{"@type":"Offer",price:"20.00",priceCurrency:"USD",priceSpecification:{"@type":"UnitPriceSpecification",price:"20.00",priceCurrency:"USD",unitCode:"MON",referenceQuantity:{"@type":"QuantitativeValue",value:1,unitCode:"MON"}},description:"Flat $20 a month. No lead fees. Free for customers."}};
   return null},
  hire:(req,hp)=>{const o=ORIGIN(req),parse=V("h45Parse"),r=parse&&parse(hp);if(!r)return null;const title=TITLE("hire",hp||null),desc=String((V("h45Desc")||(()=>""))(hp||"")),noun=V("h45Noun"),slug=V("h45Slug");
   if(!r.trade&&r.city)return{title,desc,noindex:!V("h45Trades")().some(t=>realPros(t,r.city).length),ld:{"@context":"https://schema.org","@graph":[crumbs(o,[["Home","/"],["Hire a pro","/hire"],[r.city.t,"/hire/"+r.city.s]])]}};
   if(!r.city){const list=[["Home","/"],["Hire a pro","/hire"]];if(r.trade)list.push([r.trade,"/hire/"+slug(r.trade)]);return{title,desc,noindex:false,ld:{"@context":"https://schema.org","@graph":[crumbs(o,list)]}}}
   const t=r.trade,c=r.city,real=realPros(t,c),rg=(V("h45Range")||(()=>null))(t,c),faq=(V("h45Faq")||(()=>[]))(t,c),path="/hire/"+slug(t)+"/"+c.s;
   const g=[crumbs(o,[["Home","/"],["Hire a pro","/hire"],[t,"/hire/"+slug(t)],[c.t,path]]),
    Object.assign({"@type":"Service",name:noun(t)+" in "+c.t,serviceType:t,url:o+path,provider:{"@id":o+"/#org"},areaServed:{"@type":"City",name:c.name,containedInPlace:{"@type":"State",name:c.st}}},rg?{offers:{"@type":"AggregateOffer",lowPrice:String(rg.low),highPrice:String(rg.high),priceCurrency:"USD"}}:{}),
    ORG(o),
    {"@type":"ItemList",name:noun(t)+" near "+c.t,numberOfItems:real.length,itemListElement:real.slice(0,12).map((x,i)=>({"@type":"ListItem",position:i+1,item:Object.assign({"@type":"HomeAndConstructionBusiness",name:x.u.biz||x.u.name,url:o+"/p/"+x.u.id,address:{"@type":"PostalAddress",postalCode:String(x.u.zip||""),addressCountry:"US"}},x.u.rating&&x.u.reviews?{aggregateRating:{"@type":"AggregateRating",ratingValue:(+x.u.rating).toFixed(1),reviewCount:x.u.reviews}}:{})}))},
    {"@type":"FAQPage",mainEntity:faq.map(([q,a])=>({"@type":"Question",name:q,acceptedAnswer:{"@type":"Answer",text:a}}))}];
   /* thin-page guard: a city page with no real (non-demo) pro stays noindex and carries no schema */
   return{title,desc,noindex:!real.length,ld:real.length?{"@context":"https://schema.org","@graph":g}:null}},
  staticUrls:()=>["/find","/prices","/pros","/pricing","/faq","/about","/travel","/jobs","/projects","/hire","/terms","/privacy","/contact"],
  hireUrls:()=>{const out=[],T=V("h45Trades"),C=V("h45Cities"),slug=V("h45Slug");if(!T||!C)return out;const cities=C();
   for(const t of T()){let any=false;for(const c of cities)if(realPros(t,c).length){out.push("/hire/"+slug(t)+"/"+c.s);any=true}if(any)out.push("/hire/"+slug(t))}for(const c of cities)if(T().some(t=>realPros(t,c).length))out.push("/hire/"+c.s);return out}}})();
// v41 perf: a signed-in /dash is prerendered from that person's snapshot so the first HTML already has the
// dashboard heading (LCP) instead of the short skeleton, and JS waits for that paint the same way as other prerendered pages.
// The site header is reserved in CSS (min-height on #top) so SHELL filling it doesn't shift the page. Never cached.
function dashHtml(req){const uid=sessionUid(req);if(!uid||!api.VIEWS||!api.VIEWS.dash)return null;const save=api.DB;let h=null;
 try{try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}
  const st=JSON.parse(JSON.stringify(snapshot(uid)));st.theme="light";if(!Array.isArray(st.recent))st.recent=[];api.DB=st;
  const out=String(api.VIEWS.dash(null,{})||"");
  if(out&&!/<script/i.test(out)&&(out.match(/<h1[\s>]/g)||[]).length===1)h=prettyHrefs(typeof ctx.IMGSET==="function"?String(ctx.IMGSET(out)):out)}
 catch(e){h=null}finally{api.DB=save}return h}
function preDash(req,h){if(!sessionUid(req))return h;const body=dashHtml(req);if(!body)return h;
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 // v41 perf (signed-in /dash LCP 4.0s on pro dashboards): the dashboard heading is Plus Jakarta 600, which wasn't
 // preloaded, so the heading text waited out the font block period and painted after the app JS started (Lighthouse
 // then counted all app JS toward LCP). Preload the same faces /find does so the heading paints with the first frame.
 h=h.replace(/(<link rel="preload" href="\/fonts\/plus-jakarta-sans-800\.woff2"[^>]*>)/,x=>x+FIND_FONTS);
 // v44 perf: the dashboard starts with the dashboard-only stylesheet subset (src/v44.js swaps the full one in when needed)
 if(DASH_CSS&&DASHX_CSS)h=h.replace(/<link rel="stylesheet" href="\/css\/app\.[0-9a-f]{10}\.css">/,()=>'<link rel="stylesheet" href="/css/'+DASH_CSS+'" id="css44" data-full="/css/'+DASHX_CSS+'">');
 return h.replace(re,()=>'<div id="pre11">'+body+'</div>')}
// v50 perf: signed-in /office/<tab> and /project/<id> get the same treatment as a signed-in /dash (mobile Lighthouse was
// 83-85 on Office > Reports and a project page, LCP ~4.3 s: the page text waited for all app JS). Rendered by the same
// VIEWS the browser runs, from that person's own snapshot (the same data /api/state sends them). Never cached.
const PRE_SIGNED=new Set(["office","project","estimate"]);
function signedHtml(req,v,arg,q){const uid=sessionUid(req);if(!uid||!PRE_SIGNED.has(v)||!api.VIEWS||!api.VIEWS[v])return null;const save=api.DB;let h=null;
 try{try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}if(v==="estimate"){try{vm.runInContext(EST57_RESET,ctx)}catch(e){}}
  const st=JSON.parse(JSON.stringify(snapshot(uid)));st.theme="light";if(!Array.isArray(st.recent))st.recent=[];api.DB=st;
  const out=String(api.VIEWS[v](arg,q)||"");
  if(out&&!/<script/i.test(out)&&/<h1[\s>]/.test(out))h=prettyHrefs(typeof ctx.IMGSET==="function"?String(ctx.IMGSET(out)):out)}
 catch(e){h=null}finally{api.DB=save}return h}
function preSigned(req,h,v,arg,q){const body=signedHtml(req,v,arg,q);if(!body)return h;
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 h=h.replace(/(<link rel="preload" href="\/fonts\/plus-jakarta-sans-800\.woff2"[^>]*>)/,x=>x+FIND_FONTS);
 return h.replace(re,()=>'<div id="pre11">'+body+'</div>')}
const CSS_FILES=(()=>{try{return fs.readdirSync(path.join(__dirname,"public/css"))}catch(e){return[]}})();
const DASH_CSS=CSS_FILES.find(f=>/^dash\.[0-9a-f]{10}\.css$/.test(f))||null,DASHX_CSS=CSS_FILES.find(f=>/^dashx\.[0-9a-f]{10}\.css$/.test(f))||null;
// v22 perf: signed-out /find gets the same treatment as /prices: the real search results (rendered by the same VIEWS.find
// the browser runs, from the public snapshot, with the same query) and the site header inside <main>, so the page paints
// before the app JS. Cached per query string and data version; the app re-renders it in place when it mounts.
let PRE_FIND={v:-1,m:new Map()};const FIND_KEYS=new Set(["cat","sub","q","zip","miles","min","ver","now","sort","view","emerg","rapid"]);
function findHtml(search){if(PRE_FIND.v!==VER)PRE_FIND={v:VER,m:new Map()};const key=String(search||"");if(PRE_FIND.m.has(key))return PRE_FIND.m.get(key);
 const save=api.DB;let h=null;
 try{if(api.VIEWS&&api.VIEWS.find){try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}
  const q={};for(const [k,v] of new URLSearchParams(key)){if(!FIND_KEYS.has(k)||k in q||v.length>80)throw new Error("not prerendered");q[k]=String(v)}
  const s=JSON.parse(JSON.stringify(snapshot(null)));s.me=null;s.theme="light";s.recent=[];api.DB=s;
  const out=String(api.VIEWS.find(null,q)||"");if(out&&!/<script/i.test(out)){h=prettyHrefs(typeof ctx.IMGSET==="function"?String(ctx.IMGSET(out)):out);
   // the first result photo is usually the largest paint on a phone: fetch it now instead of lazily
   h=h.replace(/<img\b[^>]*>/,x=>/\sloading="lazy"/.test(x)?x.replace(/\sloading="lazy"/,' fetchpriority="high"'):x);
   // the results are real, so the brief loading skeleton the app shows over them starts hidden
   h=h.split('class="skel-ov"').join('class="skel-ov gone"')}}}
 catch(e){h=null}finally{api.DB=save}if(PRE_FIND.m.size>100)PRE_FIND.m.clear();PRE_FIND.m.set(key,h);return h}
// The header, filters and cards use four more font files than other pages start with. Loading them up front keeps the
// first paint in its final layout (a late font swap nudged the first card photo by a pixel, which restarted LCP).
const FIND_FONTS=["plus-jakarta-sans-500","plus-jakarta-sans-600","plus-jakarta-sans-700","sawyer-wm-800"].filter(n=>fs.existsSync(path.join(__dirname,"public/fonts",n+".woff2"))).map(n=>`<link rel="preload" href="/fonts/${n}.woff2" as="font" type="font/woff2" crossorigin>`).join("");
function preFind(req,h,search){if(sessionUid(req)||!PRE_TOP)return h;const body=findHtml(search);if(!body)return h;
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 h=h.replace(/(<link rel="preload" href="\/fonts\/plus-jakarta-sans-800\.woff2"[^>]*>)/,x=>x+FIND_FONTS);
 h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP.replace(" on-home",""));
 return h.replace(re,()=>'<div id="pre11">'+body+'</div>')}
// v23 perf: signed-out /job/<id> gets the real job page inside <main> (plus the site header), rendered by the same
// VIEWS.job the browser runs, from the public (signed-out) snapshot only: the same data any signed-out visitor's browser
// already receives (no escrow, cases, private photos or quote prices). /compare/<id> is owner-only and is never prerendered.
let PRE_JOB={v:-1,m:new Map()};
function jobHtml(id){if(PRE_JOB.v!==VER)PRE_JOB={v:VER,m:new Map()};if(PRE_JOB.m.has(id))return PRE_JOB.m.get(id);const save=api.DB;let h=null;
 try{if(api.VIEWS&&api.VIEWS.job){try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}
  const s=JSON.parse(JSON.stringify(snapshot(null)));s.me=null;s.theme="light";s.recent=[];
  if((s.jobs||[]).some(j=>j.id===id)){api.DB=s;const out=String(api.VIEWS.job(id,{})||"");
   if(out&&!/<script/i.test(out)&&/<h1[\s>]/.test(out))h=prettyHrefs(typeof ctx.IMGSET==="function"?String(ctx.IMGSET(out)):out)}}}
 catch(e){h=null}finally{api.DB=save}if(PRE_JOB.m.size>300)PRE_JOB.m.clear();PRE_JOB.m.set(id,h);return h}
function preJob(req,h,id){if(sessionUid(req)||!PRE_TOP)return h;const body=jobHtml(id);if(!body)return h;
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP.replace(" on-home",""));
 return h.replace(re,()=>'<div id="pre11">'+body+'</div>')}
// v25 perf: signed-out /t/<id> (traveler call) gets the real call page inside <main> plus the site header, rendered by the
// same VIEWS.tcall the browser runs, from the public (signed-out) snapshot only: the call's public facts (rate, per diem,
// hours, location, license, dates, open spots) and nothing an applicant or the contractor keeps private (no applications,
// notes, invites, emails or phones). Signed-in visitors get the normal app page.
let PRE_CALL={v:-1,m:new Map()};
function callHtml(id){if(PRE_CALL.v!==VER)PRE_CALL={v:VER,m:new Map()};if(PRE_CALL.m.has(id))return PRE_CALL.m.get(id);const save=api.DB;let h=null;
 try{if(api.VIEWS&&api.VIEWS.tcall){try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}
  const s=JSON.parse(JSON.stringify(snapshot(null)));s.me=null;s.theme="light";s.recent=[];
  if((s.tcalls||[]).some(c=>c.id===id)){api.DB=s;const out=String(api.VIEWS.tcall(id,{})||"");
   if(out&&!/<script/i.test(out)&&(out.match(/<h1[\s>]/g)||[]).length===1&&!/@[\w-]+\.[a-z]{2,}/i.test(out))h=prettyHrefs(typeof ctx.IMGSET==="function"?String(ctx.IMGSET(out)):out)}}}
 catch(e){h=null}finally{api.DB=save}if(PRE_CALL.m.size>300)PRE_CALL.m.clear();PRE_CALL.m.set(id,h);return h}
function preCall(req,h,id){if(sessionUid(req)||!PRE_TOP)return h;const body=callHtml(id);if(!body)return h;
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 // the call header's chips and stats use the 500-700 weights: load them up front (as on /find) so a late font swap
 // doesn't re-wrap the chip row and nudge the heading on phones
 h=h.replace(/(<link rel="preload" href="\/fonts\/plus-jakarta-sans-800\.woff2"[^>]*>)/,x=>x+FIND_FONTS);
 h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP.replace(" on-home",""));
 return h.replace(re,()=>'<div id="pre11">'+body+'</div>')}
// v49 perf (QA v48 idea 1): a signed-out /i/<token> (customer link) gets the bill itself inside <main> plus the site
// header, rendered by the same VIEWS.i the browser runs, from the guest copy (v48View: no customer ids, reminders,
// recurring setup or private line costs) and the public snapshot only. The invoice paper paints before the app JS
// (mobile Lighthouse was 95 on live, LCP 3.0 s). Never cached: the page is built per request and sent no-store.
function invHtml(g){if(!g||!api.VIEWS||!api.VIEWS.i)return null;const save=api.DB,had=Object.prototype.hasOwnProperty.call(ctx,"__INV48"),prev=ctx.__INV48;let h=null;
 try{try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}const s=JSON.parse(JSON.stringify(snapshot(null)));s.me=null;s.theme="light";s.recent=[];api.DB=s;ctx.__INV48=g;
  const out=String(api.VIEWS.i(g.tok,{})||"");
  if(out&&!/<script/i.test(out)&&/id="paper"/.test(out))h=prettyHrefs(typeof ctx.IMGSET==="function"?String(ctx.IMGSET(out)):out)}
 catch(e){h=null}finally{api.DB=save;if(had)ctx.__INV48=prev;else delete ctx.__INV48}return h}
function preInv(req,h,g){if(sessionUid(req)||!PRE_TOP)return h;const body=invHtml(g);if(!body)return h;
 const re=/<div class="sk11 wrap" aria-hidden="true">[\s\S]*?<\/div>/;if(!re.test(h))return h;h=noJsPreload(h);
 // the bill's numbers and headings use the 500-700 weights: load them up front (as on /t/<id>) so a late font swap doesn't re-wrap the paper
 h=h.replace(/(<link rel="preload" href="\/fonts\/plus-jakarta-sans-800\.woff2"[^>]*>)/,x=>x+FIND_FONTS);
 h=h.replace('<header class="top" id="top"></header>',()=>PRE_TOP.replace(" on-home",""));
 return h.replace(re,()=>'<div id="pre11">'+body+'</div>')}
function pubST(){const n=Date.now();if(n-PUB_ST.t>3000||!PUB_ST.s||PUB_ST.v!==VER)PUB_ST={t:n,s:sj(snapshot(null)),v:VER};return PUB_ST.s}
// v16 (QA SW-018): a signed-out /p/<id> page inlines only the data that profile needs (the pro, their reviews, quotes,
// consults, the jobs and crew projects they're part of), about 10 KB instead of the whole
// public snapshot. The slim copy is used only if the profile renders byte-for-byte the same from it as from the full
// public snapshot (checked once per pro per data version); otherwise the full snapshot is inlined as before. The
// browser loads the rest right after first paint, and before any other page renders.
let SLIM={v:-1,m:new Map()};
function renderPro(st,id){const save=api.DB,mr=Math.random,dn=Date.now,t0=dn();let x=7;
 try{vm.runInContext("V4N={};V4Q=0",ctx)}catch(e){}
 Math.random=()=>{x=(x*16807)%2147483647;return x/2147483647};Date.now=()=>t0;
 try{const s=JSON.parse(JSON.stringify(st));s.me=null;s.theme="light";s.recent=[];api.DB=s;return String(api.VIEWS.pro(id,{})||"")}catch(e){return null}finally{api.DB=save;Math.random=mr;Date.now=dn}}
function slimFor(full,id){const s={};for(const k of Object.keys(full))s[k]=Array.isArray(full[k])?[]:full[k];
 const tok=JSON.stringify(id),has=o=>JSON.stringify(o).includes(tok);
 const qj=new Set((full.quotes||[]).filter(q=>q.cid===id).map(q=>q.job));
 s.reviews=(full.reviews||[]).filter(r=>r.cid===id);s.quotes=(full.quotes||[]).filter(q=>q.cid===id);s.consults=(full.consults||[]).filter(c=>c.pro===id);
 s.jobs=(full.jobs||[]).filter(j=>j.hired===id||qj.has(j.id)||has([j.interested||[],j.invited||[]]));
 s.projects=(full.projects||[]).filter(has);const pms=new Set(s.projects.map(p=>p.pm).filter(Boolean));
 s.users=(full.users||[]).filter(u=>u.id===id||pms.has(u.id));s._v=0;s.partial=id;return s}
function pubSlim(id){if(process.env.SLIM_P==="0")return null;if(SLIM.v!==VER)SLIM={v:VER,m:new Map()};if(SLIM.m.has(id))return SLIM.m.get(id);let out=null;
 try{if(api.VIEWS&&api.VIEWS.pro){const full=snapshot(null),sl=slimFor(full,id);const a=renderPro(full,id),b=renderPro(sl,id);if(a&&a===b)out=sj(sl);else console.warn("slim /p/"+id+" differs from full; inlining the full public state")}}catch(e){out=null}
 if(SLIM.m.size>500)SLIM.m.clear();SLIM.m.set(id,out);return out}
function withMeta(req,m){let h=INDEX().toString();const o=ORIGIN(req);const block=!indexable()||!!m.noindex;const robots=block?`<meta name="robots" content="noindex, nofollow" data-sawyer-robots="${indexable()?"demo":"beta"}">`:"";const og=`<meta property="og:type" content="${m.type||"website"}"><meta property="og:site_name" content="Sawyer"><meta property="og:title" content="${xe(m.title)}"><meta property="og:description" content="${xe(m.desc)}"><meta property="og:url" content="${xe(o+(m.path||"/"))}"><meta property="og:image" content="${xe(o+(m.img||"/img/hero.webp"))}"><meta property="og:image:alt" content="${xe(m.imgAlt||"Sawyer: hire pros you'd trust with your house")}"><meta property="og:locale" content="en_US"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${xe(m.title)}"><meta name="twitter:description" content="${xe(m.desc)}"><meta name="twitter:image" content="${xe(o+(m.img||"/img/hero.webp"))}"><link rel="canonical" href="${xe(o+(m.path||"/"))}">`+robots+(m.ld&&!block?`<script type="application/ld+json">${sj(m.ld)}</script>`:"");
 h=h.replace(/<title>[^<]*<\/title>/,`<title>${xe(m.title)}</title>`).replace(/<meta name="description" content="[^"]*">/,`<meta name="description" content="${xe(m.desc)}">`+og);
 // v21 perf: the ~92 KB public snapshot is no longer inlined. Every page starts fetch("/api/state") from <head> (window.__STP)
 // and the script loader hands it to the app before boot, so the HTML stays small and boot never blocks on a synchronous XHR.
 // A signed-out /p/<id> still inlines its slim (~10 KB) per-profile state (v16), never private state.
 const slim=!sessionUid(req)&&m.slim?pubSlim(m.slim):null;
 // Both go right after the viewport meta: an image preload placed before it is sized against the 980 px default
 // viewport, which made phones fetch the 1600w hero as well as the 800w one.
 const vp=/<meta name="viewport"[^>]*>/;
 h=h.replace(vp,x=>x+(slim?`<script>window.__ST=${slim}</script>`:`<script>window.__STP=fetch("/api/state",{credentials:"same-origin"}).then(function(r){return r.json()}).catch(function(){return null})</script>`));
 // v38 perf (Lighthouse best practices on sign-in pages such as signed-out /myhome): the sign-in methods ship in the page,
 // so the sign-in card no longer asks for them with a synchronous XHR. Same object as GET /api/auth/methods, no secrets.
 {let am="";try{am=JSON.stringify(AUTH.methods()).replace(/</g,"\\u003c")}catch(e){}if(am)h=h.replace(vp,x=>x+`<script>window.__AUTHM=${am}</script>`)}
 // the home hero is preloaded near the top of <head> so it starts before the stylesheet and fonts
 if((m.path||"/")==="/")h=h.replace(vp,x=>x+`<link rel="preload" as="image" href="/img/hero-sm.webp" imagesrcset="/img/hero-sm.webp 800w, /img/hero.webp 1600w" imagesizes="(max-width: 900px) 100vw, 50vw" fetchpriority="high">`);
 return h}
// v22: first-HTML titles match what the app sets after it mounts (v8Meta / v22Title), so the tab text doesn't flip.
let TOWN=null;function townS(z){try{if(!TOWN)TOWN=vm.runInContext("townOf",ctx);return String(TOWN(z)||"")}catch(e){return String(z||"")}}
// v23 (SW-056): every first-HTML title comes from the app's own sawyerTitle() (src/v23.js), the same function the app
// runs after each render, so the tab text is identical before and after the app mounts.
let STITLE=null;function TITLE(v,p){try{if(!STITLE)STITLE=vm.runInContext("sawyerTitle",ctx);return String(STITLE(v,p,DB()))}catch(e){return "Sawyer"}}
// v47 SEO: every first-HTML description comes from the app's own sawyerDesc() (src/v47.js), the same function v8Meta runs
// after each render, so record pages get their own text (never the home page's) and it doesn't change when the app mounts.
let SDESC=null;function DESC(v,p){try{if(!SDESC)SDESC=vm.runInContext("sawyerDesc",ctx);const x=SDESC(v,p==null?null:p,DB());return x?String(x):null}catch(e){return null}}
function proTitle(u){return TITLE("pro",u.id)}
function jobTitle(v,j){return TITLE(v,j.id)}
function SEO_PAGE(req,k,id){const d=DB(),o=ORIGIN(req);if(k==="p"){const u=(d.users||[]).find(x=>x.id===id&&x.role==="contractor");if(!u)return null;const town=String(u.zip||"");const name=u.biz||u.name;const demo=isDemo(u);
  return prePro(req,withMeta(req,{title:proTitle(u),desc:DESC("pro",id)||`${name}, ${String(u.trade||"").toLowerCase()} pro. ${u.rating?(+u.rating).toFixed(1)+" stars from "+(u.reviews||0)+" verified reviews. ":""}Free quotes, no lead fees.`,path:"/p/"+id,slim:id,type:"profile",img:u.cover||"/img/pro-1.webp",noindex:demo,ld:demo?null:Object.assign({"@context":"https://schema.org","@type":"HomeAndConstructionBusiness",name,url:o+"/p/"+id,address:{"@type":"PostalAddress",postalCode:town,addressCountry:"US"}},u.rating&&u.reviews?{aggregateRating:{"@type":"AggregateRating",ratingValue:(+u.rating).toFixed(1),reviewCount:u.reviews}}:{})}),id)}
 const c=(d.tcalls||[]).find(x=>x.id===id);if(!c)return null;
 // v36 (SW-082): a call whose contractor deleted their account is the same generic 404 as an unknown id, except for its hired travelers and staff
 if(c.ownerGone36){const su=sessionUid(req),me_=su&&(d.users||[]).find(u=>u.id===su);if(!(me_&&(me_.staff||(c.apps||[]).some(a=>a&&a.uid===su&&a.status==="hired"))))return null}
 const org=(d.users||[]).find(x=>x.id===c.by)||{};const demo=isDemo(c);
 return preCall(req,withMeta(req,{title:TITLE("tcall",id),desc:DESC("tcall",id)||`$${c.rate}/hr${c.perDiem?" + $"+c.perDiem+"/day per diem":""}, about ${c.weeks} weeks. Rate, per diem and layoff risk up front.`,path:"/t/"+id,img:"/img/tr-wire.webp",noindex:demo,ld:demo?null:{"@context":"https://schema.org","@type":"JobPosting",title:c.title,description:c.desc||c.title,datePosted:new Date(c.date||Date.now()).toISOString().slice(0,10),employmentType:"CONTRACTOR",hiringOrganization:{"@type":"Organization",name:org.biz||"Sawyer contractor"},jobLocation:{"@type":"Place",address:{"@type":"PostalAddress",addressLocality:c.loc||"",addressRegion:c.state||"",addressCountry:"US"}},baseSalary:{"@type":"MonetaryAmount",currency:"USD",value:{"@type":"QuantitativeValue",value:c.rate,unitText:"HOUR"}}}}),id)}
function sitemapUrls(){if(!indexable())return ["/"];const d=DB();return ["/"].concat(SEO45.staticUrls(),SEO45.hireUrls(),(d.users||[]).filter(u=>u.role==="contractor"&&u.biz&&!isDemo(u)).map(u=>"/p/"+u.id),(d.tcalls||[]).filter(c=>c.status!=="closed"&&!isDemo(c)).map(c=>"/t/"+c.id))}
function robotsTxt(base){if(!indexable())return "# Sawyer beta on a temporary domain. Demo listings must not be indexed.\n# Launch switch (one line), on the custom domain: SAWYER_INDEXABLE=1\n# Also set SAWYER_BASE_URL=https://your-domain\n\nUser-agent: *\nDisallow: /\n";return "# Indexing is on because SAWYER_INDEXABLE=1. Demo records are omitted from the sitemap.\n\nUser-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /auth/\nDisallow: /u/\n\nSitemap: "+base+"/sitemap.xml\n"}
// A pretty URL or /p /t path that points at a demo pro, job, project or traveler call.
function pathDemo(p){const d=DB();let m=/^\/([pt])\/([A-Za-z0-9_-]{1,40})$/.exec(p);if(m)return isDemo(m[1]==="p"?(d.users||[]).find(u=>u.id===m[2]):(d.tcalls||[]).find(c=>c.id===m[2]));
 m=/^\/(pro|traveler)\/([\w.-]{1,60})\/?$/.exec(p);if(m)return isDemo((d.users||[]).find(u=>u.id===m[2]));
 m=/^\/job\/([\w.-]{1,60})\/?$/.exec(p);if(m)return isDemo((d.jobs||[]).find(j=>j.id===m[1]));
 m=/^\/project\/([\w.-]{1,60})\/?$/.exec(p);if(m)return isDemo((d.projects||[]).find(x=>x.id===m[1]));
 m=/^\/tcall\/([\w.-]{1,60})\/?$/.exec(p);if(m)return isDemo((d.tcalls||[]).find(c=>c.id===m[1]));return false}
// SW-007: pretty URLs for app views (/prices, /find, /job/j12 ...) serve the app; the client maps the path to its #/ route.
const VIEW_META={odd:["Odd jobs","Post small one-off jobs like yard cleanup, snow shoveling, dog poop cleanup and junk hauling, or pick one up near you."],bookings:["Bookings","Services and free consults you booked on Sawyer."],find:["Find pros","Search licensed, reviewed local pros by trade and distance. Free for customers."],prices:["Price guide","Typical prices for common home projects, adjusted by ZIP code."],pricing:["Pricing","Free for customers. Pros pay a flat $20/mo with no lead fees."],pros:["For pros","A flat $20/month gets you a profile, job-board leads and the business tools. No lead fees."],faq:["FAQ","Answers about quotes, reviews, payments and the pro plan."],about:["About","Why Sawyer exists and how it keeps reviews honest."],jobs:["Job board","Open jobs from customers near you. Pros quote free."],post:["Request a pro","Describe your project and get matched with local pros."],travel:["Traveling electricians","Traveler calls with rate, per diem and layoff risk up front."],traveling:["Traveling electricians","Traveler calls with rate, per diem and layoff risk up front."],signup:["Sign up","Customers are free. Pros pay a flat $20/mo."],credits:["Photo credits","Credits for the real Pexels photos used on Sawyer, with links to each photographer."],hire:["Hire a pro by trade and city","Browse local pros by trade and city, with local price ranges and reviews only from finished jobs."],projects:["Crew openings","Multi-trade projects that need crews: the trades, the dates and how many of each are still needed. Pros apply free."],newproject:["Post a project","Post a multi-trade project, list how many of each trade you need, and book the whole crew in one place."],join:["Create a pro profile","List your business for a flat $20/mo with no lead fees. Invoices, estimates, expenses and license tracking are included."],cmp:["Compare pros","Compare up to three pros side by side: rating, typical price, distance, reply time and license."],estimate:["Photo-to-quote estimate","Get a typical price range for your project from a few details and a photo, before you ask for quotes."],newtravel:["Post a traveler call","Post a call for traveling electricians with the rate, per diem, hours and dates up front."],travme:["Traveler profile","Your traveling electrician profile: license cards, references, availability and saved calls."],tdash:["Traveler pipeline","Applicants and hires for your traveler calls."],myhome:["My home","Your home's maintenance schedule, warranties, past jobs and the pros you've hired, in one place."],dash:["Dashboard","Your Sawyer dashboard."],account:["Account","Your sign-in methods, password and data."],office:["The Office","Invoices, estimates, customers, expenses, timesheets and licenses for your business."],bills:["My invoices","Invoices from the pros you hired, with one place to pay."],inbox:["Inbox","Your notices from Sawyer."],msgs:["Messages","Your messages on Sawyer."],saved:["Saved pros","Pros you saved on Sawyer."],schedule:["Schedule","Your appointments and visits."],homelog:["Home log","Maintenance, warranties and receipts for your home."],statement:["Statement","Open invoices from one business."],consults:["Consults","Your booked consults."]};
// v45: signed-in and per-person views are never indexed, even after SAWYER_INDEXABLE=1.
const PRIV_V45=new Set(["dash","account","office","invedit","invoice","pay","bills","msgs","inbox","saved","welcome","schedule","track","case","consults","homelog","board","mod","verify","statement","myhome","lodging","wallet","perdiem","tdash","travme","newtravel","newproject","estimate","cmp","ref","bookings"]);
// v21 SW-016: in-app links are pretty now, so any /<view>[/<id or sub-path>] serves the app (ids may be URL-encoded)
function viewRoute(p){const m=/^\/([a-z0-9]{2,20})(?:\/([\w.%~@+-]{1,120}(?:\/[\w.%~@+-]{1,120}){0,2}))?\/?$/.exec(p);if(!m||m[1]==="notfound"||m[1]==="api"||m[1]==="auth")return null;const V=api.VIEWS||{};return Object.prototype.hasOwnProperty.call(V,m[1])?m[1]:null}
// SW-108: never cache.put a no-store/private response, and never store a signed-in or tokenized
// navigation (including /office/*, /project/*, /dash, /i/*) under "/". The only document in the
// cache is the public signed-out shell, fetched without credentials. activate drops every older
// cache name; a "sawyer-clear" message (sent on sign-out) deletes this cache too, then recaches the shell.
// v56 SW-118: a failed navigation (offline, or the server can't be reached) for a private page while someone is signed in
// gets the "You're offline" card (lib/offline56.js) with the signed-in header, never the guest shell. The app tells the worker
// whether someone is signed in (and their first name) with a "sawyer-session" message; the flag lives in this cache under
// /__s56 and goes away with sign-out's "sawyer-clear". Every other failed navigation (/ included) still gets the cached public
// shell, now marked data-off56 with a slim "You're offline" bar so it doesn't pretend to be live.
// v57 (QA v56 idea 2): that public shell carries data-s57="<first name>" when someone is signed in, so the app swaps its guest chrome for a signed-in chip.
const OFF56_HTML=require("./lib/offline56.js").page(BRAND.name);
const OFF56_CSP="default-src 'none'; script-src '"+"sha256-"+crypto.createHash("sha256").update(/<script>([\s\S]*?)<\/script>/.exec(OFF56_HTML)[1],"utf8").digest("base64")+"'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const OFF56_BAR='<div id="off56b" role="status" style="background:#0F2A44;color:#F7F6F3;font:600 14px/1.4 \'Plus Jakarta Sans\',\'Plus Jakarta Sans Fallback\',system-ui,sans-serif;text-align:center;padding:8px 12px">You\'re offline. Showing what was already loaded.</div>';
const SW_JS=`const C="sawyer-v71";const OFF56=${JSON.stringify(OFF56_HTML)},OFF56_CSP=${JSON.stringify(OFF56_CSP)},OFF56_BAR=${JSON.stringify(OFF56_BAR)};const SHELL=["/icons/icon-192.png","/img/hero.webp","/img/hero-sm.webp","/fonts/plus-jakarta-sans-400.woff2","/fonts/plus-jakarta-sans-800.woff2"];
function noStore(x){const h=(x&&x.headers&&x.headers.get("Cache-Control")||"").toLowerCase();return /(?:^|,)\\s*(?:no-store|private)\\b/.test(h)}
function pubPath(u){try{const p=new URL(u,location.origin).pathname;return p==="/"||p==="/index.html"}catch(e){return false}}
function privPath(u){try{return /^\\/(office|project|dash|i|account|invedit|invoice|pay|bills|msgs|inbox|saved|welcome|schedule|track|case|consults|homelog|board|mod|verify|statement|myhome|lodging|wallet|perdiem|tdash|travme|newtravel|newproject|estimate|cmp|ref|bookings)(\\/|$)/.test(new URL(u,location.origin).pathname)}catch(e){return true}}
function putIf(c,req,x){return x&&x.ok&&!noStore(x)?c.put(req,x):Promise.resolve()}
function shell(){return caches.open(C).then(c=>Promise.all([c.addAll(SHELL).catch(()=>{}),fetch(new Request("/",{credentials:"omit",cache:"no-store"})).then(x=>putIf(c,"/",x)).catch(()=>{})]))}
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(shell())});
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("message",e=>{if(e.data&&e.data.type==="sawyer-clear")e.waitUntil(caches.keys().then(ks=>Promise.all(ks.map(k=>caches.delete(k)))).then(()=>shell()));
 if(e.data&&e.data.type==="sawyer-session"){const n=String(e.data.n||"").replace(/[^\\p{L}\\p{M}' .-]/gu,"").trim().slice(0,24);e.waitUntil(caches.open(C).then(c=>e.data.on?c.put("/__s56",new Response(JSON.stringify({on:1,n}),{headers:{"Content-Type":"application/json","Cache-Control":"no-cache"}})):c.delete("/__s56")))}});
function sess56(){return caches.open(C).then(c=>c.match("/__s56")).then(x=>x?x.json():null).catch(()=>null)}
function esc56(s){return String(s).replace(/[&<>"']/g,ch=>"&#"+ch.charCodeAt(0)+";")}
function offPage56(s){const n=s&&s.n?esc56(s.n):"";const who=s&&s.on?'<span class="who"><span class="av" aria-hidden="true">'+(n?n.charAt(0).toUpperCase():"✓")+'</span><span>'+(n||"Your account")+'<small>Signed in</small></span></span>':"";
 const msg=s&&s.on?"You're still signed in. This page needs a connection, so it opens as soon as you're back online.":"This page needs a connection. It opens as soon as you're back online.";
 return new Response(OFF56.replace("%WHO%",who).replace("%MSG%",msg),{status:200,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":OFF56_CSP}})}
function mark56(x,s){const who=s&&s.on?' data-s57="'+esc56(s.n||"")+'"':"";return x.text().then(t=>{const h=new Headers(x.headers);h.delete("content-length");h.delete("content-encoding");return new Response(t.replace("<html",'<html data-off56=""'+who).replace("<body>","<body>"+OFF56_BAR),{status:x.status,statusText:x.statusText,headers:h})})}
function offNav56(r){return sess56().then(s=>privPath(r.url)&&s&&s.on?offPage56(s):caches.match("/").then(x=>x?mark56(x,s):offPage56(s)))}
self.addEventListener("push",e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={body:e.data?e.data.text():""}}
 e.waitUntil(self.registration.showNotification(String(d.title||"Sawyer").slice(0,80),{body:String(d.body||"").slice(0,240),icon:"/icons/icon-192.png",badge:"/icons/favicon-48.png",tag:d.tag||undefined,renotify:!!d.tag,data:{url:typeof d.url==="string"&&d.url.charAt(0)==="/"&&d.url.charAt(1)!=="/"?d.url:"/inbox"}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const u=new URL((e.notification.data&&e.notification.data.url)||"/inbox",location.origin).href;
 e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(cs=>{for(const c of cs){if(c.url.indexOf(location.origin)===0&&"focus" in c){return c.focus().then(w=>w&&w.navigate?w.navigate(u):w).catch(()=>self.clients.openWindow(u))}}return self.clients.openWindow(u)}))});
self.addEventListener("pushsubscriptionchange",e=>{e.waitUntil(fetch("/api/push/key").then(r=>r.json()).then(k=>{const b=atob(k.key.replace(/-/g,"+").replace(/_/g,"/"));const a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return self.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:a})}).then(s=>fetch("/api/push/subscribe",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({sub:s.toJSON()})})).catch(()=>{}))});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET")return;const u=new URL(r.url);if(u.origin!==location.origin||u.pathname.startsWith("/api/")||u.pathname.startsWith("/auth/"))return;
 if(r.mode==="navigate"){e.respondWith(fetch(r).then(x=>{if(pubPath(r.url)&&!privPath(r.url)&&!noStore(x))fetch(new Request("/",{credentials:"omit",cache:"no-store"})).then(y=>caches.open(C).then(c=>putIf(c,"/",y))).catch(()=>{});return x}).catch(()=>offNav56(r)));return}
 if(/^\\/(img|icons|u|fonts|js|css)\\//.test(u.pathname))e.respondWith(caches.match(r).then(h=>h||fetch(r).then(x=>{if(x.ok&&!noStore(x)){const y=x.clone();caches.open(C).then(c=>c.put(r,y))}return x})))});`;
const SEC={"X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"same-origin","Permissions-Policy":"geolocation=(), camera=(), microphone=()"};
// SW-003: app pages get a strict CSP. Inline boot scripts are allowed by their exact sha256 hash (computed per response),
// app code only from this origin, no inline event handlers, no plugins, no framing, no foreign form posts.
function cspFor(html,req){const hs=new Set();for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))hs.add("'sha256-"+crypto.createHash("sha256").update(m[1],"utf8").digest("base64")+"'");
 return["default-src 'self'","script-src 'self' "+[...hs].join(" "),"style-src 'self' 'unsafe-inline'","img-src 'self' data: blob:","font-src 'self' data:","connect-src 'self'","media-src 'self' blob:","worker-src 'self'","manifest-src 'self'","object-src 'none'","base-uri 'self'","form-action 'self'","frame-ancestors 'none'"].concat(isHttps(req)?["upgrade-insecure-requests"]:[]).join("; ")}
// v63 SW-132: a page that only has the loading skeleton (nothing prerendered) tells a JS-off visitor what's going on
// instead of showing grey blocks forever, with links to the pages that work without JavaScript.
const NOSCRIPT63='<noscript><div class="wrap ns63" style="padding:28px 0"><h1>This page needs JavaScript</h1><p>Turn on JavaScript to use this part of Sawyer. These pages work without it: <a href="/">Home</a> · <a href="/find">Find a pro</a> · <a href="/post">Post a job</a> · <a href="/prices">Price guide</a> · <a href="/jobs">Job board</a> · <a href="/contact">Contact</a></p></div></noscript>';
function sendHtml(res,req,code,html,extra){if(typeof html==="string"&&!html.includes('id="pre11"')&&html.includes('<div class="sk11 wrap" aria-hidden="true">'))html=html.replace('<div class="sk11 wrap" aria-hidden="true">',()=>NOSCRIPT63+'<div class="sk11 wrap" aria-hidden="true">');res.writeHead(code,Object.assign({"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache","Content-Security-Policy":cspFor(html,req)},extra||{}));return res.end(html)}
/* ---- photo uploads: images only, 5 MB max, magic bytes checked, stored under DATA_DIR/uploads ---- */
const IMG={"image/jpeg":{ext:"jpg",ok:b=>b[0]===0xff&&b[1]===0xd8&&b[2]===0xff},"image/png":{ext:"png",ok:b=>b.slice(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))},"image/webp":{ext:"webp",ok:b=>b.slice(0,4).toString("latin1")==="RIFF"&&b.slice(8,12).toString("latin1")==="WEBP"}};
function upload(req,res){
 const send=(res,code,o)=>{if(code!==200)o.status=code;res.writeHead(code,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(o))};
 const o=req.headers.origin;if(o&&req.headers.host&&new URL(o).host!==req.headers.host)return send(res,403,{error:"Bad origin"});
 const uid=sessionUid(req);if(!uid){req.resume();return send(res,401,{error:"Sign in to upload photos"})}
 const type=String(req.headers["content-type"]||"").split(";")[0].trim().toLowerCase(),t=IMG[type];
 if(!t){req.resume();return send(res,415,{error:"JPEG, PNG or WebP images only"})}
 if(+req.headers["content-length"]>MAX_UPLOAD){req.resume();return send(res,413,{error:"Photos must be 5 MB or smaller"})}
 if(limited("up:"+uid,30,60*60e3)){req.resume();return send(res,429,{error:"Upload limit reached, try again later"})}
 let n=0,c=[],dead=false;
 req.on("data",b=>{if(dead)return;n+=b.length;if(n>MAX_UPLOAD){dead=true;send(res,413,{error:"Photos must be 5 MB or smaller"});req.resume()}else c.push(b)});
 req.on("end",()=>{if(dead)return;let buf=Buffer.concat(c);if(buf.length<12||!t.ok(buf))return send(res,415,{error:"That file isn't a valid image"});
  // v16: full structure check. Refuses HTML/script hidden in or after the image (polyglots), trims trailing bytes, removes GPS.
  const sf=IMGSAFE.check(type,buf);if(!sf.ok)return send(res,415,{error:sf.error});buf=sf.buf;
  const name=crypto.randomBytes(16).toString("hex")+"."+t.ext;fs.writeFileSync(path.join(UPLOADS,name),buf);
  const kind=(/\bkind=coi\b/.test(String(req.url||""))||String(req.headers["x-sawyer-upload"]||"")==="coi")?"coi":"photo";
  db.prepare("INSERT INTO uploads(name,uid,type,size,created,kind) VALUES(?,?,?,?,?,?)").run(name,uid,type,buf.length,Date.now(),kind);send(res,200,{ok:true,url:(kind==="coi"?"/api/coi/":"/u/")+name})})}
const ownsUpload=(uid,url)=>{const name=uploadName(url);return !!(name&&db.prepare("SELECT 1 FROM uploads WHERE name=? AND uid=?").get(name,uid))};
function serveUpload(res,name,extra){const f=path.join(UPLOADS,path.basename(name));if(!fs.existsSync(f))return send(res,404,{error:"Not found"});const ext=name.split(".").pop();
 res.writeHead(200,Object.assign({"Content-Type":ext==="jpg"?"image/jpeg":"image/"+ext,"Content-Security-Policy":"default-src 'none'; sandbox"},extra||{}));return fs.createReadStream(f).pipe(res)}

/* ---- passwordless, passkeys, OAuth (lib/auth.js) ---- */
// SW-040: border-box sizing (the 100%-wide card plus its padding overflowed by 8px at 390px), long words wrap,
// and the page carries the brand: house mark, Plus Jakarta Sans (self-hosted, font-src 'self'), linen + navy.
// v48: error pages (4xx/5xx) are never indexed: a robots meta + X-Robots-Tag, and an optional description of their own.
// v54: contact messages, newest KEEP (2,000) in appdata "contact54". No IP is stored.
const CONTACT54=require("./lib/contact.js");
let C54=(()=>{try{const a=JSON.parse((getKV.get("contact54")||{}).v||"[]");return Array.isArray(a)?a.filter(x=>x&&typeof x==="object"&&typeof x.id==="string"):[]}catch(e){return[]}})();
function c54Save(){if(C54.length>CONTACT54.KEEP)C54=C54.slice(-CONTACT54.KEEP);setKV.run("contact54",JSON.stringify(C54),Date.now())}
function contact54(req,res,p,url){const staffPath=p.startsWith("/staff");const noi=!indexable();
 const CSP="default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
 const uid=sessionUid(req),u=uid&&(DB().users||[]).find(x=>x.id===uid);
 const out=(code,html,extra)=>sendHtml(res,req,code,html,Object.assign({"Content-Security-Policy":CSP,"Cache-Control":"no-store","Referrer-Policy":"same-origin"},noi||staffPath||code>=400?{"X-Robots-Tag":"noindex, nofollow"}:{},extra||{}));
 const sameOrigin=()=>{const o=req.headers.origin;if(o&&o!=="null"){try{return new URL(o).host===req.headers.host}catch(e){return false}}const rf=req.headers.referer;if(rf){try{return new URL(rf).host===req.headers.host}catch(e){return false}}return true};
 const isForm=()=>/application\/x-www-form-urlencoded/.test(req.headers["content-type"]||"");
 if(!staffPath){
  if(req.method==="GET"||req.method==="HEAD"){const sent=/^C-[A-Z2-9]{6}$/.test(url.searchParams.get("sent")||"")?url.searchParams.get("sent"):null;
   return out(200,CONTACT54.formPage({origin:ORIGIN(req),noindex:noi,brand:BRAND.name,email:u&&u.role!=="deleted"?u.email:"",sent}))}
  if(req.method!=="POST")return htmlPage(res,405,"Method not allowed","");
  if(!isForm())return htmlPage(res,415,"Bad request","<p>Send the form from the <a href=\"/contact\">contact page</a>.</p>");
  if(!sameOrigin())return htmlPage(res,403,"Blocked","<p>Cross-site form post refused.</p>");
  return(async()=>{let f={};try{f=await formBody(req)}catch(e){return out(413,CONTACT54.formPage({origin:ORIGIN(req),noindex:noi,brand:BRAND.name,err:"That message is too long."}))}
   const signedEmail=u&&u.role!=="deleted"&&/@/.test(u.email||"")?String(u.email).toLowerCase():"";
   const chk=CONTACT54.validate(f,signedEmail);
   if(chk.err)return out(400,CONTACT54.formPage({origin:ORIGIN(req),noindex:noi,brand:BRAND.name,err:chk.err,v:chk.v,field:chk.field}));
   // a filled honeypot is a bot: answer like a success, keep nothing
   if(String(f.website||"").trim()){res.writeHead(303,{Location:"/contact?sent="+CONTACT54.newRef()+"#sent","Cache-Control":"no-store"});return res.end()}
   if(limited("c54:"+ip(req),5,10*60e3)||limited("c54e:"+chk.v.email,5,60*60e3)||limited("c54all",300,24*3600e3))return out(429,CONTACT54.formPage({origin:ORIGIN(req),noindex:noi,brand:BRAND.name,err:"You've sent several messages in a short time. Please wait a few minutes and try again.",v:chk.v}));
   const v=chk.v,ref=CONTACT54.newRef();
   const acct=u&&u.role!=="deleted"?((u.biz||u.name||"Account")+" ("+(u.role==="contractor"?"pro":u.role||"customer")+", "+u.id+")"):"";
   C54.push({id:"c54"+require("crypto").randomBytes(6).toString("hex"),ref,at:Date.now(),topic:v.topic,name:v.name||(u&&u.role!=="deleted"&&u.name)||"",email:v.email,msg:v.msg,uid:u?u.id:null,acct,status:"open"});c54Save();
   const to=String(process.env.CONTACT_TO||"").trim();
   if(to&&mailer.configured()&&mailer.mailable(to)){const mail=mailer.noticeEmail({brand:BRAND.name,heading:"New contact message "+ref+": "+CONTACT54.TOPIC[v.topic],body:"From "+(v.name||"(no name)")+" <"+v.email+">"+(acct?" · signed in as "+acct:"")+"\n\n"+v.msg,ctaUrl:ORIGIN(req)+"/staff/contact",ctaLabel:"Open contact messages"});
    mailer.send({to,subject:mail.subject,text:mail.text,html:mail.html}).catch(()=>{})}
   res.writeHead(303,{Location:"/contact?sent="+ref+"#sent","Cache-Control":"no-store"});return res.end()})()}
 // staff page
 if(!u||!u.staff){if(!u)return htmlPage(res,401,"Trust team only","<p>Sign in with a Sawyer trust team account to read contact messages.</p><p><a href=\"/signup\">Sign in</a>, then open this page again.</p>");return htmlPage(res,404,"Page not found","<p>That page doesn't exist. <a href=\"/\">Go to the home page</a></p>")}
 if(req.method==="GET"||req.method==="HEAD")return out(200,CONTACT54.staffPage({origin:ORIGIN(req),brand:BRAND.name,items:C54,tab:url.searchParams.get("t")==="done"?"done":"open",persistent:!!STORE.persistent}));
 if(req.method!=="POST")return htmlPage(res,405,"Method not allowed","");
 if(!isForm()||!sameOrigin())return htmlPage(res,403,"Blocked","<p>Cross-site form post refused.</p>");
 return(async()=>{let f={};try{f=await formBody(req)}catch(e){f={}}const x=C54.find(m=>m.id===String(f.id||""));
  if(x&&(f.do==="done"||f.do==="reopen")){x.status=f.do==="done"?"done":"open";if(f.do==="done"){x.doneAt=Date.now();x.doneBy=u.id}else{delete x.doneAt;delete x.doneBy}c54Save()}
  res.writeHead(303,{Location:"/staff/contact"+(f.do==="reopen"?"?t=done":"")+(x?"#m-"+x.id:""),"Cache-Control":"no-store"});return res.end()})()}
function htmlPage(res,code,title,inner,opt){const e=v=>String(v).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));const hd48={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; form-action 'self'; frame-ancestors 'none'"};if(code>=400)hd48["X-Robots-Tag"]="noindex, nofollow";res.writeHead(code,hd48);
 const head48=(code>=400?'<meta name="robots" content="noindex, nofollow">':"")+(opt&&opt.desc?'<meta name="description" content="'+e(opt.desc)+'">':"");
 if(opt&&opt.chrome64)return res.end(page64(title,inner,head48));
 res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F7F6F3"><title>${e(title)} · ${BRAND.name}</title>${head48}<style>@font-face{font-family:"Plus Jakarta Sans";src:url(/fonts/plus-jakarta-sans-400.woff2) format("woff2");font-weight:400;font-display:swap}@font-face{font-family:"Plus Jakarta Sans";src:url(/fonts/plus-jakarta-sans-700.woff2) format("woff2");font-weight:700;font-display:swap}${FONT62.CSS}*,*::before,*::after{box-sizing:border-box}html,body{max-width:100%;overflow-x:hidden}body{font:16px/1.55 ${FONT62.STACK};background:#F7F6F3;color:#0F2A44;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px 16px}main{background:#fff;max-width:420px;width:100%;padding:28px 24px;border-radius:16px;border:1px solid #E4E0D6;box-shadow:0 10px 40px -20px rgba(15,42,68,.3);overflow-wrap:anywhere}.brand{display:flex;align-items:center;gap:8px;margin:0 0 18px;font-weight:700;font-size:18px;color:#0F2A44;text-decoration:none;letter-spacing:-.01em}h1{font-size:22px;line-height:1.25;margin:0 0 12px}.demo{background:#FFF4D6;border:1px solid #E8C25A;color:#6B4E00;font-weight:700;font-size:13px;letter-spacing:.04em;padding:8px 12px;border-radius:8px;margin-bottom:14px}label{display:block;font-weight:600;font-size:14px;margin:12px 0 0}input{display:block;width:100%;padding:11px 12px;margin-top:6px;border:1px solid #C9CFD4;border-radius:10px;font:inherit}button{margin-top:18px;width:100%;padding:12px;border:0;border-radius:10px;background:#0F2A44;color:#fff;font:700 16px "Plus Jakarta Sans",system-ui,sans-serif;cursor:pointer}a{color:#1D4E89}</style></head><body><main><a class="brand" href="/"><svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true"><rect x="31.5" y="6.5" width="5" height="9" rx="1.2" fill="#C94A12"/><path d="M24 5.2L42.5 19.4V39A4 4 0 0 1 38.5 43H9.5A4 4 0 0 1 5.5 39V19.4Z" fill="#0F2A44" stroke="#0F2A44" stroke-width="1.6" stroke-linejoin="round"/><path d="M29.6 22.2A5.1 4.6 0 1 0 24 26.4A5.1 4.6 0 1 1 18.4 30.6" fill="none" stroke="#F7F6F3" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>${BRAND.name}</a><h1>${e(title)}</h1>${inner}</main></body></html>`)}
// v64 (SW-146 / VIS-5): 404 pages get the full site chrome (beta strip, header + main nav, phone tab bar, navy footer) with a
// search box and the most useful links, instead of a bare centered card. Static HTML + inline CSS only (this CSP has no scripts or images).
const C64=require("./lib/chrome64.js");
const REDIR64={"/help":"/faq","/support":"/contact","/how-it-works":"/","/messages":"/msgs","/dashboard":"/account","/settings":"/account","/services":"/hire","/categories":"/find","/legal":"/terms","/forgot":"/signup?mode=signin","/forgot-password":"/signup?mode=signin","/reset":"/signup?mode=signin","/reset-password":"/signup?mode=signin"};
function page64(title,inner,head){const e=C64.esc;return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F7F6F3"><title>${e(title)} · ${BRAND.name}</title>${head}<style>@font-face{font-family:"Plus Jakarta Sans";src:url(/fonts/plus-jakarta-sans-400.woff2) format("woff2");font-weight:400;font-display:swap}@font-face{font-family:"Plus Jakarta Sans";src:url(/fonts/plus-jakarta-sans-700.woff2) format("woff2");font-weight:700;font-display:swap}${FONT62.CSS}*,*::before,*::after{box-sizing:border-box}html,body{max-width:100%;overflow-x:hidden}body{font:16px/1.55 ${FONT62.STACK};background:#F7F6F3;color:#0F2A44;margin:0}main.c64m{max-width:640px;margin:40px auto 0;padding:0 16px}main.c64m .c64card{background:#fff;padding:28px 24px;border-radius:18px;border:1px solid #E6E1D8;box-shadow:0 1px 2px rgba(15,42,68,.06),0 18px 40px -24px rgba(15,42,68,.35);overflow-wrap:anywhere}main.c64m h1{font-size:28px;line-height:1.2;margin:0 0 10px;letter-spacing:-.02em}main.c64m a{color:#1D4E89}${C64.CSS}</style></head><body>${C64.header({brand:BRAND.name})}<main class="c64m" id="main" tabindex="-1"><div class="c64card"><h1>${e(title)}</h1>${inner}${C64.notFoundExtras()}</div></main>${C64.footer({brand:BRAND.name})}${C64.tabs({})}</body></html>`}
function callGone48(res){return htmlPage(res,404,"Traveler call not found","<p>That traveler call isn't on Sawyer. It may have been filled, closed or removed by the contractor.</p><p><a href=\"/travel\">See open traveler calls</a></p>",{desc:"This traveler call isn't on Sawyer anymore. See open calls for traveling electricians with the rate and per diem up front."})}
function createUser({role,name,email,phone}){const d=DB();d.me=null;const nm=String(name||"").trim().slice(0,80);const em=email||("sms-"+String(phone).replace(/\D/g,"")+"@phone.invalid");
 if(db.prepare("SELECT 1 FROM accounts WHERE email=?").get(em))return{ok:false,msg:"That email already has an account"};
 let r;try{r=role==="pro"?api.A.signupPro({name:nm||"New pro",email:em,biz:(nm||"New")+" (finish setup)",trade:"Handyman",zip:"78704",phone:phone||""}):role==="pm"?api.A.signupPM({name:nm||"New member",biz:"Your company",email:em,zip:"78704"}):api.A.signupCustomer(nm||"New member",em,"78704")}catch(e){console.error("signup exception",e&&e.stack||e);d.me=null;if(dirty)persist();return{ok:false,msg:"Something went wrong on our side. Try again, or contact us if it keeps happening.",status:500}}
 const id=d.me;d.me=null;if(!r||!r.ok||!id){if(dirty)persist();return{ok:false,msg:(r&&r.msg)||"Sign-up failed, check the form."}}
 const u=d.users.find(x=>x.id===id);u.needsSetup=true;if(phone)u.phone=phone;if(!email)u.emailHidden=true;if(role==="business"){u.acct="business";u.locations=[];u.recurring=[]}
 db.prepare("INSERT INTO accounts(uid,email,salt,hash,role,created,phone) VALUES(?,?,?,?,?,?,?)").run(id,em,"","",u.role,Date.now(),phone||null);persist();return{ok:true,uid:id}}
// v13 SW-033: sessions started by a one-time code in the last 15 minutes may set a new password without the old one (forgot password).
const CODE_SESS=new Map();const codeFresh=req=>{const t=cookies(req).swsid,e=t&&CODE_SESS.get(t);return !!(e&&e>Date.now())};
const makeAuth=require("./lib/auth.js");
function emailIsReal(email){const em=String(email||"").trim().toLowerCase();if(!em)return false;const row=db.prepare("SELECT uid FROM accounts WHERE email=?").get(em);
 if(row){const u=DB().users.find(x=>x.id===row.uid);return !(u&&u.demo&&!u.staff)}
 const u=DB().users.find(x=>x&&x.role!=="deleted"&&(x.email||"").toLowerCase()===em);return !!(u&&(!u.demo||u.staff))}
function demoMayAdopt(uid){const u=DB().users.find(x=>x.id===uid);return !!(u&&u.demo&&!u.staff)}
const AUTH=makeAuth({onCodeLogin:t=>{CODE_SESS.set(t,Date.now()+15*60e3);if(CODE_SESS.size>5000)for(const[k,v]of CODE_SESS)if(v<Date.now())CODE_SESS.delete(k)},db,limited,ip:r=>ip(r),newSession,setCookie,sessionUid,send,createUser,SESS_DAYS,brand:BRAND,html:htmlPage,emailIsReal,demoMayAdopt,markDemo:uid=>{const u=DB().users.find(x=>x.id===uid);if(u&&!u.demo){u.demo=true;persist()}}});
function mailOrigin(){return String(process.env.SAWYER_BASE_URL||process.env.PUBLIC_URL||"").trim().replace(/\/$/,"")}
function notifIds(){return new Set((DB().notifs||[]).map(n=>n.id))}
async function deliverVerifyEmails(before){
 if(!mailer.configured()||!before)return;
 const fresh=(DB().notifs||[]).filter(n=>n&&!before.has(n.id)&&n.link==="verify");
 const origin=mailOrigin();
 for(const n of fresh){
  try{
   const row=db.prepare("SELECT email FROM accounts WHERE uid=?").get(n.to);
   const em=row&&row.email;if(!mailer.mailable(em))continue;
   const heading=/expired|comes off|came off/i.test(n.text||"")?"Your Sawyer Verified badge":"A reminder from Sawyer";
   const mail=mailer.noticeEmail({brand:BRAND.name,heading,body:n.text,ctaUrl:origin?origin+"/verify":"",ctaLabel:"Renew on Sawyer"});
   await mailer.send({to:em,subject:mail.subject,text:mail.text,html:mail.html});
  }catch(e){console.error("mailer: reminder not sent")}
 }
}

function formBody(req){return new Promise((ok,no)=>{let n=0,c=[];req.on("data",b=>{n+=b.length;if(n>16e3){no(new Error("too big"));req.destroy()}else c.push(b)});req.on("end",()=>ok(Object.fromEntries(new URLSearchParams(Buffer.concat(c).toString()))))})}
// v9 perf: brotli for big text. Fast level now, max level computed off-thread and cached for repeat bodies (the signed-out home page).
const BRC=new Map();function brot(zl,b){const buf=Buffer.isBuffer(b)?b:Buffer.from(b);if(buf.length<65536)return zl.brotliCompressSync(buf,{params:{[zl.constants.BROTLI_PARAM_QUALITY]:5}});
 const k=require("crypto").createHash("sha1").update(buf).digest("base64");const hit=BRC.get(k);if(hit&&hit!=="busy")return hit;
 if(!hit){BRC.set(k,"busy");zl.brotliCompress(buf,{params:{[zl.constants.BROTLI_PARAM_QUALITY]:11,[zl.constants.BROTLI_PARAM_SIZE_HINT]:buf.length}},(e,z)=>{if(e){BRC.delete(k);return}BRC.set(k,z);if(BRC.size>24)BRC.delete(BRC.keys().next().value)})}
 return zl.brotliCompressSync(buf,{params:{[zl.constants.BROTLI_PARAM_QUALITY]:5}})}
// v12: embeddable review widget for a pro's own website (iframe). Read-only public data, framable by any site.
function embedPage(req,res,id,url){const d=DB();const u=(d.users||[]).find(x=>x.id===id&&x.role==="contractor");res.removeHeader("X-Frame-Options");
 const hd={"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=300","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors *; base-uri 'none'; form-action 'none'"};
 if(!u){res.writeHead(404,hd);return res.end("<!doctype html><title>Not found</title><p style='font:14px system-ui'>This widget isn't connected to a Sawyer profile.</p>")}
 const rv=(d.reviews||[]).filter(r=>r.cid===id).sort((a,b)=>b.date-a.date);const n=rv.length,avg=n?rv.reduce((a,r)=>a+r.stars,0)/n:0;const o=ORIGIN(req);const nm=String(u.biz||u.name).replace(/ \(demo\)$/,"");
 const st=k=>"<span class=s aria-hidden=true>"+"★".repeat(Math.round(k))+"<i>"+"★".repeat(5-Math.round(k))+"</i></span>";const first=uid=>{const c=(d.users||[]).find(x=>x.id===uid);return c?xe(String(c.name||"Customer").split(" ")[0]+" "+(String(c.name||"").split(" ")[1]||"").slice(0,1)+"."):"Customer"};
 const items=rv.slice(0,3).map(r=>{const t=String(r.text||"");return`<li><div class=h>${st(r.stars)}<b>${first(r.uid)}</b><small>${xe(new Date(r.date).toLocaleDateString("en-US",{month:"short",year:"numeric"}))}</small></div><p>${xe(t.length>170?t.slice(0,167)+"…":t)}</p><em>✓ Verified job</em></li>`}).join("");
 res.writeHead(200,hd);res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${xe(nm)} reviews · Sawyer</title><meta name="robots" content="noindex"><style>
*{box-sizing:border-box}body{margin:0;font:14px/1.45 "Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif;color:#14202B;background:#fff}
.w{border:1px solid #e3e6ee;border-radius:14px;padding:14px 16px;max-width:420px}.t{display:flex;align-items:center;gap:10px}.t b{font-size:15px;color:#0F2A44}.t small{display:block;color:#5b6475;font-size:12px}
.lg{flex:none;width:34px;height:34px;display:grid;place-items:center}.big{display:flex;align-items:baseline;gap:8px;margin:10px 0 4px}.big strong{font-size:28px;color:#0F2A44;letter-spacing:-.02em}
.s{color:#B45309;letter-spacing:1px}.s i{color:#d7dbe3;font-style:normal}ul{list-style:none;margin:8px 0 0;padding:0}li{border-top:1px solid #eef0f5;padding:10px 0}.h{display:flex;gap:8px;align-items:center}.h small{margin-left:auto;color:#5b6475;font-size:12px}
p{margin:4px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}em{font-style:normal;font-size:11.5px;color:#1f7a4d;font-weight:700}a.c{display:block;text-align:center;margin-top:8px;padding:9px;border-radius:10px;background:#c94a12;color:#fff;text-decoration:none;font-weight:700}
.n{font-size:11.5px;color:#5b6475;margin-top:8px;text-align:center}</style></head><body><div class=w><div class=t><span class=lg aria-hidden=true><svg width="34" height="34" viewBox="0 0 48 48"><rect x="31.5" y="6.5" width="5" height="9" rx="1.2" fill="#C94A12"/><path d="M24 5.2L42.5 19.4V39A4 4 0 0 1 38.5 43H9.5A4 4 0 0 1 5.5 39V19.4Z" fill="#0F2A44" stroke="#0F2A44" stroke-width="1.6" stroke-linejoin="round"/><path d="M29.6 22.2A5.1 4.6 0 1 0 24 26.4A5.1 4.6 0 1 1 18.4 30.6" fill="none" stroke="#F7F6F3" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div><b>${xe(nm)}</b><small>${xe(u.trade||"")} · reviews on Sawyer</small></div></div>
<div class=big>${n?`<strong>${avg.toFixed(1)}</strong>${st(avg)}<small>${n} verified review${n>1?"s":""}</small>`:`<small>No reviews yet. Reviews appear after finished jobs.</small>`}</div><ul>${items}</ul>
<a class=c href="${xe(o+"/p/"+u.id+"?ref=widget")}" target="_blank" rel="noopener">See all reviews on Sawyer</a><div class=n>Only customers with a finished, hired job can review.</div></div></body></html>`)}
const server=http.createServer(async(req,res)=>{
 for(const[k,v]of Object.entries(SEC))res.setHeader(k,v);
 if(isHttps(req))res.setHeader("Strict-Transport-Security","max-age=31536000; includeSubDomains");// SW-004
 const AE=req.headers["accept-encoding"]||"";if(/\b(gzip|br)\b/.test(AE)){const zl=require("zlib"),useBr=/\bbr\b/.test(AE);const wh=res.writeHead.bind(res),en=res.end.bind(res);let hd=null;
  res.writeHead=(c,h)=>{hd=[c,h||{}];return res};const wr=res.write.bind(res);res.write=(...a)=>{if(hd&&hd!=="done"){wh(...hd);hd="done"}else if(!hd){wh(res.statusCode,{});hd="done"}return wr(...a)};// v11 fix: a 2nd chunk used to re-send headers and cut streamed photos off at 64 KB
  res.end=(b,...r)=>{if(hd==="done")return en(b,...r);if(!hd)hd=[res.statusCode,{}];const[c,h]=hd;const ct=String(h["Content-Type"]||res.getHeader("Content-Type")||"");
   if(b&&typeof b!=="function"&&/text|json|javascript|xml|svg/.test(ct)&&Buffer.byteLength(b)>1024){const z=useBr?brot(zl,b):zl.gzipSync(b);h["Content-Encoding"]=useBr?"br":"gzip";h["Vary"]="Accept-Encoding";delete h["Content-Length"];res.removeHeader&&res.removeHeader("Content-Length");wh(c,h);return en(z)}
   wh(c,h);return en(b,...r)}}
 if(req.method==="HEAD")req.method="GET";// HEAD answers like GET (Node drops the body)
 const url=new URL(req.url,"http://x");const p=url.pathname;
 if(!indexable()||pathDemo(p))res.setHeader("X-Robots-Tag","noindex, nofollow");
 try{
 if(req.method==="GET"&&(p==="/"||p==="/index.html")){return sendHtml(res,req,200,preHome(req,withMeta(req,{title:TITLE("home",null),desc:DESC("home",null)||"Find trusted local contractors. Free for customers. Pros pay a flat $20/mo with no lead fees, and the business tools are included. Reviews only from completed jobs.",path:"/",ld:SEO45.home(ORIGIN(req))})))}
 if(req.method==="GET"&&/^\/img\/[a-z0-9-]+\.webp$/.test(p)){const f=path.join(__dirname,"public/img",path.basename(p));if(!fs.existsSync(f))return send(res,404,{error:"Not found"});res.writeHead(200,{"Content-Type":"image/webp","Cache-Control":"public, max-age=2592000, stale-while-revalidate=86400"});return res.end(fs.readFileSync(f))}// v21: 30 days (was 7)
 if(req.method==="GET"&&/^\/css\/(app|dash|dashx)\.[0-9a-f]{10}\.css$/.test(p)){const f=path.join(__dirname,"public/css",path.basename(p));if(!fs.existsSync(f))return send(res,404,{error:"Not found"});res.writeHead(200,{"Content-Type":"text/css; charset=utf-8","Cache-Control":"public, max-age=31536000, immutable"});return res.end(fs.readFileSync(f))}
 if(req.method==="GET"&&/^\/icons\/[a-z0-9-]+\.(png|svg|webmanifest)$/.test(p)){const f=path.join(__dirname,"public/icons",path.basename(p));if(!fs.existsSync(f))return send(res,404,{error:"Not found"});const ty={png:"image/png",svg:"image/svg+xml",webmanifest:"application/manifest+json"}[p.split(".").pop()];res.writeHead(200,{"Content-Type":ty,"Cache-Control":"public, max-age=86400","X-Content-Type-Options":"nosniff"});return res.end(fs.readFileSync(f))}
 if(req.method==="GET"&&/^\/fonts\/[a-z0-9-]+\.woff2$/.test(p)){const f=path.join(__dirname,"public/fonts",path.basename(p));if(!fs.existsSync(f))return send(res,404,{error:"Not found"});res.writeHead(200,{"Content-Type":"font/woff2","Cache-Control":"public, max-age=31536000, immutable","Access-Control-Allow-Origin":"*"});return res.end(fs.readFileSync(f))}
 if(req.method==="GET"&&/^\/js\/(a\d+|lz\d+)\.[0-9a-f]{10}\.js$/.test(p)){const f=path.join(__dirname,"public/js",path.basename(p));if(!fs.existsSync(f))return send(res,404,{error:"Not found"});res.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8","Cache-Control":"public, max-age=31536000, immutable"});return res.end(fs.readFileSync(f))}
 if(req.method==="GET"&&p==="/sw.js"){res.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8","Cache-Control":"no-cache","Service-Worker-Allowed":"/"});return res.end(SW_JS)}
 if(req.method==="GET"&&p==="/robots.txt"){res.writeHead(200,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"public, max-age=300"});return res.end(robotsTxt(ORIGIN(req)))}
 if(req.method==="GET"&&p==="/sitemap.xml"){const o=ORIGIN(req),urls=sitemapUrls();res.writeHead(200,{"Content-Type":"application/xml; charset=utf-8","Cache-Control":"public, max-age=3600"});return res.end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(u=>"<url><loc>"+xe(o+u)+"</loc></url>").join("\n")+"\n</urlset>\n")}
 {const sm=/^\/([pt])\/([A-Za-z0-9_-]{1,40})$/.exec(p);if(req.method==="GET"&&sm){const html=SEO_PAGE(req,sm[1],sm[2]);if(!html)return sm[1]==="t"?callGone48(res):htmlPage(res,404,"Not found","<p>That page doesn't exist. <a href=\"/\">Go home</a></p>");return sendHtml(res,req,200,html)}}
 // v48 (QA v47 ideas 1-2): /t/<anything else> (e.g. an encoded //evil.com) is the same real 404 as an unknown call id, noindex.
 if(req.method==="GET"&&/^\/t\/./.test(p))return callGone48(res);
 // /tcall/<id> is an old alias of /t/<id>: one 301 to the canonical page when the call exists (query kept, always a
 // same-origin path built from the validated id, never from the raw request); anything else is the real 404.
 {const tm=/^\/tcall\/(.+)$/.exec(p);if(req.method==="GET"&&tm){let id=null;try{id=decodeURIComponent(tm[1].replace(/\/$/,""))}catch(e){}
  if(id&&/^[A-Za-z0-9_-]{1,40}$/.test(id)&&(DB().tcalls||[]).some(c=>c&&c.id===id)){res.writeHead(301,{Location:"/t/"+id+(url.search||""),"Cache-Control":"public, max-age=3600"});return res.end()}
  return callGone48(res)}}
 // /traveling is the old address of the traveling-electricians guide, which now lives at /travel?tab=how (canonical /travel).
 if(req.method==="GET"&&/^\/traveling\/?$/.test(p)){const q=new URLSearchParams(url.search);if(!q.has("tab"))q.set("tab","how");res.writeHead(301,{Location:"/travel?"+q.toString(),"Cache-Control":"public, max-age=3600"});return res.end()}
 // v49 (QA v48 idea 2): extra path segments on the traveling guide and the other one-page views (/traveling/<x>,
 // e.g. an encoded //evil.com, /travel/<x>, /faq/<x>, /pricing/<x>, /about/<x>, /pros/<x>, /prices/<x>) are a real noindex
 // 404 like /tcall/<id>/extra, never a 200 copy of the page and never a redirect. None of these pages takes a sub-path.
 {const xm=/^\/(traveling|travel|faq|pricing|about|pros|prices)\/./.exec(p);if(req.method==="GET"&&xm){const home=xm[1]==="traveling"?"/travel?tab=how":"/"+xm[1];
  return htmlPage(res,404,"Page not found","<p>That page doesn't exist. <a href=\""+home+"\">Go to "+(xm[1]==="traveling"?"the traveling electricians guide":"the "+xm[1]+" page")+"</a></p>",{desc:"That Sawyer page doesn't exist. The address may have a typo or extra characters at the end."})}}
 // v48: customer links. /i/<token> opens one invoice / estimate / change order without signing in (the guest copy from
 // v48View in the app sandbox: no customer ids, reminders, recurring setup or private line costs). Never indexed or cached,
 // and the token never leaves in a Referer. Unknown, turned-off, draft and malformed tokens are the same 404.
 {const im=/^\/i\/([^/]{1,80})\/?$/.exec(p);if(req.method==="GET"&&im){const NOI={"X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Cache-Control":"no-store"};for(const[k,v]of Object.entries(NOI))res.setHeader(k,v);
  if(limited("i48:"+ip(req),120,60e3))return htmlPage(res,429,"Slow down","<p>Too many requests. Try again in a minute.</p>");
  const ua=String(req.headers["user-agent"]||""),bot=!ua||/bot|crawl|spider|slurp|lighthouse|preview|facebookexternalhit|whatsapp|slack|discord|telegram|skype/i.test(ua);
  let g=null;const pb=pushBefore();try{g=vm.runInContext("v48View",ctx)(im[1],sessionUid(req),bot)}catch(e){g=null}finally{DB().me=null}if(dirty)persist();pushAfter(pb);
  if(!g)return htmlPage(res,404,"This link isn't active","<p>The pro may have turned this link off or sent a newer one. Ask them to send it again.</p><p><a href=\"/\">Go to Sawyer</a></p>",{desc:"This Sawyer link isn't active. Ask the pro who sent it for a new one."});
  const js=JSON.stringify(g).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
  let html=withMeta(req,{title:g.title+" · "+BRAND.name,desc:g.desc,path:"/i/"+g.tok,noindex:true});html=html.replace(/<meta name="viewport"[^>]*>/,x=>x+"<script>window.__INV48="+js+"</script>");
  return sendHtml(res,req,200,preInv(req,html,g),NOI)}}
 {const em=/^\/embed\/([A-Za-z0-9_-]{1,40})$/.exec(p);if(req.method==="GET"&&em)return embedPage(req,res,em[1],url)}
 // v53: Terms of Service and Privacy Policy (lib/legal.js). Static, server-rendered, no app JS; indexable with the rest of
 // the public pages once SAWYER_INDEXABLE is on (noindex in the beta like everything else).
 {const lm=/^\/(terms|privacy)\/?$/.exec(p);if((req.method==="GET"||req.method==="HEAD")&&lm){const noi=!indexable();
  const hd={"Cache-Control":"public, max-age=600","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};if(noi)hd["X-Robots-Tag"]="noindex, nofollow";
  return sendHtml(res,req,200,LEGAL53.page(lm[1],{origin:ORIGIN(req),noindex:noi,brand:BRAND.name}),hd)}}
 // v54: Contact Sawyer (lib/contact.js). A plain form, no app JS; messages go to the trust team's /staff/contact page.
 if(/^\/contact\/?$/.test(p)||/^\/staff\/contact\/?$/.test(p))return await contact54(req,res,p,url)
 if(req.method==="GET"&&p==="/favicon.ico"){res.writeHead(200,{"Content-Type":"image/png","Cache-Control":"public, max-age=86400"});return res.end(fs.readFileSync(path.join(__dirname,"public/icons/favicon-32.png")))}
 if(req.method==="GET"&&p==="/healthz")return send(res,200,{ok:true,v:APP_VERSION,app:BRAND.name,data:VER,persistent:STORE.persistent,freshDb:FRESH_DB,dbSince:new Date(BOOT34.since).toISOString(),boots:BOOT34.boots});// v34: storage flags (no paths)
 if(req.method==="GET"&&/^\/u\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(p)){const name=path.basename(p);if(isCoiName(name))return send(res,404,{error:"Not found"});return serveUpload(res,name,{"Cache-Control":"public, max-age=31536000, immutable"})}
 if(req.method==="GET"&&/^\/api\/coi\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(p)){const name=path.basename(p);const who=sessionUid(req);if(!who)return send(res,401,{error:"Sign in first"});
  const row=db.prepare("SELECT uid,kind FROM uploads WHERE name=?").get(name);if(!row||row.kind!=="coi")return send(res,404,{error:"Not found"});
  const me_=DB().users.find(u=>u.id===who);if(row.uid!==who&&!(me_&&me_.staff))return send(res,404,{error:"Not found"});
  return serveUpload(res,name,{"Cache-Control":"private, no-store"})}

 if(req.method==="GET"&&p==="/auth/magic")return AUTH.magic(req,res,url);
 {const m=/^\/auth\/oauth\/(google|apple|microsoft|facebook)\/(start|demo|callback)$/.exec(p);if(m){
  if(m[2]==="start"&&req.method==="GET")return AUTH.oauthStart(req,res,m[1],url);
  if(m[2]==="demo"&&req.method==="GET")return AUTH.oauthDemo(req,res,m[1],url);
  if(m[2]==="callback"){if(req.method==="POST"){if(!/x-www-form-urlencoded/.test(req.headers["content-type"]||""))return htmlPage(res,415,"Bad request","");const o=req.headers.origin;if(o&&o!=="null"&&new URL(o).host!==req.headers.host&&m[1]!=="apple")return htmlPage(res,403,"Blocked","<p>Cross-site form post refused.</p>");return AUTH.oauthCallback(req,res,m[1],url,await formBody(req))}return AUTH.oauthCallback(req,res,m[1],url,null)}
  return htmlPage(res,405,"Method not allowed","")}}
 if(!p.startsWith("/api/")){
  // v46 (SW-107): hire slugs are lowercase. /hire/Plumbing/Austin-TX (or /HIRE/...) 301s to the canonical lowercase page
  // when that page exists, keeping the query string. Anything that still doesn't parse falls through to the real 404.
  if((req.method==="GET"||req.method==="HEAD")&&/^\/hire(\/|$)/i.test(p)&&/[A-Z]/.test(p)){const hp=p.toLowerCase().replace(/^\/hire\/?/,"").split("/").filter(Boolean).join("/");let parse=null;try{parse=vm.runInContext("h45Parse",ctx)}catch(e){}
   let okp=false;try{okp=!!(parse&&parse(hp))}catch(e){}if(okp&&/^[a-z0-9/-]*$/.test(hp)){res.writeHead(301,{Location:"/hire"+(hp?"/"+hp:"")+(url.search||""),"Cache-Control":"public, max-age=3600"});return res.end()}}
  // v57 (QA deep batch 1 ideas 8 and 9): /login (and /signin) go to the sign-in page, /jobs/new to the request form, instead of a 404
  // and a soft-200 copy of the job board. The query string is kept (e.g. ?next=).
  // v64 (SW-147): /login and /signin land on the sign-in view of /signup (?mode=signin), titled "Sign in · Sawyer", not "Sign up".
  if((req.method==="GET"||req.method==="HEAD")&&/^\/(?:log-?in|sign-?in|jobs\/new)\/?$/i.test(p)){const sq=(url.search||"").replace(/^\?/,"");res.writeHead(301,{Location:/jobs/i.test(p)?"/post"+(url.search||""):"/signup?mode=signin"+(sq?"&"+sq:""),"Cache-Control":"public, max-age=3600"});return res.end()}
  // v64 (SW-131 / VIS-5): common guessed addresses 301 to the real page instead of a 404 (query string kept)
  if((req.method==="GET"||req.method==="HEAD")){const g64=REDIR64[p.replace(/\/+$/,"").toLowerCase()];if(g64){res.writeHead(301,{Location:g64+(url.search||""),"Cache-Control":"public, max-age=3600"});return res.end()}}
  if(req.method==="GET"){const v=viewRoute(p);
   // v22: /pro/<id> is the same profile as /p/<id> (title, description, cover prerender, slim state); canonical stays /p/<id>
   if(v==="pro"){const pm=/^\/pro\/([A-Za-z0-9_-]{1,40})\/?$/.exec(p);if(pm){let html=SEO_PAGE(req,"p",pm[1]);
    // v64 (SW-132 retest): /pro/<id> only prerenders the cover photo, so a JS-off visitor gets the same note as the other skeleton pages, pointing to the fully server-rendered /p/<id>
    if(html){html=html.replace(/<body[^>]*>/,b=>b+'<noscript><div class="wrap ns63" style="padding:20px 0"><h1>This page needs JavaScript</h1><p>Turn on JavaScript to use this part of Sawyer, or <a href="/p/'+pm[1]+'">see this pro\'s full profile without JavaScript</a>. Also: <a href="/find">Find a pro</a> · <a href="/post">Post a job</a> · <a href="/contact">Contact</a></p></div></noscript>');return sendHtml(res,req,200,html)}
    // v63 SW-131: an unknown /pro/<id> is a real 404 like /p/<id> (it was a 200 soft 404 with a client-rendered "Page not found")
    return htmlPage(res,404,"Pro not found","<p>That pro profile isn't on Sawyer. It may have been removed or the link has a typo.</p><p><a href=\"/find\">Find a pro</a> · <a href=\"/\">Go home</a></p>",{desc:"That pro profile isn't on Sawyer anymore.",chrome64:true})}}
   if(v==="job"||v==="compare"){const jm=/^\/(?:job|compare)\/([\w.%~@+-]{1,120})\/?$/.exec(p);let jid=null;try{jid=jm&&decodeURIComponent(jm[1])}catch(e){}
    const j=jid&&(DB().jobs||[]).find(x=>x.id===jid);if(j){const html=withMeta(req,{title:jobTitle(v,j),desc:DESC(v,j.id)||(v==="compare"?"Compare bids side by side: price, timing, reviews and license, on Sawyer.":`${j.cat?j.cat+" job":"Job"} on Sawyer. Local pros quote free, and the customer compares bids side by side.`),path:p.replace(/\/$/,""),noindex:pathDemo(p)});return sendHtml(res,req,200,v==="job"?preJob(req,html,j.id):html)}
    if(v==="job"&&jid){const html=withMeta(req,{title:"Not found · Sawyer",desc:"That job isn't available.",path:p.replace(/\/$/,""),noindex:true});return sendHtml(res,req,404,html)}}
   // v27: a signed-in pro opening /join goes to the dashboard setup flow, not a second (blank) signup wizard
   if(v==="join"){const su=sessionUid(req);const su_=su&&(DB().users||[]).find(x=>x.id===su);if(su_&&su_.role==="contractor"){res.writeHead(302,{Location:"/dash?setup=1","Cache-Control":"no-store"});return res.end()}}
   // v45: trade + city pages (/hire/<trade>/<city>), prerendered, with structured data once indexing is on
   if(v==="hire"){const hp=p.replace(/^\/hire\/?/,"").replace(/\/$/,"");const H=SEO45.hire(req,hp);if(!H){res.setHeader("X-Robots-Tag","noindex, nofollow");return htmlPage(res,404,"Page not found","<p>That page doesn't exist. <a href=\"/hire\">Browse pros by trade and city</a></p>",{chrome64:true});}
    if(H.noindex)res.setHeader("X-Robots-Tag","noindex, nofollow");const html=withMeta(req,{title:H.title,desc:H.desc,path:"/hire"+(hp?"/"+hp:""),noindex:H.noindex,ld:H.ld,img:H.img});return sendHtml(res,req,200,preHire(req,html,hp))}
   // v53: a project whose PM deleted their account (see projGone53)
   // v54 (QA v53 idea 3): an id that was never a project is a real 404 (noindex) with the app's "Page not found" card;
   // deleted-PM projects keep the 410 above and real projects stay 200.
   if(v==="project"){const gm=/^\/project\/([\w.-]{1,60})\/?$/.exec(p);if(gm&&projGone53(gm[1],sessionUid(req),DB()))return projGone53Page(res)
    const pid54=gm?gm[1]:(/^\/project\/([^/?]+)\/?$/.exec(p)||[])[1];
    if(pid54&&!(DB().projects||[]).some(x=>x&&x.id===pid54)){const html=withMeta(req,{title:"Page not found · Sawyer",desc:"That page doesn't exist on Sawyer. Find licensed local pros or browse projects that need crews.",path:p.replace(/\/$/,""),noindex:true});
     return sendHtml(res,req,404,html,{"X-Robots-Tag":"noindex, nofollow","Cache-Control":"no-store"})}}
   if(v&&PRIV_V45.has(v))res.setHeader("X-Robots-Tag","noindex, nofollow");
   if(v){const mm=VIEW_META[v],sub47=(/^\/[a-z0-9]{2,20}\/([^/?]{1,120})/.exec(p)||[])[1]||null;let sub47d=sub47;try{sub47d=sub47&&decodeURIComponent(sub47)}catch(e){}let html=withMeta(req,{title:v==="signup"&&url.searchParams.get("mode")==="signin"?"Sign in · "+BRAND.name:TITLE(v,sub47),desc:DESC(v,sub47d)||(mm?mm[1]:"Hire licensed local pros on Sawyer. Free for customers; pros pay a flat $20/mo with no lead fees."),path:v==="traveling"?"/travel":v==="tcall"&&sub47?"/t/"+sub47:p.replace(/\/$/,""),noindex:pathDemo(p)||PRIV_V45.has(v),ld:SEO45.view(req,v,p)});
    const dash=v==="dash"&&!!sessionUid(req)&&/^\/dash\/?$/.test(p)&&!url.search;
    const sg=!dash&&PRE_SIGNED.has(v)&&!!sessionUid(req)&&(/^\/(office|project)\/([\w-]{1,40})\/?$/.exec(p)||[])[2];let sgq=null;
    if(sg){sgq={};for(const [k,val] of url.searchParams){if(k in sgq||val.length>80||!/^[a-z]{1,12}$/.test(k)){sgq=null;break}sgq[k]=val}}
    if(sg&&sgq)return sendHtml(res,req,200,preSigned(req,html,v,sg,sgq),{"Cache-Control":"no-store"});
    if(v==="estimate"&&sessionUid(req)&&!url.search){const em=/^\/estimate(?:\/([\w-]{1,40}))?\/?$/.exec(p);if(em)return sendHtml(res,req,200,preSigned(req,html,"estimate",em[1]||null,{}),{"Cache-Control":"no-store"})}
    // v42 (SW-101): signed-in /account fetches its sign-in methods from <head> next to /api/state (the client used to block on a synchronous XHR for them).
    if(v==="project"&&sub47&&!sessionUid(req)){const pj=(DB().projects||[]).find(x=>x&&x.id===sub47);const a=pj&&typeof ctx.projArt==="function"&&typeof ctx.IMGSET==="function"?ctx.IMGSET(`<div class="upj-art">${ctx.projArt(pj.type,pj.title)}</div>`):"";const ms=/srcset="([^"]+)"/.exec(a),mz=/sizes="([^"]+)"/.exec(a);if(ms&&mz)html=html.replace("</head>",`<link rel="preload" as="image" fetchpriority="high" imagesrcset="${ms[1]}" imagesizes="${mz[1]}"></head>`)}
    if(v==="account"&&sessionUid(req)&&/^\/account\/?$/.test(p)){const hk='<script>window.__STP=fetch(';const k=html.indexOf(hk);if(k>=0)html=html.slice(0,k)+'<script>window.__ACP=fetch("/api/account",{credentials:"same-origin"}).then(function(r){return r.json()}).catch(function(){return null})</script>'+html.slice(k)}
    return sendHtml(res,req,200,dash?preDash(req,html):v==="prices"?prePrices(req,html):v==="find"&&/^\/find\/?$/.test(p)?preFind(req,html,url.search):PRE_VIEWS.has(v)&&/^\/[a-z]+\/?$/.test(p)&&!url.search?preView(req,html,v):html,dash?{"Cache-Control":"no-store"}:undefined)}
   return htmlPage(res,404,"Page not found","<p>That page doesn't exist. It may have moved, or the link has a typo. Try a search, or pick one of these:</p>",{chrome64:true})}
  return send(res,404,{error:"Not found"})}
 if(req.method==="POST"&&p==="/api/upload")return upload(req,res);
 if(req.method==="POST"){const o=req.headers.origin;if(o&&req.headers.host&&new URL(o).host!==req.headers.host)return send(res,403,{error:"Bad origin"});if(!/application\/json/.test(req.headers["content-type"]||""))return send(res,415,{error:"JSON only"})}
 if(limited("all:"+ip(req),600,60e3))return send(res,429,{error:"Too many requests, slow down."});
 const uid=sessionUid(req);
 if(req.method==="GET"&&p==="/api/state"){const v=+url.searchParams.get("v");if(v&&v===VER)return send(res,200,{same:true});
  // v21: every page now prefetches this, so signed-out visitors share the cached public snapshot (rebuilt at most every 3 s)
  if(!uid){res.writeHead(200,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"});return res.end('{"state":'+pubST()+'}')}
  return send(res,200,{state:snapshot(uid)})}
 if(p==="/api/pview"&&req.method==="POST"){const b=clean(await body(req).catch(()=>({})));const pid=String(b.pid||"").slice(0,40);const u=DB().users.find(x=>x.id===pid&&x.role==="contractor");
  if(!u)return send(res,404,{error:"Not found"});if(uid===pid||/bot|crawl|spider|slurp|lighthouse/i.test(req.headers["user-agent"]||""))return send(res,200,{ok:true,counted:false});
  if(limited("pv:"+ip(req),60,60e3))return send(res,429,{error:"Too many requests, slow down."});
  const day=pvDay(Date.now()),who=uid||"ip:"+crypto.createHash("sha256").update(String(ip(req))).digest("base64url").slice(0,16),k=pid+"|"+who+"|"+day;
  if(PV_SEEN.has(k))return send(res,200,{ok:true,counted:false});if(PV_SEEN.size>100000)PV_SEEN.clear();PV_SEEN.add(k);pvAdd.run(pid,day);return send(res,200,{ok:true,counted:true})}
 if(req.method==="GET"&&p==="/api/auth/methods")return send(res,200,AUTH.methods());
 if(req.method==="GET"&&p==="/api/push/key")return send(res,200,{key:VAPID.publicKey});
 // v18: "Download my data". A JSON copy of everything this account can see that involves it, built from the same
 // privacy-filtered snapshot the app itself uses (other people's private fields never appear). No password hash, salt,
 // session tokens, passkey keys or one-time codes are included.
 if(req.method==="GET"&&p==="/api/account/export"){if(!uid)return send(res,401,{error:"Sign in first"});
  const eu=DB().users.find(x=>x.id===uid);if(eu&&eu.demo)return send(res,403,{error:"Demo accounts can't export."});
  if(limited("export:"+uid,10,3600e3))return send(res,429,{error:"You've downloaded your data a lot in the last hour. Try again later."});
  const out=exportData(uid);const day=new Date().toISOString().slice(0,10);
  return send(res,200,out,{"Content-Disposition":`attachment; filename="sawyer-data-${day}.json"`})}
 if(req.method==="GET"&&p==="/api/account"){if(!uid)return send(res,401,{error:"Sign in first"});const a=db.prepare("SELECT email,phone,hash FROM accounts WHERE uid=?").get(uid)||{};return send(res,200,{email:/@phone\.invalid$/.test(a.email||"")?null:a.email,phone:a.phone||null,password:!!a.hash,passkeys:AUTH.pkList(uid),linked:AUTH.linked(uid),methods:AUTH.methods()})}
 if(req.method!=="POST")return send(res,405,{error:"Method not allowed"});
 const b=clean(await body(req));
 if(p==="/api/login"){
  const email=String(b.email||"").trim().toLowerCase().slice(0,254),pw=String(b.password||"");
  const kA="loginfail:"+ip(req)+"|"+email,kI="loginfail:"+ip(req),W=15*60e3;
  if(overLimit(kA,+process.env.LOGIN_RATE_MAX||10,W)||overLimit(kI,+process.env.LOGIN_IP_MAX||50,W))return send(res,429,{error:"Too many wrong passwords. Try again in 15 minutes."},{"Retry-After":"900"});
  const a=db.prepare("SELECT * FROM accounts WHERE email=?").get(email);
  // The published demo password only opens demo accounts, and never the staff account on a public host.
  if(!a||!a.hash||!checkPw(pw,a.salt,a.hash)||(pw===DEMO_PW&&!demoSharedOk(a.uid))){addHit(kA);addHit(kI);return send(res,401,{error:"Wrong email or password."})}
  hits.delete(kA);
  const t=newSession(a.uid);setCookie(res,req,t,SESS_DAYS*86400);return send(res,200,{ok:true,state:snapshot(a.uid)})}
 // staff-only trust action: mark a pro's license + insurance as checked. Off unless ADMIN_TOKEN is set on the server.
 if(p==="/api/staff/verify"){const tok=process.env.ADMIN_TOKEN||"",got=String(req.headers["x-admin-token"]||"");if(!tok||got.length!==tok.length||!crypto.timingSafeEqual(Buffer.from(got),Buffer.from(tok)))return send(res,404,{error:"Not found"});
  const u=DB().users.find(x=>x.id===String(b.uid||"")&&x.role==="contractor");if(!u)return send(res,400,{error:"Unknown pro"});u.verified=b.verified!==false;u.verifyPending=false;u.verifiedAt=u.verified?Date.now():null;if(u.verified){u.verifyChecked={license:!!u.license,coi:!!(u.insurance||u.coiFile),at:u.verifiedAt};u.verifyReject="";u.verifyExpired=false}else{u.verifyChecked=null}persist();return send(res,200,{ok:true,uid:u.id,verified:u.verified})}
 if(p==="/api/auth/start")return AUTH.start(req,res,b);
 if(p==="/api/auth/verify")return AUTH.verify(req,res,b);
 if(p==="/api/passkey/login/options")return AUTH.pkLoginOptions(req,res);
 if(p==="/api/passkey/login/verify")return AUTH.pkLoginVerify(req,res,b);
 if(p.startsWith("/api/passkey/")||p==="/api/account/password"){if(!uid)return send(res,401,{error:"Sign in first"});const u=DB().users.find(x=>x.id===uid)||{};
  if(p==="/api/passkey/register/options")return AUTH.pkRegOptions(req,res,uid,{email:(db.prepare("SELECT email FROM accounts WHERE uid=?").get(uid)||{}).email,name:u.name});
  if(p==="/api/passkey/register/verify")return AUTH.pkRegVerify(req,res,uid,b);
  if(p==="/api/passkey/delete")return send(res,200,{ok:AUTH.pkDelete(uid,b.id)});
  // SW-032: changing an existing password needs the current one (a session cookie alone isn't enough), and signs out other sessions.
  if(p==="/api/account/password"){const pw=String(b.password||"");if(pw.length<8||pw.length>200)return send(res,400,{error:"Password must be at least 8 characters."});
   // v18: shared demo accounts keep the published password; changing it would lock every tester out and sign them out.
   if(u.demo)return send(res,400,{error:"Demo accounts are shared, so their password can't be changed. Create your own account to try this."});
   if(pw===DEMO_PW&&!demoSharedOk(uid))return send(res,400,{error:"Choose a different password."});
   const acc=db.prepare("SELECT salt,hash FROM accounts WHERE uid=?").get(uid)||{};const kP="pwfail:"+uid;
   const reset=codeFresh(req)&&!b.current;if(acc.hash&&!reset){if(overLimit(kP,5,15*60e3))return send(res,429,{error:"Too many wrong passwords. Try again in 15 minutes."},{"Retry-After":"900"});
    if(!checkPw(String(b.current||""),acc.salt,acc.hash)){addHit(kP);return send(res,403,{error:"Your current password isn't right."})}hits.delete(kP)}
   const h=hashPw(pw);db.prepare("UPDATE accounts SET salt=?,hash=? WHERE uid=?").run(h.salt,h.hash,uid);
   if(reset)CODE_SESS.delete(cookies(req).swsid);if(acc.hash)db.prepare("DELETE FROM sessions WHERE uid=? AND token<>?").run(uid,cookies(req).swsid||"");return send(res,200,{ok:true})}
  return send(res,404,{error:"Not found"})}
 if(p.startsWith("/api/push/")){if(!uid)return send(res,401,{error:"Sign in first"});return pushApi(req,res,p,uid,b)}
 if(p==="/api/logout"){const t=cookies(req).swsid;if(t){db.prepare("DELETE FROM sessions WHERE token=?").run(t);db.prepare("DELETE FROM pushsubs WHERE sess=?").run(sessHash(t))}setCookie(res,req,"",0);return send(res,200,{ok:true,state:snapshot(null)})}
 // v13 (QA SW-034): delete my account. Ends every session, removes sign-in methods and uploads, anonymizes the profile
 // (reviews stay, credited to "Former Sawyer member"). Shared demo accounts can't be deleted.
 if(p==="/api/account/delete"){if(!uid)return send(res,401,{error:"Sign in first"});if(String(b.confirm||"")!=="DELETE")return send(res,400,{error:'Type DELETE to confirm.'});
  const u=DB().users.find(x=>x.id===uid);if(!u)return send(res,404,{error:"Account not found"});if(u.demo)return send(res,400,{error:"Demo accounts are shared, so they can't be deleted. Create your own account to try this."});
  const mine53=(DB().projects||[]).filter(x=>x&&x.pm===uid&&!x.demo).map(x=>x.id);
  const r=run(uid,"__delete13",[]);if(!r||!r.ok)return send(res,400,{error:(r&&r.msg)||"Couldn't delete the account."});
  pgone53Add(mine53.filter(id=>!(DB().projects||[]).some(x=>x&&x.id===id)));// v53: remember the deleted projects' ids for the closed page
  const a=db.prepare("SELECT email,phone FROM accounts WHERE uid=?").get(uid)||{};
  for(const up of db.prepare("SELECT name FROM uploads WHERE uid=?").all(uid)){try{fs.unlinkSync(path.join(UPLOADS,up.name))}catch(e){}}
  db.prepare("DELETE FROM uploads WHERE uid=?").run(uid);db.prepare("DELETE FROM pviews WHERE pid=?").run(uid);db.prepare("DELETE FROM pushsubs WHERE uid=?").run(uid);db.prepare("DELETE FROM pushprefs WHERE uid=?").run(uid);db.prepare("DELETE FROM sessions WHERE uid=?").run(uid);db.prepare("DELETE FROM accounts WHERE uid=?").run(uid);
  for(const t of ["passkeys","identities"])try{db.prepare("DELETE FROM "+t+" WHERE uid=?").run(uid)}catch(e){}
  for(const t of [a.email,a.phone].filter(Boolean))try{db.prepare("DELETE FROM codes WHERE target=?").run(String(t).toLowerCase())}catch(e){}
  setCookie(res,req,"",0);return send(res,200,{ok:true,state:snapshot(null)})}
 if(p==="/api/signup"){
  if(limited("signup:"+ip(req),20,60*60e3))return send(res,429,{error:"Too many sign-ups from this network. Try later."});
  const kind=b.kind,d=b.data&&typeof b.data==="object"?b.data:{},pw=String(b.password||"");
  if(!["customer","pro","pm"].includes(kind))return send(res,400,{error:"Bad account type"});
  const email=String(d.email||"").trim().toLowerCase();
  if(!EMAIL.test(email))return send(res,400,{error:"Enter a valid email."});
  if(pw.length<8||pw.length>200)return send(res,400,{error:"Password must be at least 8 characters."});
  if(pw===DEMO_PW)return send(res,400,{error:"Choose a different password."});
  if(!String(d.name||"").trim()||String(d.name).length>80)return send(res,400,{error:"Enter your name (80 characters max)."});
  if(db.prepare("SELECT 1 FROM accounts WHERE email=?").get(email)||(DB().users||[]).some(u=>u&&u.role!=="deleted"&&(u.email||"").toLowerCase()===email))return send(res,409,{error:"That email already has an account. Log in instead."});
  {const lim=LIMITS.check("signup",[d]);if(lim)return send(res,400,{error:lim.msg,field:lim.field,max:lim.max})}
  d.email=email;let r;DB().me=null;
  try{r=kind==="customer"?api.A.signupCustomer(String(d.name),email,String(d.zip||"")):kind==="pm"?api.A.signupPM(d):api.A.signupPro(d)}catch(e){console.error("signup exception",e&&e.stack||e);DB().me=null;if(dirty)persist();return send(res,500,{error:"Something went wrong on our side. Try again, or contact us if it keeps happening."})}
  const newId=DB().me;DB().me=null;
  if(!r||!r.ok||!newId){if(dirty)persist();return send(res,400,{error:(r&&r.msg)||"Sign-up failed, check the form."})}
  const role=DB().users.find(u=>u.id===newId).role;const h=hashPw(pw);
  db.prepare("INSERT INTO accounts(uid,email,salt,hash,role,created) VALUES(?,?,?,?,?,?)").run(newId,email,h.salt,h.hash,role,Date.now());persist();
  const t=newSession(newId);setCookie(res,req,t,SESS_DAYS*86400);return send(res,200,{res:r,state:snapshot(newId)})}
 if(p==="/api/act"){
  const name=String(b.name||""),args=Array.isArray(b.args)?b.args.slice(0,6):[];
  if(!ACTIONS.has(name))return send(res,400,{error:"Unknown action"});
  if(!uid)return send(res,401,{error:"Sign in first",need:"login",state:snapshot(null)});
  if(limited("act:"+uid,120,60e3))return send(res,429,{error:"Too many actions, slow down."});
  if(name==="addLedger"&&args[0]&&args[0].photo&&!ownsUpload(uid,args[0].photo))return send(res,200,{res:{ok:false,msg:"Upload the receipt photo again"},state:snapshot(uid)});
 if(name==="addPhoto"&&(!ownsUpload(uid,args[2])||isCoiName(uploadName(args[2]))))return send(res,200,{res:{ok:false,msg:"Upload the photo again"},state:snapshot(uid)});
  if(name==="odd70Post"&&args[0]&&typeof args[0]==="object"&&args[0].photo&&!ownsUpload(uid,args[0].photo))args[0].photo="";
  if(name==="postJob"&&args[0]&&Array.isArray(args[0].photos))args[0].photos=args[0].photos.filter(u=>ownsUpload(uid,u));
  if(name==="saveDoc"&&args[0]&&args[0].file&&!ownsUpload(uid,args[0].file)){const prev=(DB().bdocs||[]).find(d=>d.id===args[0].id&&d.by===uid);if(!prev||prev.file!==args[0].file)args[0].file=""}
  if(name==="saveEstimate"&&args[0]&&args[0].photo&&!ownsUpload(uid,args[0].photo))return send(res,200,{res:{ok:false,msg:"Upload the photo again"},state:snapshot(uid)});
  if(name==="updatePro"){const me_=DB().users.find(u=>u.id===uid);if(!me_||me_.role!=="contractor")return send(res,403,{error:"Only pro accounts have a pro profile",res:{ok:false,msg:"Only pro accounts have a pro profile"},state:snapshot(uid)});args[0]=pickPro(args[0]);args.length=1}
  if(name==="submitVerify19"){const me_=DB().users.find(u=>u.id===uid);if(!me_||me_.role!=="contractor")return send(res,403,{error:"Only pro accounts can submit license and insurance",res:{ok:false,msg:"Only pro accounts can submit license and insurance"},state:snapshot(uid)});const d=args[0]&&typeof args[0]==="object"?args[0]:{};if(d.coiFile&&!ownsUpload(uid,d.coiFile))return send(res,200,{res:{ok:false,msg:"Upload the insurance certificate again"},state:snapshot(uid)});delete d.verified;delete d.staff;delete d.admin;args[0]=d;args.length=1}
  // v63 SW-141: every staff-only action is refused the same way (HTTP 403 "Trust team only"), modDecide12 included
  if(name==="modDecide12"){const me_=DB().users.find(u=>u.id===uid);if(!me_||!me_.staff)return send(res,403,{error:"Trust team only",res:{ok:false,msg:"Trust team only"},state:snapshot(uid)})}
  if(name==="modVerify19"){const me_=DB().users.find(u=>u.id===uid);if(!me_||!me_.staff)return send(res,403,{error:"Trust team only",res:{ok:false,msg:"Trust team only"},state:snapshot(uid)})}
  // v48: customer-link tokens come from the server's CSPRNG only; whatever the browser sent in that slot is replaced.
  if(name==="link48"){args.length=2;args[1]=args[1]===true;args[2]=crypto.randomBytes(18).toString("base64url")}
  // v50: punch-list actions take short string arguments only (project id, item id, text or note, role id)
  if(/^pl50(Add|Fix|Ok|Open|Del)$/.test(name)){args.length=/^pl50(Ok|Del)$/.test(name)?2:3;for(let i=0;i<args.length;i++)args[i]=args[i]==null?"":String(args[i]).slice(0,2000)}
  if(name==="off49")args.length=1;if(name==="remindBill"){args.length=2;if(args[1]!=="sms"&&args[1]!=="email")args[1]=null}
  if(name==="sendBill"){args.length=1;args[1]=crypto.randomBytes(18).toString("base64url")}
  if(name==="claim48"){args.length=1;args[0]=String(args[0]||"").slice(0,40);if(limited("claim48:"+uid,20,3600e3))return send(res,429,{error:"Too many tries. Try again later.",res:{ok:false,msg:"Too many tries. Try again later."},state:snapshot(uid)})}
  stripPriv(args);
  {const lim=LIMITS.check(name,args);if(lim)return send(res,400,{error:lim.msg,field:lim.field,max:lim.max,res:{ok:false,msg:lim.msg},state:snapshot(uid)})}
  if(name==="hire"){const cand=DB().users.find(u=>u.id===args[1]);if(!cand||cand.role!=="contractor")return send(res,400,{error:"Pick a pro who quoted",res:{ok:false,msg:"Pick a pro who quoted"},state:snapshot(uid)})}
  // v13 (QA SW-037): a portfolio is only cleared by an explicit empty list; if every submitted photo is rejected, nothing is written.
  if(name==="setGal12"){if(!Array.isArray(args[0]))return send(res,200,{res:{ok:false,msg:"Send a list of photos"},state:snapshot(uid)});
   args[0]=(args[0]||[]).filter(x=>x&&!isCoiName(uploadName(x.src||x)));
   const gu=DB().users.find(u=>u.id===uid)||{};const prev=new Set((gu.gal12||[]).map(x=>x.src));const n=args[0].length;
   args[0]=args[0].filter(x=>x&&typeof x.src==="string"&&(prev.has(x.src)||ownsUpload(uid,x.src)));
   if(n&&!args[0].length)return send(res,200,{res:{ok:false,msg:"Those photos couldn't be added. Upload them again from your device."},state:snapshot(uid)})}
  // v36: invoice photos must be the pro's own uploads (or already on that bill); COI files never
  if(name==="billPhotos36"){if(!Array.isArray(args[1]))return send(res,200,{res:{ok:false,msg:"Send a list of photos."},state:snapshot(uid)});const bl=(DB().bills||[]).find(x=>x.id===args[0]&&x.by===uid);const prev=new Set(((bl&&bl.ph36)||[]).map(x=>x.src));const n=args[1].length;
   args[1]=args[1].slice(0,20).filter(x=>x&&typeof x.src==="string"&&!isCoiName(uploadName(x.src))&&(prev.has(x.src)||ownsUpload(uid,x.src)));
   if(n&&!args[1].length)return send(res,200,{res:{ok:false,msg:"Those photos couldn't be added. Upload them again from your device."},state:snapshot(uid)})}
  if(name==="homeItem12"&&args[0]&&args[0].photo&&!ownsUpload(uid,args[0].photo))args[0].photo="";
  // v37: a My home note photo must be the owner's own upload, never a COI file
  if(name==="home37Note"&&args[0]&&typeof args[0]==="object"&&args[0].photo&&(!ownsUpload(uid,args[0].photo)||isCoiName(uploadName(args[0].photo))))return send(res,200,{res:{ok:false,msg:"That photo couldn't be added. Upload it again from your device."},state:snapshot(uid)});
  // demo accounts auto-reply (they're not real people); real users never get fake replies
  const isDemo=id=>!!(DB().users.find(u=>u.id===id)||{}).demo;
  allowAuto=(name==="send"&&isDemo(args[0]))||name==="inviteCrew"||(name==="crewSend"&&(()=>{const pr=(DB().projects||[]).find(x=>x.id===args[0]);return pr&&pr.demo})());
  // v14: first contact is capped (anyone may message a pro's public profile, so cold outreach is the spam path).
  // Up to NEW_THREAD_MAX new conversations per sender per 24 h; replies in existing threads are never limited.
  // SW-041: a missing recipient is a normal "doesn't exist" error, not the cap. Check the account exists before counting or refusing a new thread.
  let newThread=false;if(name==="send"){const to=String(args[0]||"");const exists=!!(to&&DB().users.find(u=>u.id===to));newThread=exists&&to!==uid&&!DB().msgs.some(x=>(x.a===uid&&x.b===to)||(x.a===to&&x.b===uid));
   if(newThread){const now=Date.now(),k="newthread:"+uid,a=(hits.get(k)||[]).filter(t=>now-t<864e5);hits.set(k,a);if(a.length>=NEW_THREAD_MAX*RATE_X)return send(res,429,{error:"You've started a lot of new conversations today. Reply in your existing threads, or try again tomorrow.",res:{ok:false,msg:"You've started a lot of new conversations today. Reply in your existing threads, or try again tomorrow."},state:snapshot(uid)})}}
  const mailBefore=(name==="sweepVerify19"||name==="sweep9"||name==="modVerify19")?notifIds():null;
  const r=run(uid,name,args);allowAuto=false;
  if(newThread&&r&&r.ok!==false&&DB().msgs.some(x=>x.from===uid&&(x.a===String(args[0])||x.b===String(args[0]))))hits.get("newthread:"+uid).push(Date.now());
  if(name==="submitVerify19"&&r&&r.ok!==false){const me_=DB().users.find(u=>u.id===uid);const nm=uploadName(me_&&me_.coiFile);if(nm){markCoi(nm);me_.coiFile="/api/coi/"+nm;persist()}}
  if(mailBefore)await deliverVerifyEmails(mailBefore);
  const code=(r&&r.ok===false&&r.status>=400)?r.status:200,out=r===undefined?{ok:true}:r&&r.status?Object.assign({},r,{status:undefined}):r;
  if(out&&"status" in out&&out.status===undefined)delete out.status;
  return send(res,code,{res:out,state:snapshot(uid)})}
 return send(res,404,{error:"Not found"});
 }catch(e){console.error(e);return send(res,400,{error:"Bad request"})}
});
// v10: recurring invoices and overdue reminders run on the server too, so they go out even when the pro doesn't open the app.
// v16: expiry notices for licenses, policies, permits and vendor COIs go out for every account that has a dated record,
// not only for pros with payment reminders on, so nobody has to open the app to hear their insurance is about to lapse.
function sweepAll(){try{const d=DB();const dated=new Set((d.bdocs||[]).filter(x=>x&&x.exp).map(x=>x.by));
 const mailBefore=notifIds();
 for(const u of (d.users||[]).slice()){const pro=u.role==="contractor"&&(u.autoRem9||(u.lf45&&u.lf45.on&&u.lf45.auto)||(Array.isArray(u.ap46)&&u.ap46.some(x=>x&&!x.paid&&!x.demo))||(d.bills||[]).some(b=>b.by===u.id&&b.rec9&&b.rec9.on));
  const has=pro||dated.has(u.id)||(u.cois||[]).some(c=>c&&c.exp);if(has)run(u.id,"sweep9",[]);
  if(u.role==="contractor"&&(u.verified||u.verifyPending||u.licExp||u.insExp))run(u.id,"sweepVerify19",[])}
 deliverVerifyEmails(mailBefore).catch(()=>console.error("mailer: reminder batch failed"))}catch(e){console.error("sweep",e.message)}}
setTimeout(sweepAll,5000).unref();setInterval(sweepAll,+process.env.SWEEP_MS||3600e3).unref();
setInterval(()=>{db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now());const now=Date.now();for(const[k,a]of hits)if(!a.some(t=>now-t<(k.startsWith("newthread:")?864e5:3600e3)))hits.delete(k)},3600e3).unref();
server.listen(PORT,HOST,()=>{console.log(`${BRAND.name} live on http://${HOST}:${PORT} (data: ${DATA})`);
 if(!STORE.persistent)console.warn(`WARNING: data is NOT persistent (${STORE.reason}). Everything in ${DATA} is lost on the next deploy, restart or idle spin-down. Attach a disk at /data and set DATA_DIR=/data (README: "Keep data between deploys"). /healthz reports "persistent": false.`);
 if(FRESH_DB)console.warn(`NOTICE: started from an empty database and seeded the demo data${BOOT34.boots>1?"":" (first boot on this data dir)"}. If real accounts existed before, they were wiped.`);
 // v10 perf: warm the max-compression cache for the signed-out home page so the first visitor after a deploy gets the small copy
 const warm=()=>{try{require("http").get({host:HOST==="0.0.0.0"?"127.0.0.1":HOST,port:PORT,path:"/",headers:{"Accept-Encoding":"br"}},r=>r.resume()).on("error",()=>{})}catch(e){}};setTimeout(warm,300).unref();setTimeout(warm,4000).unref()});
for(const sig of ["SIGTERM","SIGINT"])process.on(sig,()=>{server.close();try{db.close()}catch(e){}process.exit(0)});
