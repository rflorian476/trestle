/* v56 SW-118: the page the service worker shows when a navigation fails (no connection, or the server can't be reached)
   for a private page (/bills, /invoice/..., /dash, ...) while someone is signed in. Before v56 the worker fell back to the
   cached public shell, which drew the guest "Sign in or join free" wall and looked like a lost session. This card keeps the
   signed-in header (first name only, which the app hands the worker; nothing else about the account is stored), says
   "You're offline", and reloads by itself when the connection is back. Static HTML, Linen & Navy, Plus Jakarta Sans from
   the fonts the worker already caches, the house logo. %WHO% is filled in by the worker. */
"use strict";
const LOGO='<svg width="30" height="30" viewBox="0 0 48 48" aria-hidden="true"><rect x="31.5" y="6.5" width="5" height="9" rx="1.2" fill="#B5532F"/><path d="M24 5.2L42.5 19.4V39A4 4 0 0 1 38.5 43H9.5A4 4 0 0 1 5.5 39V19.4Z" fill="#0E1B2B" stroke="#0E1B2B" stroke-width="1.6" stroke-linejoin="round"/><path d="M29.6 22.2A5.1 4.6 0 1 0 24 26.4A5.1 4.6 0 1 1 18.4 30.6" fill="none" stroke="#F7F6F3" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const OFF_ICON='<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#1D4E89" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 2l20 20"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 5.2-2.8"/><path d="M19 12.9a10 10 0 0 0-2.6-1.9"/><path d="M1.5 9.3a15 15 0 0 1 4.3-2.7"/><path d="M22.5 9.3A15 15 0 0 0 10.7 5"/><circle cx="12" cy="20" r="1"/></svg>';
const F62=require("./font62.js"); // v62 (SW-121): metric-matched fallback font
function page(brand){
 const css='@font-face{font-family:"Plus Jakarta Sans";src:url(/fonts/plus-jakarta-sans-400.woff2) format("woff2");font-weight:400;font-display:swap}@font-face{font-family:"Plus Jakarta Sans";src:url(/fonts/plus-jakarta-sans-800.woff2) format("woff2");font-weight:800;font-display:swap}'+F62.CSS
  +'*,*::before,*::after{box-sizing:border-box}body{margin:0;font:16px/1.6 '+F62.STACK+';background:#F7F6F3;color:#0E1B2B;min-height:100vh}'
  +'.top{background:#fff;border-bottom:1px solid #E4E0D6}.top div{max-width:960px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}'
  +'.brand{display:flex;align-items:center;gap:8px;font-weight:800;font-size:19px;color:#0E1B2B;text-decoration:none;letter-spacing:-.01em}'
  +'.who{display:inline-flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:#0E1B2B}.av{width:32px;height:32px;border-radius:50%;background:#0E1B2B;color:#F7F6F3;display:grid;place-items:center;font-weight:800;font-size:14px}.who small{display:block;font-weight:400;color:#4A5563;font-size:12px;line-height:1.2}'
  +'main{max-width:560px;margin:0 auto;padding:48px 20px}.card{background:#fff;border:1px solid #E4E0D6;border-radius:18px;padding:32px 24px;text-align:center;box-shadow:0 1px 2px rgba(14,27,43,.05)}'
  +'.ic{width:64px;height:64px;border-radius:50%;background:#EAF0F7;display:grid;place-items:center;margin:0 auto 14px}h1{font-size:26px;line-height:1.2;margin:0 0 8px;font-weight:800;letter-spacing:-.02em}p{margin:0 auto 18px;max-width:42ch;color:#4A5563}'
  +'.row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 20px;border-radius:12px;font:inherit;font-weight:700;font-size:15px;text-decoration:none;cursor:pointer;border:1px solid #0E1B2B}'
  +'.pri{background:#0E1B2B;color:#fff}.gh{background:#fff;color:#0E1B2B;border-color:#D8D3C8}.btn:focus-visible{outline:3px solid #1D4E89;outline-offset:2px}.small{font-size:13px;margin:16px auto 0}';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#F7F6F3">'
  +'<title>You\'re offline · '+brand+'</title><link rel="icon" href="/icons/icon-192.png"><style>'+css+'</style></head><body>'
  +'<header class="top"><div><a class="brand" href="/">'+LOGO+brand+'</a>%WHO%</div></header>'
  +'<main><section class="card" id="off56" role="status" aria-live="polite"><div class="ic">'+OFF_ICON+'</div><h1>You\'re offline</h1>'
  +'<p>%MSG%</p><div class="row"><button class="btn pri" type="button" id="off56Try">Try again</button><a class="btn gh" href="/">Home</a></div>'
  +'<p class="small">This page will reload by itself when your connection is back.</p></section></main>'
  +'<script>document.getElementById("off56Try").onclick=function(){location.reload()};addEventListener("online",function(){location.reload()})</script></body></html>';
}
module.exports={page};
