/* v44 perf: drop server-only code from the browser bundle.
   In the live app every action named in client-post.js LIVE (plus V2_ACTIONS) is replaced on the client with a call to
   POST /api/act, so the browser never runs the original A.<action> bodies: the server runs them from app-logic.js.
   The demo seed builders (seed, seedV2, seedV7, ...) only fill the server's database; the client always gets its data
   from /api/state. This removes both from the client copy only (app-logic.js keeps everything).
   Only load-time definitions are touched (statements outside any function), so a handler that wraps A.quote at
   runtime keeps working. Stubs return {ok:false} so a stray load-time call can't crash a page. */
"use strict";
const acorn=require("./acorn.js");
/* v48: helpers only the server calls (from stripped action bodies, boot repairs and sweeps, or vm.runInContext in
   server.js). The browser gets the guest bill as window.__INV48, so it never builds the view, looks up a token or mints
   one, and the reminder/expiry sweeps and data repairs run on the server only. Nothing left in the browser copy calls
   any of these (checked against every public/js file, including the on-demand lz12 chunk: each name appears once, at
   its declaration; b12Conflicts is NOT here because lz12 calls it). Bodies become {return null}. */
/* v49: the payment/late-fee/bills-to-pay reminder sweep (v9Sweep, lf45Sweep, ap46Sweep) runs only on the server (the
   hourly sweep and the stripped setAutoRemind/sweep9 bodies); in the browser copy they are declared and wrapped but never called. */
/* v50: pl50Get (the punch-list permission check) is only called from the stripped pl50* action bodies. The others are
   helpers nothing in the browser copy calls any more (only from stripped action bodies, boot repairs or the server's
   vm context): each appeared exactly once, at its declaration, across every public/js file including lz12. */
/* v52: eight more helpers only stripped action bodies call (the GL certificate lookup, credit/date
   parsing for Office records, billed-expense checks, the new-job notice text, crew-name sync, ISO-day and length checks).
   v7Next stays: v43-e2e calls it in the browser. Each appeared exactly once, at its declaration, across every public/js file including lz12. */
const SERVER_FNS=new Set(["v48View","v48Find","v48Set","v19Remind","v19Expire","v7RepairNos","v36CallOrphans","v34Orphans","v9Sweep","lf45Sweep","ap46Sweep","pl50Get","travSan","lf45Apply","v42Terms","v36StaffUnlink","ap46AddMonth","v38FixNotes","v38JobOrphans","v35Guess","v42Today","v38ApplyZipZone","v42AddDays","v16Gl","v39IsNeg","v40DayOk","ap46BilledOn","v28NoteText","c11Sync","v35Iso","v19S"]);
/* v53: top-level constants only server code uses (stripped action bodies and boot repairs): the old LOGO markup (the
   header uses the house logo), badge chips, reply-time line, bill-line cleanup, timesheet hours, input trims, stage list.
   Each name appeared exactly once, at its declaration, across every public/js file including lz12 (v53-e2e checks it).
   Only a side-effect-free initializer (a function, a literal, a template with no ${} or an array of literals) is
   replaced, with null; app-logic.js keeps the real value. */
const SERVER_VARS=new Set(["LOGO","badgeChips","respLine","v7Lines","v37Who","v19St","v8T","tStr","c11Hrs","T_STAGES","mineJob","V10SIGPATH","v11Esc","v12E"]);
module.exports=function stripServer(code,liveNames){
 const ast=acorn.parse(code,{ecmaVersion:"latest",sourceType:"script",allowHashBang:true});
 // 1) the action names: client-post's LIVE list + everything pushed onto V2_ACTIONS
 const arrays=new Map();const names=new Set(liveNames||[]);
 const strs=n=>n&&n.type==="ArrayExpression"&&n.elements.every(e=>e&&e.type==="Literal"&&typeof e.value==="string")?n.elements.map(e=>e.value):null;
 const walk=(n,f,depth)=>{if(!n||typeof n.type!=="string")return;if(f(n,depth)===false)return;const fn=/Function/.test(n.type);
  for(const k in n){if(k==="type"||k==="start"||k==="end")continue;const v=n[k];if(Array.isArray(v)){for(const x of v)walk(x,f,depth+(fn?1:0))}else if(v&&typeof v.type==="string")walk(v,f,depth+(fn?1:0))}};
 walk(ast,n=>{if(n.type==="VariableDeclarator"&&n.id.type==="Identifier"){const a=strs(n.init);if(a)arrays.set(n.id.name,a)}},0);
 let pushes=0;
 walk(ast,n=>{if(n.type==="CallExpression"&&n.callee.type==="MemberExpression"&&n.callee.object.type==="Identifier"&&n.callee.object.name==="V2_ACTIONS"&&n.callee.property.name==="push"){pushes++;
  for(const a of n.arguments){if(a.type==="Literal"&&typeof a.value==="string")names.add(a.value);else if(a.type==="SpreadElement"){const v=a.argument.type==="Identifier"?arrays.get(a.argument.name):strs(a.argument);if(v)v.forEach(x=>names.add(x));else throw new Error("strip-server: can't resolve a V2_ACTIONS.push argument at "+a.start)}else throw new Error("strip-server: unexpected V2_ACTIONS.push argument at "+a.start)}}
  if(n.type==="VariableDeclarator"&&n.id.name==="V2_ACTIONS"){const v=strs(n.init);if(v)v.forEach(x=>names.add(x))}},0);
 // 2) load-time definitions to replace
 const edits=[];let acts=0,seeds=0,saved=0;
 const stubFor=(fnNode,method)=>method?"(){return{ok:false}}":fnNode.type==="ArrowFunctionExpression"?"()=>({ok:false})":"function(){return{ok:false}}";
 const isFn=n=>n&&(n.type==="FunctionExpression"||n.type==="ArrowFunctionExpression");
 const props=obj=>{for(const p of obj.properties){if(p.type!=="Property"||p.computed)continue;const k=p.key.type==="Identifier"?p.key.name:p.key.value;if(names.has(k)&&isFn(p.value)){edits.push([p.value.start,p.value.end,stubFor(p.value,p.method)]);acts++}}};
 walk(ast,(n,depth)=>{if(depth>0)return false;
  if(n.type==="AssignmentExpression"&&n.operator==="="&&n.left.type==="MemberExpression"&&!n.left.computed&&n.left.object.type==="Identifier"&&n.left.object.name==="A"&&names.has(n.left.property.name)&&isFn(n.right)){edits.push([n.right.start,n.right.end,stubFor(n.right)]);acts++;return false}
  if(n.type==="CallExpression"&&n.callee.type==="MemberExpression"&&n.callee.object.name==="Object"&&n.callee.property.name==="assign"&&n.arguments[0]&&n.arguments[0].type==="Identifier"&&n.arguments[0].name==="A"){for(const o of n.arguments.slice(1))if(o.type==="ObjectExpression")props(o);return false}
  if(n.type==="VariableDeclarator"&&n.id.type==="Identifier"&&n.id.name==="A"&&n.init&&n.init.type==="ObjectExpression"){props(n.init);return false}
  if(n.type==="FunctionDeclaration"&&/^seed([A-Z0-9]\w*)?$/.test(n.id.name)){edits.push([n.body.start,n.body.end,"{}"]);seeds++;return false}
  if(n.type==="FunctionDeclaration"&&SERVER_FNS.has(n.id.name)){edits.push([n.body.start,n.body.end,"{return null}"]);acts++;return false}},0);
 // v53: server-only top-level constants (Program level only: a block's const is another variable)
 const pure=n=>n&&(n.type==="ArrowFunctionExpression"||n.type==="FunctionExpression"||n.type==="Literal"||(n.type==="TemplateLiteral"&&!n.expressions.length)||(n.type==="ArrayExpression"&&n.elements.every(e=>e&&e.type==="Literal")));
 let vars=0;for(const st of ast.body)if(st.type==="VariableDeclaration")for(const d of st.declarations)if(d.id.type==="Identifier"&&SERVER_VARS.has(d.id.name)){if(!pure(d.init))throw new Error("strip-server: "+d.id.name+" has an initializer that may have side effects");edits.push([d.init.start,d.init.end,"null"]);vars++}
 if(vars!==SERVER_VARS.size)throw new Error("strip-server: found "+vars+" of "+SERVER_VARS.size+" server-only constants");
 if(!pushes||names.size<50)throw new Error("strip-server: action list looks wrong ("+names.size+" names, "+pushes+" pushes)");
 edits.sort((a,b)=>b[0]-a[0]);let out=code;let last=Infinity;
 for(const [s,e,t] of edits){if(e>last)continue;/* nested inside an edit already applied */saved+=(e-s)-t.length;out=out.slice(0,s)+t+out.slice(e);last=s}
 return{code:out,stats:{names:names.size,actions:acts,seeds,vars,saved}}};
