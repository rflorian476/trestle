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
