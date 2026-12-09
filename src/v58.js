/* ===== v58 ===== */
/* (1) Estimate keywords read the description more carefully. (a) A negated keyword doesn't count: "no permit", "no permit
   needed", "doesn't need a permit", "no mold or rot", "not two-story" no longer add that factor (or match that job). (b) The
   factor keywords match whole words, so "fireplace" isn't a replacement, "cold" / "household" aren't an older home, "customer"
   isn't custom work and "protect" isn't rot. (2) When a description names both the gutter and the fascia/soffit ("Gutter pulled
   off the fascia"), the job mentioned first is the one priced (gutter work here); before, fascia always won because it is listed
   first. */
if(typeof EST_KW!=="undefined"){const K58=[/two[- ]?stor|2[- ]?stor|second floor|\bsteep/,/\bpermit|\binspection|\bcode\b/,/\bold(er)?\b|historic|19[0-6]\d|\bknob|lead paint|asbestos/,/\breplace|\breplacement|new install|install new/,/\brepair|\bfix(es|ed|ing)?\b|\bpatch|small leak/,/premium|high[- ]end|\bcustom\b|quartz|\bstone\b/,/\bmold|\brot\b|\brott|water damage|structural/];
 K58.forEach((re,i)=>{if(EST_KW[i])EST_KW[i][0]=re})}
const NEG58=/\b(?:no|not|without|never|zero|isn'?t|aren'?t|wasn'?t|doesn'?t|don'?t|didn'?t|won'?t|shouldn'?t|haven'?t|hasn'?t)\b((?:\s+(?:a|an|any|the|need|needs|needed|require|requires|required|sign|signs|of|for|real|major|visible|obvious|big|extra|new|city)\b)*\s+)(?:permits?|inspections?|code|old|older|historic|asbestos|lead paint|knob(?:[- ]and[- ]tube)?|premium|custom|high[- ]end|quartz|stone|mold|rot|rotten|rotting|water damage|structural(?: damage| issues?)?|two[- ]?stor(?:y|ies)|2[- ]?stor(?:y|ies)|second floor|steep(?: roof)?|replacements?|replace|repairs?)\b(?:\s+(?:or|nor)\s+(?:any\s+)?(?:permits?|inspections?|code|mold|rot|rotten|water damage|structural(?: damage)?|asbestos|lead paint))*/g;
function neg58(d){return String(d||"").toLowerCase().replace(/[’`]/g,"'").replace(NEG58," ")}
if(typeof estimateRange==="function"){const oe58=estimateRange;estimateRange=function(o){o=o||{};try{let d=neg58(o.desc);
  if(/gutter/.test(d)&&/fascia|soffit/.test(d)&&["Siding & Exterior","Roofing"].includes(o.cat)&&d.search(/gutter/)<d.search(/fascia|soffit/))d=d.replace(/fascia|soffit/g,"trim");
  return oe58(Object.assign({},o,{desc:d}))}catch(e){return oe58(o)}}}
/* (3) Photo-to-quote: the live ballpark has a "Get real quotes from pros" link under it (the saved estimate already had one), so
   the next step is one tap away without saving first. It carries the trade and description into the request form. */
if(typeof VIEWS!=="undefined"&&VIEWS.estimate){const ve58=VIEWS.estimate;
 const q58=()=>typeof est59q==="function"?est59q(ESTF):href("post",null,{cat:ESTF.cat,title:String(ESTF.desc||"").slice(0,60),urgent:ESTF.urg==="urgent"||ESTF.urg==="emergency"?"1":""}); /* v59: est59q carries the whole job */
 VIEWS.estimate=function(id){const h=String(ve58.apply(this,arguments));if(id||!ESTF.cat)return h;
  return h.replace(/(<aside class="v2side"><div class="estcard" id="estOut"[\s\S]*?<\/details><\/div>)/,(m)=>m+`<a class="btn primary lg block" id="est58q" href="${q58()}">${I("send",16)}Get real quotes from pros</a>`)};
 if(typeof AFTER!=="undefined"&&AFTER.estimate){const ae58=AFTER.estimate;AFTER.estimate=function(id){const r=ae58.apply(this,arguments);try{const f=document.getElementById("estf"),d=f&&f.querySelector("#es-desc");
  if(d)d.addEventListener("input",()=>{const h=document.getElementById("es58h");if(h)h.remove();setTimeout(()=>{const a=document.getElementById("est58q");if(a)a.href=q58()},300)})}catch(e){}return r}}}
