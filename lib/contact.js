"use strict";
/* v54: Contact Sawyer. Until Robert picks a public email address (Terms/Privacy still say one is coming), /contact is a
   plain server-rendered form (no app JS, strict CSP, the legal pages' look: house logo, Linen & Navy, Plus Jakarta Sans).
   Messages are kept in appdata (key contact54, newest 2,000) and read by the trust team at /staff/contact, where each
   one can be marked handled. No IP address is stored. If CONTACT_TO is set and email delivery is configured, each new
   message is also forwarded there. */
const L=require("./legal.js");
const esc=L.esc;
const TOPICS=[["account","My account or signing in"],["billing","Plans and billing"],["review","A review, a pro or a job"],["privacy","Privacy or my data"],["terms","A question about the Terms"],["bug","Something on the site isn't working"],["other","Something else"]];
const TOPIC=Object.fromEntries(TOPICS);
const MAX_MSG=2000,MIN_MSG=10,KEEP=2000;
const EMAIL=/^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,24}$/i;
const CSS=L.CSS+'form.cf{background:#fff;border:1px solid #E4E0D6;border-radius:14px;padding:18px 20px;margin:0 0 22px}'
 +'.fld{margin:0 0 14px}.fld label{display:block;font-weight:800;font-size:15px;margin:0 0 4px}.fld small{display:block;color:#4A5563;font-size:14px;margin:2px 0 0}'
 +'input,select,textarea{width:100%;font:inherit;color:#0E1B2B;background:#fff;border:1px solid #C9C3B6;border-radius:10px;padding:10px 12px;min-height:46px}textarea{min-height:150px;resize:vertical}'
 +'input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible{outline:3px solid #1D4E89;outline-offset:1px}'
 +'button{font:inherit;font-weight:800;background:#1D4E89;color:#fff;border:0;border-radius:10px;padding:12px 20px;min-height:48px;cursor:pointer}button:hover{background:#163C69}'
 +'.btn2{background:#fff;color:#1D4E89;border:1px solid #1D4E89}.btn2:hover{background:#EEF2F7}'
 +'.err:focus{outline:3px solid #1D4E89;outline-offset:2px}.err{background:#FDF1EC;border:1px solid #E7B9A6;border-left:4px solid #B5532F;border-radius:12px;padding:10px 14px;margin:0 0 16px}'
 +'.ok{background:#fff;border:1px solid #E4E0D6;border-left:4px solid #2F6B4F;border-radius:12px;padding:14px 18px;margin:0 0 22px}'
 +'.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}.quick{margin:0 0 22px;padding-left:22px}'
 +'.msg{background:#fff;border:1px solid #E4E0D6;border-radius:14px;padding:14px 18px;margin:0 0 14px}.msg.done{opacity:.72}.msg h2{font-size:17px;margin:0 0 4px}.msg .meta{color:#4A5563;font-size:14px;margin:0 0 8px}'
 +'.msg .body{white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 10px}.msg form{display:inline}.msg .acts{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.msg .acts button{padding:8px 14px;min-height:40px;font-size:15px}'
 +'.tabs{display:flex;gap:16px;margin:0 0 16px}.tabs a[aria-current]{font-weight:800;color:#0E1B2B}';
function shell(o){const brand=o.brand||"Sawyer";const robots='<meta name="robots" content="noindex, nofollow">';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F7F6F3"><title>${esc(o.title)} · ${esc(brand)}</title><meta name="description" content="${esc(o.desc)}"><link rel="canonical" href="${esc(o.origin+o.path)}">${o.noindex?robots:""}<link rel="icon" href="/favicon.ico"><link rel="preload" href="/fonts/plus-jakarta-sans-400.woff2" as="font" type="font/woff2" crossorigin><style>${CSS}</style></head>`
 +`<body><header class="top"><div><a class="brand" href="/" aria-label="${esc(brand)} home">${L.LOGO}${esc(brand)}</a><nav aria-label="Help"><a href="/faq">FAQ</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a></nav></div></header>`
 +`<main id="main">${o.main}</main>`
 +`<footer><div><span>© 2026 ${esc(brand)}</span><a href="/">Home</a><a href="/faq">FAQ</a><a href="/pricing">Pricing</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/contact"${o.path==="/contact"?' aria-current="page"':""}>Contact</a></div></footer></body></html>`}
function clean(v,max){return String(v==null?"":v).replace(/\r\n?/g,"\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,"").trim().slice(0,max)}
// Checks a submitted form. Returns {err, v} where v holds the cleaned values (to refill the form on an error).
function validate(f,signedEmail){const v={topic:clean(f.topic,20),name:clean(f.name,80).replace(/\n/g," "),email:clean(f.email,200).replace(/\s/g,"").toLowerCase(),msg:clean(f.msg,MAX_MSG+500)};
 if(!TOPIC[v.topic])return{err:"Choose what your message is about.",v,field:"topic"};
 if(!v.email&&signedEmail)v.email=signedEmail;
 if(!EMAIL.test(v.email))return{err:"Enter an email address so we can answer you.",v,field:"email"};
 if(v.msg.length<MIN_MSG)return{err:"Tell us a little more (at least "+MIN_MSG+" characters).",v,field:"msg"};
 if(v.msg.length>MAX_MSG)return{err:"Keep your message under "+MAX_MSG.toLocaleString("en-US")+" characters ("+v.msg.length.toLocaleString("en-US")+" now).",v,field:"msg"};
 return{err:null,v}}
function formPage(o){const v=o.v||{};const brand=o.brand||"Sawyer";
 const opt=TOPICS.map(([k,t])=>`<option value="${k}"${v.topic===k?" selected":""}>${esc(t)}</option>`).join("");
 const main=`<h1>Contact ${esc(brand)}</h1><p class="lead">Questions about your account, a plan, a review or your data? Send us a note. A person on the ${esc(brand)} team reads every message and answers by email.</p>`
 +(o.sent?`<div class="ok" role="status" id="sent" tabindex="-1" autofocus><b>Thanks, your message is in.</b> Your reference is <b>${esc(o.sent)}</b>. We'll answer at the email you gave.</div>`:"")
 +`<p><b>Faster answers for common things:</b></p><ul class="quick"><li>About a job or a quote: message the pro from the job page.</li><li>A review looks wrong: tap <b>Report</b> under it and our trust team checks it.</li><li>Download or delete your data: go to <b>Account</b>, then <b>Your data</b>.</li><li>How Sawyer works and what it costs: see the <a href="/faq">FAQ</a> and <a href="/pricing">Pricing</a>.</li></ul>`
 +`<form class="cf" method="post" action="/contact" id="cf" novalidate>${o.err?`<p class="err" role="alert" id="cfErr" tabindex="-1" autofocus>${esc(o.err)}</p>`:""}`
 +`<div class="fld"><label for="cf-topic">What's it about?</label><select id="cf-topic" name="topic"${o.field==="topic"?' aria-invalid="true" aria-describedby="cfErr"':""} required><option value="">Choose one</option>${opt}</select></div>`
 +`<div class="fld"><label for="cf-name">Your name <span style="font-weight:400">(optional)</span></label><input id="cf-name" name="name" autocomplete="name" maxlength="80" value="${esc(v.name||"")}"></div>`
 +`<div class="fld"><label for="cf-email">Your email</label><input id="cf-email" name="email"${o.field==="email"?' aria-invalid="true" aria-describedby="cfErr"':""} type="email" autocomplete="email" inputmode="email" maxlength="200" required value="${esc(v.email||o.email||"")}"><small>We only use it to answer you.</small></div>`
 +`<div class="fld"><label for="cf-msg">Message</label><textarea id="cf-msg" name="msg"${o.field==="msg"?' aria-invalid="true" aria-describedby="cfErr"':""} required minlength="${MIN_MSG}" maxlength="${MAX_MSG}">${esc(v.msg||"")}</textarea><small>Up to ${MAX_MSG.toLocaleString("en-US")} characters. Please don't include passwords or card numbers.</small></div>`
 +`<div class="hp" aria-hidden="true"><label for="cf-web">Leave this empty</label><input id="cf-web" name="website" tabindex="-1" autocomplete="off"></div>`
 +`<button type="submit" id="cfSend">Send message</button></form>`
 +`<p class="note" role="note">${esc(brand)} is in beta. A mailing and email address will be listed here before public launch. See how we handle what you send in the <a href="/privacy">Privacy Policy</a>.</p>`;
 return shell({title:"Contact "+brand,desc:"Contact the "+brand+" team about your account, plans and billing, a review, privacy or anything else. A person reads every message.",path:"/contact",origin:o.origin,noindex:o.noindex,brand,main})}
const TZ="America/New_York";
function when(t){try{return new Date(t).toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"})+" ET"}catch(e){return new Date(t).toISOString()}}
function staffPage(o){const brand=o.brand||"Sawyer";const all=o.items||[];const done=o.tab==="done";
 const list=all.filter(x=>done?x.status==="done":x.status!=="done").sort((a,b)=>done?(b.doneAt||b.at)-(a.doneAt||a.at):a.at-b.at);const nOpen=all.filter(x=>x.status!=="done").length;
 const card=x=>`<article class="msg${x.status==="done"?" done":""}" id="m-${esc(x.id)}"><h2>${esc(TOPIC[x.topic]||"Message")}</h2><p class="meta">${esc(x.ref)} · ${esc(when(x.at))} · from ${esc(x.name||"(no name)")} &lt;${esc(x.email)}&gt;${x.acct?` · signed in as ${esc(x.acct)}`:" · not signed in"}${x.status==="done"?` · handled ${esc(when(x.doneAt||x.at))}`:""}</p>`
  +`<p class="body">${esc(x.msg)}</p><div class="acts"><a href="mailto:${esc(encodeURIComponent(x.email).replace(/%40/g,"@"))}?subject=${esc(encodeURIComponent("Re: your message to "+brand+" ("+x.ref+")"))}">Reply by email</a>`
  +`<form method="post" action="/staff/contact"><input type="hidden" name="id" value="${esc(x.id)}"><input type="hidden" name="do" value="${x.status==="done"?"reopen":"done"}"><button type="submit" class="${x.status==="done"?"btn2":""}">${x.status==="done"?"Reopen":"Mark handled"}</button></form></div></article>`;
 const main=`<h1>Contact messages</h1><p class="lead">What people sent through the <a href="/contact">contact form</a>, oldest open message first. <a href="/mod">Back to the moderation queue</a></p>`
 +(o.persistent?"":`<p class="note" role="note">This server has no persistent disk yet (SW-071), so these messages are lost on the next deploy or restart. Answer or copy anything important.</p>`)
 +`<nav class="tabs" aria-label="Messages"><a href="/staff/contact"${done?"":' aria-current="page"'}>Open (${nOpen})</a><a href="/staff/contact?t=done"${done?' aria-current="page"':""}>Handled (${all.length-nOpen})</a></nav>`
 +(list.length?list.map(card).join(""):`<p class="muted" id="none">${done?"Nothing handled yet.":"No open messages. Nice."}</p>`);
 return shell({title:"Contact messages",desc:"Messages sent to the "+brand+" team.",path:"/staff/contact",origin:o.origin,noindex:true,brand,main})}
function newRef(){const A="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";let s="";const b=require("crypto").randomBytes(6);for(const x of b)s+=A[x%A.length];return "C-"+s}
module.exports={TOPICS,TOPIC,MAX_MSG,MIN_MSG,KEEP,validate,formPage,staffPage,newRef,when};
