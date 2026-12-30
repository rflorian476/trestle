/* ---- v70 (server only): Odd Jobs, booking a priced service, messaging between odd-job parties.
   Appended to app-logic.js only (build-live.js); the browser never loads this file. The browser calls these actions
   through POST /api/act from the on-demand v70 chunk (src/v70-lazy.js). ---- */
const ODD70Z={"49660":["Manistee, MI",44.244,-86.324],"49431":["Ludington, MI",43.955,-86.452],"49684":["Traverse City, MI",44.763,-85.621]};
const odd70Zip=z=>ODD70Z[z]||ZIPS[z]||null;
const odd70Dist=(a,b)=>{a=odd70Zip(a);b=odd70Zip(b);if(!a||!b)return 999;const r=x=>x*Math.PI/180,dl=r(b[1]-a[1]),dn=r(b[2]-a[2]);const h=Math.sin(dl/2)**2+Math.cos(r(a[1]))*Math.cos(r(b[1]))*Math.sin(dn/2)**2;return Math.round(7918*Math.asin(Math.sqrt(h)))};
const ODD70CATS=["Yard cleanup","Leaf raking","Snow shoveling","Dog poop cleanup","Trash can cleaning","Junk hauling","Gutter clearing","Moving help","Pressure washing","Furniture assembly","Other odd job"];
const ODD70WHEN=["asap","date","weekly","biweekly"];
function odd70Day(n){return new Date(Date.now()+n*864e5).toISOString().slice(0,10)}
function odd70Seed(){const L=[
 ["49660","Karen M.","Dog poop cleanup","Fenced backyard, two labs. Scoop the whole yard and bag it in our trash can by the garage.","weekly",2,25,0],
 ["49660","Dale R.","Snow shoveling","Clear the driveway (two cars wide) and front walk after each storm. Shovels and salt in the garage.","asap",0,40,0],
 ["49660","Jen W.","Trash can cleaning","Rinse and deodorize two roll-out carts after pickup day. Hose spigot on the side of the house.","biweekly",4,20,0],
 ["49660","Tom S.","Junk hauling","Old couch, a broken treadmill and about 10 bags of yard waste. Need it gone this week.","date",3,0,1],
 ["49660","Barb L.","Gutter clearing","Single-story ranch, about 120 ft of gutter. Ladder on site.","date",6,85,0],
 ["49431","Mike P.","Moving help","Two people to load a 15 ft truck, about 2 hours. Mostly boxes and one dresser.","date",5,0,1],
 ["49684","Ashley T.","Furniture assembly","IKEA bed frame and two nightstands, all boxes in the bedroom.","date",4,70,0],
 ["78704","Pat H.","Yard cleanup","Pull weeds in the front beds and bag the clippings. Small yard.","date",3,60,0],
 ["78704","Luis G.","Pressure washing","Driveway and front porch, about 600 sq ft. Water hookup available.","date",7,0,1],
 ["78704","Renee K.","Dog poop cleanup","Small yard, one dog. Twice a month is plenty.","biweekly",5,18,0],
 ["48226","Andre W.","Snow shoveling","Front steps and the sidewalk along a corner lot, about 80 ft.","asap",0,35,0],
 ["48226","Mary O.","Trash can cleaning","Three bins, monthly smell problem. Weekly rinse after pickup.","weekly",2,15,0],
 ["60614","Ben C.","Leaf raking","Small front yard and parkway, bag the leaves for city pickup.","date",2,45,0],
 ["60614","Sofia R.","Furniture assembly","Desk, office chair and a bookcase. Tools on hand.","date",6,0,1],
 ["80205","Greg N.","Junk hauling","Garage cleanout: old paint cans (sealed), boxes and a broken mower.","date",8,150,0],
 ["98103","Hannah J.","Gutter clearing","Two-story house, moss in the gutters. Must bring your own ladder.","date",9,120,0],
 ["33602","Carlos D.","Yard cleanup","Trim back palm fronds you can reach from the ground and haul the debris.","date",4,0,1],
 ["98103","Owen P.","Leaf raking","Big maple dropped everything at once. Rake and bag front and back.","asap",0,0,1]];
 const t0=Date.now();return L.map((x,i)=>{const[zip,pn,cat,desc,when,d,price,offer]=x;const o={id:"oj"+(101+i),by:null,pn,cat,desc,photo:"",when,date:when==="asap"?"":odd70Day(d),zip,price,offer:!!offer,status:"open",helper:null,agreed:0,offers:[],visits:[],created:t0-(i*37+5)*36e5,log:[{s:"open",t:t0-(i*37+5)*36e5}],demo:true};
  if(i===8||i===13)o.offers.push({id:"of"+(201+i),uid:null,un:"Neighbor",amt:i===8?140:55,note:"Can do it this weekend.",at:t0-36e5*3,status:"pending",demo:true});return o})}
if(!Array.isArray(DB.odd70))DB.odd70=odd70Seed();
const odd71Price=v=>{if(typeof v!=="string"&&typeof v!=="number")return 0;const s=String(v);if(!/^\d+$/.test(s))return 0;const n=Number(s);return n>=5&&n<=5000?n:0};
function odd70Get(id){return (DB.odd70||[]).find(x=>x.id===id)}
function odd70Who(m){return m?(m.role==="contractor"?(m.biz||m.name):String(m.name||"").split(/\s+/)[0]):"Someone"}
Object.assign(A,{
 odd70Post(o){const m=me();if(!m)return{ok:false,need:"login",msg:"Sign in to post an odd job"};o=o&&typeof o==="object"?o:{};
  const cat=ODD70CATS.includes(o.cat)?o.cat:null;if(!cat)return{ok:false,msg:"Pick a category"};
  const desc=v7S(o.desc,500);if(desc.length<10)return{ok:false,msg:"Describe the job in a sentence or two (10+ characters)"};
  const when=ODD70WHEN.includes(o.when)?o.when:"asap";let date="";if(when!=="asap"){date=String(o.date||"");if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<v7Today()||date>odd70Day(120))return{ok:false,msg:when==="date"?"Pick a date in the next 4 months":"Pick the first visit date in the next 4 months"}}
  const zip=String(o.zip||"").trim();if(!/^\d{5}$/.test(zip))return{ok:false,msg:"Enter a 5-digit ZIP code"};
  const offer=!!o.offer;const price=offer?0:odd71Price(o.price);if(!offer&&!price)return{ok:false,msg:"Enter a price from $5 to $5,000 in whole dollars (digits only), or choose Make an offer"};
  const photo=typeof o.photo==="string"&&UPLOAD_RE.test(o.photo)?o.photo:"";
  if((DB.odd70||[]).filter(x=>x.by===m.id&&x.status==="open").length>=10)return{ok:false,msg:"You have 10 open odd jobs. Close one before posting another."};
  const x={id:"oj"+uid(),by:m.id,cat,desc,photo,when,date,zip,price,offer,status:"open",helper:null,agreed:0,offers:[],visits:[],created:Date.now(),log:[{s:"open",t:Date.now()}]};
  v7Col("odd70").unshift(x);save();return{ok:true,id:x.id,msg:"Posted. Helpers nearby can claim it or send an offer."}},
 odd70Claim(id,o){const m=me();if(!m)return{ok:false,need:"login",msg:"Sign in to claim or offer"};const x=odd70Get(id);if(!x||x.status==="canceled")return{ok:false,msg:"That odd job isn't available"};
  if(x.by===m.id)return{ok:false,msg:"That's your own post"};if(x.status!=="open")return{ok:false,msg:"Someone already has this job"};o=o&&typeof o==="object"?o:{};
  const amt=!Object.prototype.hasOwnProperty.call(o,"amt")?(x.offer?0:x.price):odd71Price(o.amt);if(!amt)return{ok:false,msg:"Enter your price, $5 to $5,000, in whole dollars (digits only)"};
  if(x.offers.some(f=>f.uid===m.id&&f.status==="pending"))return{ok:false,msg:"You already sent an offer. The poster will reply."};
  const claim=!x.offer&&amt===x.price;const f={id:"of"+uid(),uid:m.id,amt,note:v7S(o.note,300),at:Date.now(),status:"pending",claim};x.offers.push(f);
  if(!x.by){f.status="accepted";x.status="assigned";x.helper=m.id;x.agreed=amt;x.log.push({s:"assigned",t:Date.now()});x.offers.forEach(g=>{if(g!==f&&g.status==="pending")g.status="declined"});save();return{ok:true,msg:"It's yours: "+money(amt)+". Demo posters accept right away."}}
  notify(x.by,odd70Who(m)+(claim?" claimed your ":" offered "+money(amt)+" for your ")+x.cat.toLowerCase()+" job","odd/"+x.id);save();return{ok:true,msg:claim?"Claim sent. You'll hear back when they accept.":"Offer sent: "+money(amt)}},
 odd70Accept(id,fid){const m=me();const x=odd70Get(id);if(!m||!x||x.by!==m.id)return{ok:false,msg:"Odd job not found"};if(x.status!=="open")return{ok:false,msg:"This job already has a helper"};
  const f=x.offers.find(g=>g.id===fid&&g.status==="pending");if(!f)return{ok:false,msg:"That offer is no longer open"};
  f.status="accepted";x.status="assigned";x.helper=f.uid;x.agreed=f.amt;x.log.push({s:"assigned",t:Date.now()});x.offers.forEach(g=>{if(g!==f&&g.status==="pending")g.status="declined"});
  if(f.uid)notify(f.uid,odd70Who(m)+" accepted your "+money(f.amt)+" for the "+x.cat.toLowerCase()+" job","odd/"+x.id);save();return{ok:true,msg:"Accepted. Message your helper to set the details."}},
 odd70Done(id){const m=me();const x=odd70Get(id);if(!m||!x||x.by!==m.id)return{ok:false,msg:"Odd job not found"};if(x.status!=="assigned")return{ok:false,msg:"Accept a helper first"};
  const rec=x.when==="weekly"||x.when==="biweekly";x.visits.push({t:Date.now(),amt:x.agreed});
  if(rec){const base=x.date&&x.date>v7Today()?x.date:v7Today();const d=new Date(base+"T12:00");d.setDate(d.getDate()+(x.when==="weekly"?7:14));x.date=d.toISOString().slice(0,10);x.log.push({s:"visit",t:Date.now()});
   if(x.helper)notify(x.helper,odd70Who(m)+" marked a "+x.cat.toLowerCase()+" visit done. Demo payment: "+money(x.agreed),"odd/"+x.id);save();return{ok:true,msg:"Visit "+x.visits.length+" done. Demo payment "+money(x.agreed)+" recorded. Next visit "+v7DateNice(x.date)+"."}}
  x.status="done";x.log.push({s:"done",t:Date.now()});if(x.helper)notify(x.helper,odd70Who(m)+" marked the "+x.cat.toLowerCase()+" job done. Demo payment: "+money(x.agreed),"odd/"+x.id);save();return{ok:true,msg:"Marked done. Demo payment "+money(x.agreed)+" recorded (no card is charged)."}},
 odd70End(id){const m=me();const x=odd70Get(id);if(!m||!x||x.by!==m.id)return{ok:false,msg:"Odd job not found"};if(x.status==="done"||x.status==="canceled")return{ok:false,msg:"This job is already closed"};
  const was=x.status;x.status=x.visits.length?"done":"canceled";x.log.push({s:x.status,t:Date.now()});x.offers.forEach(g=>{if(g.status==="pending")g.status="declined"});if(was==="assigned"&&x.helper)notify(x.helper,odd70Who(m)+" closed the "+x.cat.toLowerCase()+" job","odd/"+x.id);save();return{ok:true,msg:x.status==="done"?"Closed. Thanks for using Odd Jobs.":"Post canceled"}},
 odd70Withdraw(id){const m=me();const x=odd70Get(id);if(!m||!x)return{ok:false,msg:"Odd job not found"};const f=x.offers.find(g=>g.uid===m.id&&g.status==="pending");if(!f)return{ok:false,msg:"No open offer to withdraw"};f.status="withdrawn";save();return{ok:true,msg:"Offer withdrawn"}}});
{const oc=A.canMessage;A.canMessage=function(to){if(oc.apply(this,arguments))return true;const m=me();if(!m||!to)return false;return (DB.odd70||[]).some(x=>x.by&&((x.by===m.id&&x.offers.some(f=>f.uid===to))||(x.by===to&&x.offers.some(f=>f.uid===m.id))))}}
/* v70: book a priced service ("Services & starting prices") into one of the pro's arrival windows. Stored as a consult with
   svc/price (same slots, privacy and confirm/decline as free consults), plus the pro's "On my way" and "Done" steps. */
{const ob=A.consultBook;A.consultBook=function(pro,o){o=o&&typeof o==="object"?o:{};if(!o.svc)return ob.apply(this,arguments);const u=U(pro);const it=u&&(u.menu12||[]).find(s=>s&&s.s===o.svc);if(!it)return{ok:false,msg:"Pick one of this pro's listed services"};
  const r=ob.call(this,pro,Object.assign({},o,{mode:"onsite"}));if(!r||!r.ok)return r;const x=(DB.consults||[]).find(c=>c.id===r.id);if(x){x.svc=it.s;x.price=it.from;x.unit=it.unit||"job";x.len=120}
  const when=x?v7DateNice(x.date)+", "+v12T12(x.time):"";save();return{ok:true,id:r.id,msg:x&&x.status==="confirmed"?"Booked "+it.s+": "+when+" arrival. Demo pros confirm right away.":"Requested "+it.s+" for "+when+". "+v12Nm(u)+" will confirm."}};
 const os=A.consultSet;A.consultSet=function(id,what,note){const m=me();const x=(DB.consults||[]).find(c=>c.id===id);if(x&&x.svc&&(what==="onway"||what==="done")){if(!m||x.pro!==m.id)return{ok:false,msg:"Only the pro can update this"};if(x.status!=="confirmed")return{ok:false,msg:"Confirm the booking first"};
   if(what==="onway"){if(x.step70)return{ok:false,msg:"Already on the way"};x.step70="onway";x.log=(x.log||[]).concat({s:"onway",t:Date.now(),by:m.id});notify(x.cu,v12Nm(m)+" is on the way for "+x.svc,"bookings/"+x.id);save();return{ok:true,msg:"The customer knows you're on the way"}}
   x.status="done";x.step70="done";x.log=(x.log||[]).concat({s:"done",t:Date.now(),by:m.id});notify(x.cu,v12Nm(m)+" marked "+x.svc+" done. Leave a review when you're ready.","bookings/"+x.id);save();return{ok:true,msg:"Marked done"}}
  return os.apply(this,arguments)}}

/* ---- v71 SW-156: account deletion releases claimed odd jobs and closes jobs the account posted ---- */
function odd71UserGone(id,quiet){let n=0;if(!id)return 0;const t=Date.now();
 for(const x of (DB.odd70||[]).slice()){if(!x)continue;
  if(x.by===id){
   if(x.ownerGone71)continue;
   n++;const recipients=new Set([x.helper,...(x.offers||[]).filter(f=>f.status==="pending").map(f=>f.uid)].filter(u=>u&&u!==id));
   if(!quiet&&x.status!=="done"&&x.status!=="canceled")for(const u of recipients)notify(u,"The "+x.cat.toLowerCase()+" odd job was closed because the poster deleted their account","odd/"+x.id);
   if(x.helper&&x.helper!==id){
    if(x.status!=="done"){x.status=x.visits&&x.visits.length?"done":"canceled";x.log=(x.log||[]).concat({s:x.status,t})}
    x.ownerGone71=true;x.desc="The poster deleted their account.";x.photo="";x.offers=(x.offers||[]).filter(f=>f.uid===x.helper).map(f=>Object.assign({},f,{note:""}));
   }else DB.odd70=DB.odd70.filter(y=>y!==x);
   continue}
  let changed=false;
  if(x.helper===id){changed=true;
   if(x.status==="assigned"||x.status==="open"){x.status="open";x.helper=null;x.agreed=0;x.log=(x.log||[]).concat({s:"reopened",t});
    if(!quiet&&x.by)notify(x.by,"Your helper deleted their account. Your "+x.cat.toLowerCase()+" odd job is open again.","odd/"+x.id)}
   else x.helper=null;
  }
  if((x.offers||[]).some(f=>f&&f.uid===id)){x.offers=x.offers.filter(f=>!(f&&f.uid===id));changed=true}
  if(changed)n++;
 }
 return n}
{const od=A.__delete13;A.__delete13=function(){const m=me();const id=m&&m.id;const r=od.apply(this,arguments);if(r&&r.ok&&id){if(odd71UserGone(id,false))save()}return r}}
function odd71Orphans(){const alive=new Set((DB.users||[]).filter(u=>u&&u.role!=="deleted").map(u=>u.id));const gone=new Set();
 for(const x of DB.odd70||[])if(x)for(const id of [x.ownerGone71?null:x.by,x.helper,...(x.offers||[]).map(f=>f&&f.uid)])if(id&&!alive.has(id))gone.add(id);
 let n=0;for(const id of gone)n+=odd71UserGone(id,true);return n}
