/* v61 perf (QA v60 idea 3: render-blocking CSS ~290-440 ms on mobile /post). Signed-out /post, /estimate and /signup arrive
   prerendered, so their first paint only needs the rules that can match that HTML. This module cuts that subset out of the
   hashed app.<hash>.css with the same conservative filter the build uses (lib/slim-css.js: a rule is kept unless it names a
   class or id that appears nowhere in the page, scripts included; every @font-face, @keyframes, :root, tag and attribute rule
   stays) and inlines it in a <style id="crit61">. The full stylesheet is still linked, as media="print" (non-blocking), and a
   tiny inline script flips it to media="all" when it has loaded and resolves window.__CSS61, which the app loader waits for
   before running any app JS, so the app never renders without its full stylesheet. Because the full sheet comes after the
   subset with every rule in the same order, the cascade ends up exactly app.css. Without JS, a <noscript> link loads it the
   normal way. Subsets are cached per (stylesheet, set of class/id names the page uses), so a request costs one regex pass. */
"use strict";
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const slim=require("./slim-css.js");
const LINK=/<link rel="stylesheet" href="\/css\/(app\.[0-9a-f]{10}\.css)">/;
const FLIP='(function(){var l=document.getElementById("css61");window.__CSS61=new Promise(function(r){var x=0;function d(){if(x)return;x=1;l.media="all";r()}if(l.sheet)d();else{l.addEventListener("load",d);l.addEventListener("error",d)}})})()';
function make(dir){const files=new Map(),subs=new Map();
 function sheet(name){if(files.has(name))return files.get(name);let o=null;try{const css=fs.readFileSync(path.join(dir,name),"utf8");const names=new Set();for(const m of css.matchAll(/[.#]([A-Za-z_][\w-]*)/g))names.add(m[1]);o={css,names}}catch(e){o=null}files.set(name,o);return o}
 function subset(name,html){const s=sheet(name);if(!s)return null;const used=new Set();for(const m of html.matchAll(/[A-Za-z_][\w-]*/g))if(s.names.has(m[0]))used.add(m[0]);
  const key=name+"|"+crypto.createHash("sha1").update([...used].sort().join(" ")).digest("hex");if(subs.has(key))return subs.get(key);
  let out=null;try{out=slim(s.css,html).css.replace(/<\/style/gi,"<\\/style")}catch(e){out=null}if(subs.size>200)subs.clear();subs.set(key,out);return out}
 /* h: a finished prerendered page. Returns it with the critical subset inlined, or unchanged if anything is off. */
 function apply(h){const m=LINK.exec(h);if(!m||h.includes('id="crit61"')||!h.includes('id="pre11"'))return h;const sub=subset(m[1],h);if(!sub)return h;const href="/css/"+m[1];
  return h.replace(m[0],()=>'<style id="crit61">'+sub+'</style><link rel="stylesheet" href="'+href+'" media="print" id="css61"><noscript><link rel="stylesheet" href="'+href+'"></noscript><script>'+FLIP+'</script>')}
 return{apply,subset}}
module.exports={make,LINK,FLIP};
