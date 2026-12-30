// Builds live/public/index.html (client, API-backed) and live/app-logic.js (shared business rules for the server)
const fs=require("fs"),path=require("path");
const SRC=process.env.ULTIMATE_HTML||path.join(__dirname,"src/app.html");
if(!fs.existsSync(SRC)){console.log("build-live: "+SRC+" not found; using committed public/index.html + app-logic.js");process.exit(0)}
const BRAND=require("./brand.json");
// v44: selectors / class names the signed-in /dash stylesheet subset keeps (made by tools/dash-css.js)
const DASH44=JSON.parse(fs.readFileSync(path.join(__dirname,"src/dash-css.json"),"utf8"));
// Brand tokens: change brand.json to rename the product (one line).
const T=s=>s.split("__BRAND_LC__").join(BRAND.name.toLowerCase()).split("__BRAND__").join(BRAND.name).split("__TAGLINE__").join(BRAND.tagline);
const src=T(fs.readFileSync(SRC,"utf8"));
// v21: widths of the built-in photos and their smaller copies (NAME-sm / NAME-md), read from the WebP headers.
function webpWidth(b){const t=b.toString("latin1",12,16);if(t==="VP8 ")return b.readUInt16LE(26)&0x3fff;if(t==="VP8L")return 1+(((b[22]&0x3f)<<8)|b[21]);if(t==="VP8X")return 1+b.readUIntLE(24,3);return 0}
function IMGW(){const dir=path.join(__dirname,"public/img"),o={};for(const f of fs.readdirSync(dir).filter(f=>/^[a-z0-9-]+\.webp$/.test(f)).sort()){const n=f.slice(0,-5),base=n.replace(/-(sm|md|lg)$/,"");const w=webpWidth(fs.readFileSync(path.join(dir,f)));if(w)(o[base]=o[base]||[]).push([n,w])}
 for(const k of Object.keys(o)){o[k].sort((a,b)=>a[1]-b[1]);if(o[k].length<2||k==="hero")delete o[k]}return o}
const a=src.indexOf("<script>"),b=src.lastIndexOf("</script>");
let js=src.slice(a+8,b);
const V2JS=T(fs.readFileSync(path.join(__dirname,"src/v2.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v3.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v4.js"),"utf8")+"\n//@@SPLIT@@\n"+fs.readFileSync(path.join(__dirname,"src/v5.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v6.js"),"utf8")+"\n//@@SPLIT@@\n"+fs.readFileSync(path.join(__dirname,"src/v7.js"),"utf8")+"\n//@@SPLIT@@\n"+fs.readFileSync(path.join(__dirname,"src/v8.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v9.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v10.js"),"utf8")+"\n//@@SPLIT@@\n"+fs.readFileSync(path.join(__dirname,"src/v11.js"),"utf8")+"\n//@@SPLIT@@\n"+fs.readFileSync(path.join(__dirname,"src/v12.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v13.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v14.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v16.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v18.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/sec.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v19.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v21.js"),"utf8").replace("__IMGW__",()=>JSON.stringify(IMGW()))+"\n"+fs.readFileSync(path.join(__dirname,"src/v22.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v23.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v24.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v25.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v26.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v27.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v28.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v29.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v30.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v31.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v32.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v33.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v34.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v35.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v36.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v37.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v38.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v39.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v40.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v41.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v42.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v44.js"),"utf8").replace("__DASH44_CLASSES__",()=>JSON.stringify(DASH44.classes))+"\n"+fs.readFileSync(path.join(__dirname,"src/v45.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v46.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v47.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v48.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v49.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v50.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v52.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v53.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v55.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v56.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v57.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v58.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v59.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v61.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v62.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v63.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v64.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v70.js"),"utf8"));
if(!js.includes("\nboot();"))throw new Error("boot anchor missing");
// v31 (SW-064): function replacements, so "$$" / "$&" in the layer sources are kept literally (a string replacement turned "$${x}" into "${x}").
js=js.replace("\nboot();",()=>"\n//@@SPLIT@@\n"+V2JS+"\nboot();");
// v70: server-only layer (Odd Jobs actions + seed, priced-service booking). Appended to app-logic.js only, never shipped to the browser.
fs.writeFileSync(path.join(__dirname,"app-logic.js"),js+"\n;globalThis.__api={get DB(){return DB},set DB(v){DB=v},A,seed,KEY,VIEWS};\n"+T(fs.readFileSync(path.join(__dirname,"src/v70-server.js"),"utf8"))+"\n");
function rep(s,from,to){if(!s.includes(from))throw new Error("patch anchor missing: "+from.slice(0,60));return s.split(from).join(to)}
let c=js;
// v13 perf: on-demand layer (home log, board, moderation, marketing, import). Not in app-logic.js (UI only) and not preloaded.
let LZ12=T(fs.readFileSync(path.join(__dirname,"src/v12-lazy.js"),"utf8"));
{let esb=null;try{esb=require("esbuild")}catch(e){}if(esb&&!process.env.NO_MINIFY)LZ12=esb.transformSync('"use strict";\n'+LZ12,{minifyWhitespace:true,minifySyntax:true,target:"es2022",legalComments:"none",loader:"js"}).code.trim();else LZ12='"use strict";\n'+LZ12}
const LZ12_FILE="lz12."+require("crypto").createHash("sha256").update(LZ12).digest("hex").slice(0,10)+".js";
c=rep(c,"__LZ12_SRC__","/js/"+LZ12_FILE);
// v70: second on-demand chunk (Odd Jobs, service booking, review filters, smoothness layer). Loaded after first paint, or right away when a v70 page opens.
let LZ70=T(fs.readFileSync(path.join(__dirname,"src/v70-lazy.js"),"utf8")).replace("__LZ70_CSS__",()=>JSON.stringify(fs.readFileSync(path.join(__dirname,"src/v70-lazy.css"),"utf8").replace(/\s*\n\s*/g,"")));
{let esb=null;try{esb=require("esbuild")}catch(e){}if(esb&&!process.env.NO_MINIFY)LZ70=esb.transformSync('"use strict";\n'+LZ70,{minifyWhitespace:true,minifySyntax:true,minifyIdentifiers:true,target:"es2022",legalComments:"none",loader:"js"}).code.trim();else LZ70='"use strict";\n'+LZ70}
const LZ70_FILE="lz70."+require("crypto").createHash("sha256").update(LZ70).digest("hex").slice(0,10)+".js";
c=rep(c,"__LZ70_SRC__","/js/"+LZ70_FILE);
c=rep(c,"try{DB=JSON.parse(localStorage.getItem(KEY))}catch(e){DB=null}\nif(!DB||!DB.users||DB.v!==1)seed();\nsanitizeUsers();","DB=__liveLoad();if(DB&&typeof DB.then===\"function\"){window.__LIVEP=DB;DB={v:1,users:[],jobs:[],reviews:[],msgs:[],quotes:[],notifs:[],projects:[],pmsgs:[],me:null,theme:\"light\",recent:[]}}\nsanitizeUsers();");
c=rep(c,"function save(){try{localStorage.setItem(KEY,JSON.stringify(DB))}catch(e){}}",fs.readFileSync(path.join(__dirname,"client-pre.js"),"utf8"));
c=rep(c,'<p class="muted small">Demo only: no card is charged. In production this step opens a secure Stripe checkout.</p>','<div class="testmode" role="note"><b>Test mode, no real charge.</b> This beta never asks for or stores a card number. Picking a plan here is simulated.</div>');
c=rep(c,'${F("phone","Phone",OB.phone,"tel","(231) 555-0100","tel")}</div>','${F("phone","Phone",OB.phone,"tel","(231) 555-0100","tel")}</div>${F("password","Password (8+ characters)",OB.password||"","password","","new-password")}');
c=rep(c,'<div class="fld"><label for="cu-z">','<div class="fld"><label for="cu-p">Password (8+ characters)</label><input id="cu-p" name="password" type="password" autocomplete="new-password" minlength="8" required></div><div class="fld"><label for="cu-z">');
c=rep(c,'<div class="fld"><label for="pms-z"','<div class="fld"><label for="pms-p">Password (8+ characters)</label><input id="pms-p" name="password" type="password" autocomplete="new-password" minlength="8"></div><div class="fld"><label for="pms-z"');
c=rep(c,'<button class="linkbtn" id="resetBtn">Reset demo data</button>','');
c=rep(c,'Demo prototype. Every business, person, license and review here is fictional.','Beta test. Every pro, customer, job and review in this beta is fictional sample data. Payments are in test mode.');
// v41: a real space between the initials and the first name, so the visible text reads "PR Pat", not "PRPat" (axe label-content-name-mismatch at desktop width)
c=rep(c,'${avatar(m,"sm")}<span class="hide-s">${esc(nameOf(m).split(" ")[0])}</span>','${avatar(m,"sm")}<span class="hide-s"> ${esc(nameOf(m).split(" ")[0])}</span>');
c=rep(c,'id="acctBtn" aria-haspopup="true"','id="acctBtn" aria-label="${esc((ini(nameOf(m))+" "+nameOf(m).split(" ")[0]).trim())}, account menu" aria-haspopup="true"');
c=c.split('class="mapsvg" role="img"').join('class="mapsvg" role="group"').split('class="mapsvg usmap" role="img"').join('class="mapsvg usmap" role="group"');
c=rep(c,'class="stars" aria-label=','class="stars" role="img" aria-label=');
c=rep(c,'Demo prototype. Every business, person, city listing, license and review here is fictional sample data.','Beta test. Every pro, customer, job and review in this beta is fictional sample data. Payments are in test mode.');
// v44 perf: the browser copy drops server-only code (A.<action> bodies the client proxies to /api/act, demo seed builders).
// app-logic.js (written above from js) keeps all of it. See lib/strip-server.js.
{const live=(fs.readFileSync(path.join(__dirname,"client-post.js"),"utf8").match(/const LIVE=(\[[^\]]*\])/)||[])[1];if(!live)throw new Error("client-post LIVE list missing");
 const r=require("./lib/strip-server.js")(c,JSON.parse(live));c=r.code;console.log("strip-server",JSON.stringify(r.stats))}
// v61 perf: view bodies a later layer replaces outright (nothing can run them) and the helpers only they used are dropped
// from the browser copy (lib/strip-dead61.js); app-logic.js keeps everything.
{const r=require("./lib/strip-dead61.js")(c,LZ12+"\n"+LZ70+"\n"+fs.readFileSync(path.join(__dirname,"client-post.js"),"utf8")+"\n"+src.slice(0,a)+src.slice(b));c=r.code;console.log("strip-dead61",JSON.stringify(r.stats))}
// v9 perf: run the live-mode patches before boot so the page renders once instead of twice
{const post=fs.readFileSync(path.join(__dirname,"client-post.js"),"utf8");const tail="try{render()}catch(e){}\n})();";if(!post.trimEnd().endsWith(tail.trim()))throw new Error("client-post tail changed");
 const pre=post.trimEnd().slice(0,-tail.trim().length)+"})();";if(!c.includes("\nboot();"))throw new Error("boot anchor missing (client)");c=c.replace("\nboot();",()=>"\n"+pre+"\nboot();")}
// v9 perf: split boot into its own script so the parser can yield between compile/eval and first render (shorter long tasks on mobile)
if(!c.includes("\nboot();"))throw new Error("boot anchor missing (client)");
c=c.replace("\nboot();","\n</script><script>\"use strict\";\nboot();");
// v10 perf: one script per feature layer, so the browser compiles/runs them as separate short tasks (lower TBT on phones)
c=c.split("\n//@@SPLIT@@\n").join('\n</script><script>"use strict";\n');
let html=src.slice(0,a+8)+c+src.slice(b);
html=rep(html,'<body><a class="skip" href="#app">Skip to content</a>','<body><div class="betabar" role="status">'+BRAND.name+' beta · test mode · don\'t post sensitive info</div><a class="skip" href="#app">Skip to content</a>');
html=rep(html,"</style></head>",`.betabar{text-align:center;padding:7px 12px}
.testmode{margin-top:14px;padding:12px 14px;border-radius:12px;font-size:14px}
.liveauth .fld{margin-bottom:10px}.livelogin{margin-top:18px}
#resetBtn,.demo,[data-login]{display:none!important}
`+T(fs.readFileSync(path.join(__dirname,"src/v2.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v3.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v4.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v5.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v6.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v7.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v8.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v9.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v10.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v11.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v12.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v13.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v14.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v16.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v18.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/sec.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v19.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v24.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v25.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v26.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v27.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v28.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v29.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v30.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v31.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v32.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v33.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v34.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v35.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v36.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v37.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v38.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v39.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v40.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v41.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v42.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v45.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v46.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v47.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v48.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v49.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v50.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v55.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v56.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v57.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v58.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v59.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v60.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v61.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v62.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v63.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v64.css"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"src/v70.css"),"utf8"))+`
</style></head>`);
// v10 perf: fonts move out of the CSS into cacheable woff2 files (CSS no longer carries ~128KB of base64),
// the unused serif face is dropped, and legacy CSS rules no markup uses are removed.
{const s0=html.indexOf("<style>")+7,e0=html.indexOf("</style></head>");let css=html.slice(s0,e0);const rest=html.slice(0,s0-7)+html.slice(e0+8);
 fs.mkdirSync(path.join(__dirname,"public/fonts"),{recursive:true});const pre=[];
 css=css.replace(/@font-face\{([^}]*)\}/g,(m,b)=>{const fam=(b.match(/font-family:"([^"]+)"/)||[])[1]||"f";if(/Fraunces/.test(fam))return "";
  const wt=((b.match(/font-weight:([^;]+)/)||[])[1]||"400").trim().replace(/\s+/g,"-");const d=b.match(/url\(data:font\/woff2;base64,([^)]+)\)/);if(!d)return m;
  const name=fam.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+wt+".woff2";fs.writeFileSync(path.join(__dirname,"public/fonts",name),Buffer.from(d[1],"base64"));
  if(/Jakarta/.test(fam)&&(wt==="400"||wt==="800"))pre.push(name);return "@font-face{"+b.replace(d[0],'url(/fonts/'+name+')').replace(/src:url\(\/fonts[^;]*format\("woff2"\)\)/,s=>s)+"}"});
 css=css.split('--font-d:"Fraunces S",Georgia,"Times New Roman",serif').join('--font-d:'+require("./lib/font62.js").STACK);
 // v62 (SW-121): the metric-matched local fallback faces (lib/font62.js) go right after the Plus Jakarta Sans faces, so every
 // sheet that keeps @font-face rules (app.css, the /dash subset, the critical subsets of lib/crit61.js) carries them.
 {const F62=require("./lib/font62.js");const i=css.lastIndexOf('@font-face{font-family:"Plus Jakarta Sans"');if(i<0)throw new Error("Plus Jakarta Sans @font-face missing");
  const j=css.indexOf("}",i)+1;css=css.slice(0,j)+F62.CSS+css.slice(j)}
 const r=require("./lib/slim-css.js")(css,rest+"\n<script>"+LZ12+"</script>");const before=css.length;css=r.css;
 console.log("css",before,"->",css.length,"rules dropped",r.stats.dropped,"selectors trimmed",r.stats.trimmed);
 const links=pre.map(n=>'<link rel="preload" href="/fonts/'+n+'" as="font" type="font/woff2" crossorigin>').join("");
 html=html.slice(0,s0-7)+links+"<style>"+css+html.slice(e0)}
// v11 perf: optional build-time minify (whitespace + syntax only, names untouched so the layers keep sharing globals).
// Uses esbuild if it can be resolved (NODE_PATH); otherwise the page ships unminified exactly as before. No runtime dependency.
{let esb=null;try{esb=require("esbuild")}catch(e){}
 if(esb&&!process.env.NO_MINIFY){const n0=html.length;const o={minifyWhitespace:true,minifySyntax:true,target:"es2022",legalComments:"none"};
  // v70: page scripts also rename local (function-scope) identifiers. Top-level names are never renamed in a classic
  // script, so the layers still share their globals. Saves about 22 KB of app JS.
  const oj={...o,minifyIdentifiers:true};
  html=html.replace(/<script>([\s\S]*?)<\/script>/g,(m,code)=>"<script>"+esb.transformSync(code,{...oj,loader:"js"}).code.trim()+"</script>");
  html=html.replace(/<style>([\s\S]*?)<\/style>/,(m,css)=>"<style>"+esb.transformSync(css,{...o,loader:"css"}).code.trim()+"</style>");
  console.log("minified",n0,"->",html.length)}else console.log("minify skipped (esbuild not found)")}
// v21 perf: the CSS ships as one hashed, immutable /css/app.<hash>.css instead of ~300 KB inlined in every page.
// Historic :root theme layers and declarations a later identical selector overrides are removed first
// (lib/css-dedupe.js), so the final Linen & Navy tokens are the only ones left. Repeat views reuse the cached file.
{const m=html.match(/<style>([\s\S]*?)<\/style>/);if(!m)throw new Error("style block missing");
 const r=require("./lib/css-dedupe.js").dedupe(m[1]);let css=r.css;
 // v62 (SW-121): max-width in ch becomes the same width in em of Plus Jakarta Sans (lib/font62.js), so it can't change on the font swap
 {const c=require("./lib/font62.js").chToEm(css);css=c.css;console.log("font62 ch->em rules",c.stats.rules)}
 if(!/--bg:#F7F6F3/i.test(css)||!/--acc:#AE4718/i.test(css)||!/#0F2A44/i.test(css))throw new Error("final Linen & Navy tokens missing from CSS");
 if(/font-family:"?Sawyer WM"?[^}]*font-display:block/.test(css))throw new Error("wordmark font must not use font-display:block");
 const dir=path.join(__dirname,"public/css");fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
 const f="app."+require("crypto").createHash("sha256").update(css).digest("hex").slice(0,10)+".css";fs.writeFileSync(path.join(dir,f),css);
 // v44 perf: dash.<hash>.css, the signed-in dashboard subset (same rule order); the server links it on /dash only
 {const d=require("./lib/css-split.js").subset(css,DASH44.selectors);const df="dash."+require("crypto").createHash("sha256").update(d.css).digest("hex").slice(0,10)+".css";fs.writeFileSync(path.join(dir,df),d.css);
  const x=require("./lib/css-split.js").noFonts(css);const xf="dashx."+require("crypto").createHash("sha256").update(x).digest("hex").slice(0,10)+".css";fs.writeFileSync(path.join(dir,xf),x);
  console.log("dash css",d.css.length,"of",css.length,"("+df+")",JSON.stringify(d.stats),"swap-in",xf,x.length)}
 html=html.replace(m[0],()=>'<link rel="stylesheet" href="/css/'+f+'">');
 console.log("external css",m[1].length,"->",css.length,"("+f+") dedupe",JSON.stringify(r.stats))}
// v11 perf: app layers ship as hashed, immutable /js/*.js files loaded with defer (order kept, run before DOMContentLoaded),
// so the HTML is small, the prerendered hero paints right away, and repeat visits reuse cached JS.
{const dir=path.join(__dirname,"public/js");fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});let n=0;
 const bi=html.indexOf("<body");
 html=html.slice(0,bi)+html.slice(bi).replace(/<script>("use strict";[\s\S]*?)<\/script>/g,(m,code)=>{const h=require("crypto").createHash("sha256").update(code).digest("hex").slice(0,10);const f="a"+(n++)+"."+h+".js";fs.writeFileSync(path.join(dir,f),code);return '<script defer src="/js/'+f+'"></script>'});
 // Run in order via a tiny loader: on the prerendered home (#pre11) it waits one frame so the hero paints before
 // the app code evaluates; everywhere else it starts at once. Preloads let the files download in parallel with the HTML.
 const srcs=[...html.matchAll(/<script defer src="(\/js\/[^"]+)"><\/script>/g)].map(m=>m[1]);
 html=html.replace(/<script defer src="\/js\/[^"]+"><\/script>/g,"");
 // v21 perf: script preloads are emitted for app-rendered pages only. The server removes them on pages that arrive
 // prerendered (/, /prices, /p/<id>) so they don't compete with the hero/cover; there the loader fetches after first paint.
 html=html.replace("</head>",srcs.map(u=>'<link rel="preload" href="'+u+'" as="script">').join("")+"</head>");
 // v61 perf: on pages that inline a critical CSS subset (lib/crit61.js), the app also waits for the full stylesheet (window.__CSS61).
// v21 perf: the public snapshot is no longer inlined; the head starts fetch("/api/state") (window.__STP) and the
 // loader hands the result to the app as window.__ST before the first app script runs (no synchronous XHR at boot).
 html=html.replace(/<\/body>/,'<script>(function(){var s='+JSON.stringify(srcs)+',d=0;function run(){s.forEach(function(u){var e=document.createElement("script");e.src=u;e.async=false;document.body.appendChild(e)})}function g(){if(d)return;d=1;var P=window.__STP,Q=window.__ACP,C=window.__CSS61;if(P&&Q&&P.then&&Q.then)P=Promise.all([P,Q.then(function(a){window.__ACI=a},function(){})]).then(function(x){return x[0]});if(C&&C.then)P=Promise.all([P&&P.then?P:null,C]).then(function(x){return x[0]});if(P&&(C||!window.__ST)&&P.then)P.then(function(r){if(r&&r.state&&!window.__ST)window.__ST=r.state;run()},run);else run()}if(document.getElementById("pre11")){try{new PerformanceObserver(function(){setTimeout(g,0)}).observe({type:"largest-contentful-paint",buffered:true})}catch(x){requestAnimationFrame(function(){setTimeout(g,0)})}setTimeout(g,400)}else g()})()</script></body>');
 fs.writeFileSync(path.join(dir,LZ12_FILE),LZ12);fs.writeFileSync(path.join(dir,LZ70_FILE),LZ70);console.log("on-demand",LZ70_FILE,LZ70.length);
 console.log("external scripts",n,"+ on-demand",LZ12_FILE,LZ12.length)}
fs.writeFileSync(path.join(__dirname,"public/index.html"),html);
console.log("built",html.length);
