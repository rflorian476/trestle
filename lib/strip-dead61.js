/* v61 perf (the 1,120,000-byte app JS budget; QA v60 idea 3, unused JS): drop code the browser copy can never run.
   Browser copy only; app-logic.js (which the server runs and prerenders with) keeps everything. Two steps:
   1) Replaced view bodies. The app is a chain of layers and some layers replace VIEWS.<k> / AFTER.<k> outright instead of
      wrapping it. An earlier function value is dead, and becomes null, when ALL of these hold (checked on the parsed source):
      - both assignments are plain load-time statements (outside any function), the later one unconditional
        (not under if/try/loop/?:/&&), and both sit in the same <script> chunk (no //@@SPLIT@@ between), so no timer,
        event or promise callback can run in between;
      - between the end of the earlier and the end of the later assignment no load-time code mentions that entry:
        no VIEWS.<k> read, no VIEWS[x] unless x is the loop variable over the keys of a block-local, never-mutated
        object literal that does not list <k>, no bare VIEWS (typeof VIEWS and other keys are fine);
      - no function a load-time call in that range can reach (callees by name, by property name, callbacks passed to
        synchronous calls, IIFEs, inner functions; transitively) mentions that entry either, and every callee resolves
        (an unresolvable callee, e.g. a captured wrapper, blocks the removal).
   2) Helpers only those bodies used (DEAD61 below): the declaration is removed. The build fails if any of these names
      still appears anywhere else in the browser copy (layers, lz12, client-post, the HTML shell). Each was also checked
      against server.js and test/*.js when it was added (no mentions). */
"use strict";
const acorn=require("./acorn.js");
const OBJ=new Set(["VIEWS","AFTER"]);
const isFn=n=>n&&(n.type==="FunctionExpression"||n.type==="ArrowFunctionExpression"||n.type==="FunctionDeclaration");
// v61: unreferenced in the browser copy once step 1 has run (pmDash: only the old VIEWS.dash; v7N/v7S/U0: unused
// helpers; seedV11*: seed stubs strip-server leaves that nothing calls)
const DEAD61=["pmDash","v7N","v7S","U0","seedV11Refs","seedV11Docs","seedV11Crew"];
function stripViews(code){
 const ast=acorn.parse(code,{ecmaVersion:2022,sourceType:"script"});
 const defs=Object.create(null);const fns=[];const topFns=Object.create(null);
 // pass 1: parent links, function list, defs
 const walk=(n,parent,fn,cond)=>{if(!n||typeof n.type!=="string")return;n.parent=parent;n.fn=fn;
  if(isFn(n)){fns.push(n);n.uses=[];n.calls=[];n.inner=[]; if(fn)fn.inner.push(n)}
  const myFn=isFn(n)?n:fn;
  const c2=isFn(n)?false:(cond||/^(IfStatement|ForStatement|ForInStatement|ForOfStatement|WhileStatement|DoWhileStatement|TryStatement|SwitchStatement|ConditionalExpression|LogicalExpression|CatchClause)$/.test(n.type));
  n.cond=cond;
  if(n.type==="AssignmentExpression"&&n.operator==="="&&n.left.type==="MemberExpression"&&!n.left.computed&&n.left.object.type==="Identifier"&&OBJ.has(n.left.object.name)&&n.left.property.type==="Identifier"){
   const k=n.left.object.name+"."+n.left.property.name;(defs[k]=defs[k]||[]).push(n)}
  for(const key in n){if(key==="type"||key==="start"||key==="end"||key==="parent"||key==="fn"||key==="uses"||key==="calls"||key==="inner"||key==="cond")continue;const v=n[key];
   if(Array.isArray(v))v.forEach(x=>{if(x&&typeof x.type==="string")walk(x,n,myFn,c2)});else if(v&&typeof v.type==="string")walk(v,n,myFn,c2)}};
 walk(ast,null,null,false);
 for(const st of ast.body){if(st.type==="FunctionDeclaration")topFns[st.id.name]=st;
  if(st.type==="VariableDeclaration")for(const d of st.declarations)if(d.id.type==="Identifier"&&isFn(d.init))topFns[d.id.name]=d.init}
 // v[...] where v is the loop variable of for(const v of Object.keys(H)) and H is a block-local const object literal with plain keys, never referenced elsewhere
 function loopKeys(id){if(id.type!=="Identifier")return null;let n=id.parent;while(n&&!(n.type==="ForOfStatement"&&n.left.type==="VariableDeclaration"&&n.left.kind==="const"&&n.left.declarations[0].id.type==="Identifier"&&n.left.declarations[0].id.name===id.name))n=n.parent;if(!n)return null;
  const r=n.right;if(!(r.type==="CallExpression"&&r.callee.type==="MemberExpression"&&r.callee.object.name==="Object"&&r.callee.property.name==="keys"&&r.arguments.length===1&&r.arguments[0].type==="Identifier"))return null;
  const H=r.arguments[0].name;const blk=n.parent;if(!blk||blk.type!=="BlockStatement")return null;
  let decl=null;for(const st of blk.body)if(st.type==="VariableDeclaration"&&st.kind==="const")for(const d of st.declarations)if(d.id.type==="Identifier"&&d.id.name===H)decl=d;
  if(!decl||!decl.init||decl.init.type!=="ObjectExpression")return null;const keys=[];
  for(const pr of decl.init.properties){if(pr.type!=="Property"||pr.computed||pr.key.type!=="Identifier")return null;keys.push(pr.key.name)}
  // H must not be mutated: only uses are reads H[...] / Object.keys(H)
  const txt=code.slice(blk.start,blk.end);const re=new RegExp("(?<![\\w$.])"+H+"(?![\\w$])","g");const m=[...txt.matchAll(re)].map(x=>txt.slice(x.index,x.index+H.length+2));
  if(m.some(x=>!/^\w+(\[|=\{|\))/.test(x)))return null;
  if(n.left.declarations[0].id.name&&code.slice(n.body.start,n.body.end).match(new RegExp("(?<![\\w$.])"+id.name+"\\s*=[^=]")))return null;
  return keys}
 const byProp=Object.create(null),byId=Object.create(null);
 for(const f of fns){const p=f.parent;if(!p)continue;
  if(p.type==="AssignmentExpression"&&p.right===f){if(p.left.type==="MemberExpression"&&!p.left.computed)(byProp[p.left.property.name]=byProp[p.left.property.name]||[]).push(f);else if(p.left.type==="Identifier")(byId[p.left.name]=byId[p.left.name]||[]).push(f)}
  if((p.type==="Property"||p.type==="MethodDefinition")&&p.value===f&&p.key&&p.key.type==="Identifier")(byProp[p.key.name]=byProp[p.key.name]||[]).push(f);
  if(p.type==="VariableDeclarator"&&p.init===f&&p.id.type==="Identifier")(byId[p.id.name]=byId[p.id.name]||[]).push(f)}
 for(const st of ast.body)if(st.type==="FunctionDeclaration")(byId[st.id.name]=byId[st.id.name]||[]).push(st);
 // inner function declarations too
 for(const f of fns)if(f.type==="FunctionDeclaration"&&f.id)(byId[f.id.name]=byId[f.id.name]||[]).push(f);
 const BUILTIN=new Set(["parseInt","parseFloat","String","Number","Boolean","Array","Object","Date","RegExp","Error","Promise","Map","Set","WeakMap","Symbol","JSON","Math","isNaN","isFinite","encodeURIComponent","decodeURIComponent","encodeURI","escape","setTimeout","clearTimeout","setInterval","clearInterval","requestAnimationFrame","cancelAnimationFrame","requestIdleCallback","fetch","atob","btoa","structuredClone","queueMicrotask","URL","URLSearchParams","Intl","matchMedia","getComputedStyle","scrollTo","alert","confirm","prompt","Blob","FileReader","Image","Option","CustomEvent","Event","MutationObserver","IntersectionObserver","PerformanceObserver","ResizeObserver","TextEncoder","AbortController","FormData","Headers","Response","Request","WeakSet","Uint8Array","ArrayBuffer","DataView","Function","BigInt","Proxy","Reflect"]);
 // pass 2: identifier uses and calls, attributed to the innermost function (or null = load time)
 const loadUses=[],loadCalls=[];
 const walk2=(n)=>{if(!n||typeof n.type!=="string")return;
  if(n.type==="Identifier"&&OBJ.has(n.name)){const p=n.parent;
   // classify: kind "typeof" | "key:<prop>" | "any"
   let kind="any";if(p&&p.type==="UnaryExpression"&&p.operator==="typeof")kind="typeof";
   else if(p&&p.type==="MemberExpression"&&p.object===n&&!p.computed)kind="key:"+p.property.name;
   else if(p&&p.type==="MemberExpression"&&p.object===n&&p.computed){const ks=loopKeys(p.property);if(ks)kind="keys:"+ks.join(",")}
   const u={pos:n.start,name:n.name,kind,node:n};(n.fn?n.fn.uses:loadUses).push(u)}
  if(n.type==="CallExpression"||n.type==="NewExpression"){(n.fn?n.fn.calls:loadCalls).push(n)}
  for(const key in n){if(["type","start","end","parent","fn","uses","calls","inner","cond"].includes(key))continue;const v=n[key];
   if(Array.isArray(v))v.forEach(walk2);else if(v&&typeof v.type==="string")walk2(v)}};
 walk2(ast);
 // which functions may run when a given load-time call runs: callee by name (top-level fn), function-expression args, IIFE callee; transitive
 const reach=(seedNodes)=>{const seen=new Set();const st=[...seedNodes];while(st.length){const f=st.pop();if(!f||seen.has(f))continue;seen.add(f);
   for(const c of f.calls)for(const t of callTargets(c))st.push(t);for(const g of f.inner)if(!asyncFn(g))st.push(g)}return seen};
 const ASYNC=/^(addEventListener|setTimeout|setInterval|requestAnimationFrame|requestIdleCallback|idle|then|catch|finally|observe|MutationObserver|IntersectionObserver|PerformanceObserver|ResizeObserver|Promise)$/;
 const cname=c=>c.callee.type==="Identifier"?c.callee.name:c.callee.type==="MemberExpression"&&!c.callee.computed?c.callee.property.name:"";
 const asyncFn=g=>{const p=g.parent;if(!p)return false;if((p.type==="CallExpression"||p.type==="NewExpression")&&p.callee!==g&&ASYNC.test(cname(p)))return true;
  if(p.type==="AssignmentExpression"&&p.right===g&&p.left.type==="MemberExpression"&&!p.left.computed&&/^on/.test(p.left.property.name))return true;return false};
 const UNK={uses:[],calls:[],inner:[],unknown:true};
 const callTargets=(c)=>{const t=[];if(isFn(c.callee))t.push(c.callee);
  if(c.callee.type==="Identifier"){const nm=c.callee.name;if(byId[nm])t.push(...byId[nm]);else if(!BUILTIN.has(nm))t.push(Object.assign({},UNK,{nm}))}
  if(c.callee.type==="MemberExpression"){const pr=c.callee.computed?null:c.callee.property.name;if(pr==null)t.push(Object.assign({},UNK,{nm:"[computed]"}));else if(byProp[pr])t.push(...byProp[pr]);
   if(pr==="apply"||pr==="call"||pr==="bind"){const o=c.callee.object;if(o.type==="Identifier"){if(byId[o.name])t.push(...byId[o.name]);else if(!BUILTIN.has(o.name))t.push(Object.assign({},UNK,{nm:o.name+"."+pr}))}else t.push(Object.assign({},UNK,{nm:"?."+pr}))}}
  if(!ASYNC.test(cname(c)))for(const a of c.arguments)if(isFn(a))t.push(a);else if(a.type==="Identifier"&&topFns[a.name])t.push(topFns[a.name]);
  return t};
 const touches=(u,prop)=>u.kind==="any"||u.kind==="key:"+prop||(u.kind.startsWith("keys:")&&u.kind.slice(5).split(",").includes(prop));
 const cuts=[],stats={removed:0,bytes:0,keys:[],skipped:[]};
 for(const k in defs){const [obj,prop]=k.split(".");const d=defs[k];
  for(let i=0;i<d.length-1;i++){const a=d[i],b=d[i+1];const v=a.right;
   if(!isFn(v))continue;
   const why=[];
   if(a.fn||b.fn)why.push("in-fn");
   if(b.cond)why.push("b-cond");
   if(!(a.parent&&a.parent.type==="ExpressionStatement"))why.push("a-not-stmt");
   if(!(b.parent&&b.parent.type==="ExpressionStatement"))why.push("b-not-stmt");
   const lo=a.end,hi=b.end;
   if(code.slice(lo,hi).includes("//@@SPLIT@@"))why.push("cross-script");
   // load-time uses in range
   const lu=loadUses.filter(u=>u.name===obj&&u.pos>lo&&u.pos<hi&&u.node!==b.left.object&&touches(u,prop));
   if(lu.length)why.push("load-use@"+code.slice(lu[0].pos,lu[0].pos+40).replace(/\s+/g," "));
   // load-time calls in range -> reachable functions; any of them touching obj.prop (any position) is bad; member calls on obj are bad
   const lc=loadCalls.filter(c=>c.start>lo&&c.start<hi);
   const seeds=[];for(const c of lc){for(const t of callTargets(c))seeds.push(t);
    if(c.callee.type==="MemberExpression"&&c.callee.object.type==="Identifier"&&OBJ.has(c.callee.object.name))why.push("member-call "+code.slice(c.start,c.start+30))}
   const R=reach(seeds);let hit=null;for(const f of R){if(f.unknown){hit="unknown-callee "+f.nm;break}const u=f.uses.find(u=>u.name===obj&&touches(u,prop)&&u.node!==b.left.object);if(u){hit=code.slice(u.pos,u.pos+40).replace(/\s+/g," ");break}}
   if(hit)why.push("reach-use@"+hit);
   if(why.length){stats.skipped.push([v.end-v.start,k,why.join("; ")]);continue}
   cuts.push([v.start,v.end]);stats.removed++;stats.bytes+=v.end-v.start;stats.keys.push(k)}}
 cuts.sort((x,y)=>y[0]-x[0]);let out=code;for(const [s,e] of cuts)out=out.slice(0,s)+"null"+out.slice(e);
 return{code:out,stats}}

function stripFns(code,others){
 const stats={removed:0,bytes:0,names:[]};const ast=acorn.parse(code,{ecmaVersion:2022,sourceType:"script"});const cuts=[];
 for(const nm of DEAD61){const re=new RegExp("(?<![\\w$])"+nm.replace(/\$/g,"\\$")+"(?![\\w$])","g");
  const st=ast.body.filter(s=>(s.type==="FunctionDeclaration"&&s.id.name===nm)||(s.type==="VariableDeclaration"&&s.declarations.length===1&&s.declarations[0].id.type==="Identifier"&&s.declarations[0].id.name===nm&&isFn(s.declarations[0].init)));
  if(st.length!==1)throw new Error("strip-dead61: expected one top-level declaration of "+nm+", found "+st.length);
  const n=(code.match(re)||[]).length,o=(others.match(re)||[]).length;
  if(n!==1||o!==0)throw new Error("strip-dead61: "+nm+" is still referenced in the browser copy ("+(n-1)+" + "+o+")");
  cuts.push([st[0].start,st[0].end]);stats.removed++;stats.bytes+=st[0].end-st[0].start;stats.names.push(nm)}
 cuts.sort((x,y)=>y[0]-x[0]);let out=code;for(const [s,e] of cuts)out=out.slice(0,s)+out.slice(e);return{code:out,stats}}
module.exports=function stripDead61(code,others){const v=stripViews(code);const f=stripFns(v.code,others||"");
 return{code:f.code,stats:{views:v.stats.removed,viewBytes:v.stats.bytes,keys:v.stats.keys,fns:f.stats.removed,fnBytes:f.stats.bytes}}};
