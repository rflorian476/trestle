/* ---- LIVE: server-backed storage ---- */
const PREFKEY="sawyer_prefs";let LIVEV=0;
function __prefs(){try{return JSON.parse(localStorage.getItem(PREFKEY))||{}}catch(e){return{}}}
function save(){try{if(DB)localStorage.setItem(PREFKEY,JSON.stringify({recent:DB.recent||[]}))}catch(e){}}
// v53 (QA v52 idea 2): once sign-out starts (window.__out53, set by A.logout) no other API call goes out, so nothing
// reaches the server after the session is gone (that showed as a 401 in the console). Calls already on the way are
// tracked in __FL53 and A.logout waits for them (1.5 s at most) before ending the session.
const __FL53=new Set();
function __xhr(method,url,body){if(window.__out53&&url!=="/api/logout")return new Promise(function(){});const o={method:method,credentials:"same-origin"};if(body){o.headers={"Content-Type":"application/json"};o.body=JSON.stringify(body)}const p=fetch(url,o).then(function(x){return x.json().then(function(r){return r},function(){return{error:"Server error ("+x.status+")"}})}).catch(function(){return{error:"Network error, please try again"}});__FL53.add(p);p.then(function(){__FL53.delete(p)});return p}
function __when(r,fn){return r&&typeof r.then==="function"?r.then(fn):fn(r)}
function __applyState(st){if(!st)return;if(st.me)__pub69Drop();__pub69Save(st);if(!st.partial)__PART=null;const p=__prefs();st.theme="light";st.recent=Array.isArray(p.recent)?p.recent:[];DB=st;LIVEV=st._v||0}
// v16 (SW-018): a signed-out /p/<id> page arrives with only that profile's data (state.partial = the pro id). The full
// public state loads in the background right after the page has loaded, and synchronously before any other page renders.
let __PART=null;
function __fullSync(){if(!__PART)return Promise.resolve();return __xhr("GET","/api/state").then(function(r){if(r&&r.state&&!r.state.partial)__applyState(r.state)})}
function __partOk(){if(!__PART)return true;const h=String(typeof routeStr==="function"?routeStr():location.hash||"").replace(/\?.*$/,"");return h==="#/pro/"+encodeURIComponent(__PART)||h==="#/pro/"+__PART}
function __fullLater(){const f=()=>setTimeout(()=>{if(!__PART)return;const x=new XMLHttpRequest();x.open("GET","/api/state");x.onload=()=>{try{const r=JSON.parse(x.responseText);if(__PART&&r.state&&!r.state.partial){__applyState(r.state);if(typeof SHELL==="function")SHELL()}}catch(e){}};x.send()},60);if(document.readyState==="complete")f();else addEventListener("load",f,{once:true})}
// v70: the saved copy expires after 7 days, is dropped on sign-in and sign-out (not re-saved until the next page load), and a copy
// with the wrong shape (QA v69 SW-152) is discarded, so /find says "This list needs a connection" instead of breaking.
function __pub69Drop(){window.__nos70=1;try{localStorage.removeItem("sawyer_pub69")}catch(e){}}
function __pub69Save(st){try{if(window.__nos70||!st||st.me||st.partial||!st.users||!st.users.length||document.documentElement.hasAttribute("data-off56"))return;localStorage.setItem("sawyer_pub69",JSON.stringify(Object.assign({},st,{_t70:Date.now()})))}catch(e){}}
function __pub69Get(){try{const st=JSON.parse(localStorage.getItem("sawyer_pub69")),A_=Array.isArray;if(st&&!st.me&&!st.partial&&A_(st.users)&&st.users.length&&st.users.every(u=>u&&typeof u.id=="string"&&typeof u.role=="string")&&["jobs","reviews","projects"].every(k=>st[k]==null||A_(st[k]))&&Date.now()-(st._t70||0)<6048e5){const bad=u=>!u.demo&&u.role!=="contractor"&&!u.anon71;if(st.users.some(bad)){st.users=st.users.map(u=>{if(!bad(u))return u;if(u.trav){const c=Object.assign({},u);delete c.zip;return c}return{id:u.id,role:u.role,name:u.role==="pm"?"Project manager":"A neighbor",zip:"",anon71:true}});st.odd70=(st.odd70||[]).filter(x=>x&&x.status!=="done"&&x.status!=="canceled");localStorage.setItem("sawyer_pub69",JSON.stringify(st))}return st}localStorage.removeItem("sawyer_pub69")}catch(e){}return null}
function __liveLoad(){const empty={v:1,users:[],jobs:[],reviews:[],msgs:[],quotes:[],notifs:[],projects:[],pmsgs:[],me:null,theme:"light",recent:[]};
 function take(st){if(!st){const c=/^\/find\/?$/.test(location.pathname)?__pub69Get():null;if(c){window.__off69="cached";st=c}else{window.__off69="none";return empty}}else if(st.users)__pub69Save(st);if(st.partial){__PART=st.partial;__fullLater()}const p=__prefs();st.theme="light";st.recent=Array.isArray(p.recent)?p.recent:(p.recent||[]);LIVEV=st._v||0;return st}
 function fromRes(r){return take(r&&r.state?r.state:(r&&r.users?r:null))}
 if(window.__ST){const st=window.__ST;window.__ST=null;return take(st)}
 let req=window.__STP||(typeof __xhr==="function"?__xhr("GET","/api/state"):null);
 window.__STP=null;
 // v42 (SW-101): a signed-in /account page also starts GET /api/account from <head>; wait for both so the first paint has the sign-in methods.
 if(req&&window.__ACP&&typeof window.__ACP.then==="function"){const ap=window.__ACP;window.__ACP=null;req=Promise.all([req,ap.then(function(a){window.__ACI=a;return a},function(){return null})]).then(function(x){return x[0]})}
 return __when(req||{},fromRes)}
