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
