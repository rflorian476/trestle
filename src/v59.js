/* ===== v59 ===== */
/* (1) SW-120: "Get real quotes from pros" on /estimate opened /post with only the trade filled in. The link now carries the
   estimate's whole job (est59q: trade, a short title cut from the description at a sentence or word boundary, the full
   description, size, timing and ZIP), and /post copies it into the request draft once per link (q59 key), so the Short title
   and Describe the job fields open filled in (along with size, timing and location) and stay editable: re-renders and edits
   don't put the link's values back. Nothing is submitted. Works for the live ballpark (#est58q) and a saved estimate (#estPost). */
function est59t(d){d=String(d||"").trim().replace(/\s+/g," ");let t=(d.match(/^[^.!?]*[.!?]?/)||[d])[0].replace(/[.!?]$/,"").trim()||d;
 if(t.length>60){t=t.slice(0,60);const k=t.lastIndexOf(" ");if(k>30)t=t.slice(0,k)}return t.replace(/[\s,;:–-]+$/,"")}
function est59q(o){o=o||{};const d=String(o.desc||"").trim().replace(/\s+/g," ").slice(0,1500);
 return href("post",null,{cat:o.cat||"",title:est59t(d),desc:d,size:EST_SIZE[o.size]?o.size:"",urg:EST_URG[o.urg]?o.urg:"",zip:o.zip&&ZIPS[o.zip]?o.zip:"",urgent:o.urg==="urgent"||o.urg==="emergency"?"1":""})}
if(typeof VIEWS!=="undefined"&&VIEWS.post&&typeof w11Get==="function"){const vp59=VIEWS.post;
 VIEWS.post=function(p,q){try{q=q||{};const m=me();
  if((!m||m.role==="customer")&&q.cat&&CATS[q.cat]&&(q.title||q.desc)){const key=JSON.stringify([q.cat,q.title||"",q.desc||"",q.size||"",q.urg||"",q.zip||""]);const s=w11Get();
   if(s.q59!==key){const title=String(q.title||est59t(q.desc)).slice(0,90),urg=W11WHENTXT[q.urg]?q.urg:q.urgent==="1"?"urgent":"soon";
    w11Set({cat:q.cat,sub:CATS[q.cat].includes(q.sub)?q.sub:"",step:1,title,desc:String(q.desc||q.title||"").slice(0,1500),size:EST_SIZE[q.size]?q.size:"medium",urg,zip:ZIPS[q.zip]?q.zip:((m&&ZIPS[m.zip])?m.zip:""),q59:key})}}}catch(e){}
  return vp59.apply(this,arguments)}}
if(typeof VIEWS!=="undefined"&&VIEWS.estimate){const ve59=VIEWS.estimate;VIEWS.estimate=function(id){const h=String(ve59.apply(this,arguments));if(!id)return h;
 try{const e=(DB.estimates||[]).find(x=>x.id===id);if(!e)return h;return h.replace(/id="estPost" href="[^"]*"/,()=>`id="estPost" href="${est59q(e)}"`)}catch(x){return h}}}
/* (2) QA v58 idea 2: "Water heater leaking" was priced as a water heater replacement ($1,350-$2,050). A water heater that leaks,
   drips, won't heat, gives no hot water or makes noise is a repair call unless the description says replace / new / install / swap / upgrade, so
   v59 adds a "water heater repair" job (typical $180-$950 installed, before size, urgency and region) ahead of the replacement
   entry in V14JOBS. "Water heater leaking, need a new one" and "Replace the 50-gal water heater" stay replacements; a tankless
   heater keeps its own job. Being in V14JOBS, the request wizard, price guide, saved estimates and quote check all agree. */
if(typeof V14JOBS!=="undefined"){const i59=V14JOBS.findIndex(j=>j[4]==="water heater replacement");
 const WH59=[["Plumbing"],/^(?!.*\b(?:replac\w*|new|install\w*|swap\w*|upgrad\w*)\b)(?=.*\b(?:water heater|hot water tank|no hot water))(?=.*\b(?:leak\w*|drip\w*|heating|heat up|no hot water|not hot|lukewarm|cold water|pilot|thermocouple|elements?|thermostat|repair\w*|fix\w*|broken|noise|noisy|rumbl\w*|popping|relief valve|t&p|drain valve)\b)/,180,950,"water heater repair"];
 if(i59>=0)V14JOBS.splice(i59,0,WH59);else V14JOBS.push(WH59)}
/* A negated replacement ("doesn't need replacing", "no need to replace it", "not a new one") doesn't make it a replacement. */
if(typeof estimateRange==="function"){const oe59w=estimateRange,NR59=/\b(?:no|not|never|without|doesn'?t|does not|don'?t|won'?t|isn'?t)\s+(?:(?:need|needs|needed|require|requires|to|be|being|a|an|the|it)\s+)*(?:replac\w*|new one|a new one|swap\w*)\b/gi;
 estimateRange=function(o){try{if(o&&NR59.test(String(o.desc||""))){NR59.lastIndex=0;o=Object.assign({},o,{desc:String(o.desc).replace(/[’`]/g,"'").replace(NR59," ")})}}catch(e){}NR59.lastIndex=0;return oe59w(o)}}
/* (3) QA v58 idea 3: "Fascia board rotting behind the gutter" is fascia and soffit repair, and also picked up the "Hidden damage
   risk" factor from "rotting". Rot is what a fascia repair fixes, so when the job priced is fascia/soffit repair the words rot /
   rotted / rotten / rotting / rots don't add that factor again; mold, water damage or structural still do. Other jobs keep it. */
if(typeof estimateRange==="function"){const oe59=estimateRange,ROT59=/\b(?:dry |wood )?(?:rot|rots|rotted|rotten|rotting)\b/gi;
 estimateRange=function(o){const r=oe59(o);try{o=o||{};const d=String(o.desc||"");
  if(r&&r.job==="fascia and soffit repair"&&ROT59.test(d)){ROT59.lastIndex=0;const r2=oe59(Object.assign({},o,{desc:d.replace(ROT59," ")}));if(r2&&r2.job===r.job)return r2}}catch(e){}ROT59.lastIndex=0;return r}}
