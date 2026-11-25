/* ===================== v50 ===================== */
/* (1) Punch list on multi-trade projects. When a project nears the end, the project manager lists what's left to fix,
   each item tagged to a trade on the crew (or the whole crew). The pros in that slot get a notice and mark it fixed
   (with an optional note); the PM checks it and signs it off, or reopens it with a reason. The project can't be marked
   complete while any item isn't signed off. Only the PM and the hired crew can see the list (server.js strips pl50 for
   everyone else, including applicants and invited pros). The action bodies run on the server (stripped from the browser
   copy); the tab body and its handlers are in the on-demand chunk (src/v12-lazy.js), so app JS stays under budget. */
const V2_ACTIONS50=["pl50Add","pl50Fix","pl50Ok","pl50Open","pl50Del"];if(typeof V2_ACTIONS!=="undefined")V2_ACTIONS.push(...V2_ACTIONS50);
const pl50Of=p=>Array.isArray(p&&p.pl50)?p.pl50:[];
function pl50Who(p,i){if(!i.rid)return crewOf(p);const r=(p.roles||[]).find(x=>x.id===i.rid);return r?(r.filled||[]).slice():[]}
function pl50Get(pid,iid,pm){const m=me();if(!m)return{e:{ok:false,need:"login",msg:"Sign in first"}};const p=PJ(pid);
 if(!p||!(p.pm===m.id||crewOf(p).includes(m.id)))return{e:{ok:false,msg:"Not found"}};
 if(pm&&p.pm!==m.id)return{e:{ok:false,msg:"Only the project manager can do that"}};
 const i=iid==null?null:pl50Of(p).find(x=>x.id===iid);if(iid!=null&&!i)return{e:{ok:false,msg:"That item was removed. Refresh the page."}};return{m,p,i}}
function pl50Lbl(p,rid){const r=rid&&(p.roles||[]).find(x=>x.id===rid);return r?r.label||r.trade:"Whole crew"}
A.pl50Add=function(pid,text,rid){const g=pl50Get(pid,null,1);if(g.e)return g.e;const p=g.p,t=String(text||"").replace(/\s+/g," ").trim();
 if(p.status==="completed")return{ok:false,msg:"This project is already complete"};
 if(!t)return{ok:false,msg:"Describe what needs fixing"};if(t.length>200)return{ok:false,msg:"Keep each item under 200 characters"};
 rid=rid?String(rid):"";if(rid&&!(p.roles||[]).some(x=>x.id===rid))return{ok:false,msg:"Pick a trade on this project"};
 if(!Array.isArray(p.pl50))p.pl50=[];if(p.pl50.length>=150)return{ok:false,msg:"This punch list is full (150 items). Delete signed-off items first."};
 const i={id:uid(),t,rid,at:Date.now(),st:"open"};p.pl50.push(i);const who=pl50Who(p,i);
 who.forEach(c=>notify(c,`Punch list · ${p.title}: ${t.slice(0,80)}`,"project:"+p.id));save();
 return{ok:true,msg:who.length?`Added. ${rid?pl50Lbl(p,rid):"The whole crew"} got a notice.`:`Added. Nobody is on ${rid?"that slot":"the crew"} yet, so it waits for whoever you hire.`}};
A.pl50Fix=function(pid,iid,note){const g=pl50Get(pid,iid);if(g.e)return g.e;const {m,p,i}=g;
 if(p.pm!==m.id&&!pl50Who(p,i).includes(m.id))return{ok:false,msg:"This item is for another trade"};
 if(i.st!=="open")return{ok:true,msg:i.st==="ok"?"Already signed off":"Already marked fixed"};
 const n=String(note||"").replace(/\s+/g," ").trim();if(n.length>300)return{ok:false,msg:"Keep the note under 300 characters"};
 i.st="fixed";i.fb=m.id;i.fat=Date.now();if(n)i.fn=n;else delete i.fn;
 if(p.pm!==m.id)notify(p.pm,`${nameOf(m)} fixed a punch-list item on ${p.title}: ${i.t.slice(0,60)}. Check it and sign off.`,"project:"+p.id);save();
 return{ok:true,msg:p.pm===m.id?"Marked fixed":"Marked fixed. The project manager will check it and sign off."}};
A.pl50Ok=function(pid,iid){const g=pl50Get(pid,iid,1);if(g.e)return g.e;const {m,p,i}=g;if(i.st==="ok")return{ok:true,msg:"Already signed off"};
 i.st="ok";i.oat=Date.now();if(i.fb&&i.fb!==m.id)notify(i.fb,`Signed off on ${p.title}: ${i.t.slice(0,80)}`,"project:"+p.id);save();
 const left=pl50Of(p).filter(x=>x.st!=="ok").length;return{ok:true,msg:left?`Signed off. ${left} left on the punch list.`:"Signed off. The punch list is clear."}};
A.pl50Open=function(pid,iid,note){const g=pl50Get(pid,iid,1);if(g.e)return g.e;const {p,i}=g;if(i.st==="open")return{ok:true,msg:"It's already open"};
 if(p.status==="completed")return{ok:false,msg:"This project is already complete"};
 const n=String(note||"").replace(/\s+/g," ").trim();if(n.length>300)return{ok:false,msg:"Keep the note under 300 characters"};
 i.st="open";i.ro=(i.ro||0)+1;if(n)i.rn=n;else delete i.rn;delete i.oat;
 pl50Who(p,i).forEach(c=>notify(c,`Reopened on ${p.title}: ${i.t.slice(0,60)}${n?" ("+n.slice(0,60)+")":""}`,"project:"+p.id));save();return{ok:true,msg:"Reopened. The crew got a notice."}};
A.pl50Del=function(pid,iid){const g=pl50Get(pid,iid,1);if(g.e)return g.e;const {p,i}=g;if(p.status==="completed")return{ok:false,msg:"This project is already complete"};
 p.pl50=pl50Of(p).filter(x=>x!==i);save();return{ok:true,msg:"Item deleted"}};
/* Finishing the last phase needs a clear punch list (server side; the browser proxies advancePhase to /api/act) */
{const oa=A.advancePhase;A.advancePhase=function(pid){const m=me(),p=PJ(pid);
 if(m&&p&&p.pm===m.id&&p.status!=="completed"&&p.phase>=p.phases.length-1){const n=pl50Of(p).filter(i=>i.st!=="ok").length;
  if(n)return{ok:false,msg:`${n} punch-list item${n===1?" isn't":"s aren't"} signed off yet. Sign ${n===1?"it":"them"} off or delete ${n===1?"it":"them"} on the Punch list tab, then mark the project complete.`}}
 return oa.apply(this,arguments)}}
/* Demo: the Chicago kitchen remodel (Bluebonnet Plumbing, demo-pro, is its plumber) starts with a short punch list */
function seedV50(){if(typeof DB==="undefined"||!DB||!Array.isArray(DB.projects))return;const p=PJ("p3");if(!p||p.pm!=="m1"||p.pl50s)return;const D=864e5,n=Date.now();
 const r=t=>((p.roles||[]).find(x=>x.trade===t)||{}).id||"";const fl=r("Electrical"),c=(p.roles||[]).find(x=>x.id===fl);
 p.pl50=[{id:"pl50a",t:"Add the high loop on the dishwasher drain under the sink",rid:r("Plumbing"),at:n-2*D,st:"open"},
  {id:"pl50b",t:"Upper cabinet door left of the range rubs the frame. Adjust the hinge.",rid:r("Carpentry"),at:n-2*D,st:"open"},
  {id:"pl50c",t:"Cover plate missing on the island outlet",rid:fl,at:n-3*D,st:"fixed",fb:c&&c.filled[0]||"",fat:n-20*36e5,fn:"Installed a white Decora plate to match the others."},
  {id:"pl50d",t:"Transition strip at the dining room doorway sits proud. Reset it flush.",rid:r("Flooring"),at:n-4*D,st:"ok",fb:((p.roles||[]).find(x=>x.trade==="Flooring")||{filled:[]}).filled[0]||"",fat:n-3*D,oat:n-2*D}];p.pl50s=1}
if(typeof __liveLoad==="undefined"){try{seedV50()}catch(e){}{const os=seed;seed=function(){const r=os.apply(this,arguments);try{seedV50()}catch(e){}return r}}}
/* UI: a Punch list tab for the PM and the crew (badge = items still to sign off for the PM, items to fix for a pro),
   and a callout above the other tabs when something is waiting on you. The tab body is in the on-demand chunk. */
function pl50Todo(p,m){const L=pl50Of(p);return p.pm===m.id?L.filter(i=>i.st==="fixed").length:L.filter(i=>i.st==="open"&&pl50Who(p,i).includes(m.id)).length}
{const ov=VIEWS.project;VIEWS.project=function(id,q){let h=ov.apply(this,arguments);try{const m=me(),p=PJ(id);q=q||{};
 if(!m||!p||!(p.pm===m.id||crewOf(p).includes(m.id))||h.indexOf('<div class="utabs"')<0)return h;
 const own=p.pm===m.id,L=pl50Of(p),bad=own?L.filter(i=>i.st!=="ok").length:pl50Todo(p,m),on=q.tab==="punch",td=pl50Todo(p,m);
 const t=`<a role="tab" aria-selected="${on}" class="${on?"on":""}" href="${href("project",p.id,{tab:"punch"})}">${I("checklist",16)}Punch list${bad?` <i class="tc">${bad}</i>`:""}</a>`;
 h=h.replace(/(<div class="utabs" role="tablist">[\s\S]*?)(<\/div>)/,(x,a,b)=>a+t+b);
 const k=h.indexOf('<div class="wrap upj-body">');if(k<0)return h;
 if(on){h=h.replace(/(<div class="utabs" role="tablist">[\s\S]*?<\/div>)/,x=>x.replace(/aria-selected="true" class="on"(?= href="[^"]*tab=(?!punch))/g,'aria-selected="false" class=""'));const j=h.indexOf('<div class="wrap upj-body">');
  return h.slice(0,j)+`<div class="wrap upj-body">${typeof pl50Body==="function"?pl50Body(p,m):(lz12(v12Rerender),lz12Sk())}</div></section>`}
 if(td)h=h.slice(0,k+27)+`<div class="callout pl50-co">${I("checklist",20)}<div><b>${own?td+" punch-list item"+(td===1?" is":"s are")+" fixed and waiting for your sign-off":"You have "+td+" punch-list item"+(td===1?"":"s")+" to fix"}</b></div><a class="btn sm" href="${href("project",p.id,{tab:"punch"})}">Open punch list</a></div>`+h.slice(k+27);
 }catch(e){console.warn(e)}return h}}
{const oa=AFTER.project;AFTER.project=function(id,q){const r=oa&&oa.apply(this,arguments);try{if((q||{}).tab==="punch"){const a=document.querySelector(".utabs a.on");if(a)a.parentNode.scrollLeft=a.offsetLeft-a.parentNode.offsetLeft-8;if(typeof pl50Wire==="function")pl50Wire(id)}}catch(e){console.warn(e)}return r}}
