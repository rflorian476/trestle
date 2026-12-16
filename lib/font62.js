"use strict";
/* v62 (SW-121): a metric-matched fallback for Plus Jakarta Sans. Until the woff2 files arrive (cold cache), text drew in the
   generic ui-sans-serif/system-ui face, which is wider than Plus Jakarta Sans, so the hero h1 on /jobs (1440) wrapped onto
   two lines and the subtitles on /prices and / took an extra line; when the web font swapped in they reflowed and the page
   below jumped (CLS 0.021-0.034). "Plus Jakarta Sans Fallback" is a local Arial (Helvetica on Apple, Liberation Sans or
   Arimo on Linux, all with Arial's widths) scaled per weight so it sets the same line widths and line box as the web font:
   size-adjust is the ratio of the two faces' advance widths over the text of the prerendered pages, and the ascent/descent/
   line-gap overrides are Plus Jakarta Sans's own (ascender 1038, descender 222, no line gap, per 1000 units) divided by
   size-adjust, because the browser scales the overrides by size-adjust too. 400/500 map to the regular face, 600-900 to the
   bold face (no synthetic bold). Nothing is downloaded: local() only, so font-src 'self' CSPs are unaffected. */
const FAMILY="Plus Jakarta Sans Fallback";
const REG='local("Arial"),local("ArialMT"),local("Helvetica"),local("Liberation Sans"),local("LiberationSans"),local("Arimo")';
const BOLD='local("Arial Bold"),local("Arial-BoldMT"),local("Helvetica Bold"),local("Helvetica-Bold"),local("Liberation Sans Bold"),local("LiberationSans-Bold"),local("Arimo Bold")';
// [weight range, local source, size-adjust %]
const FACES=[["1 449",REG,104.1],["450 549",REG,104.4],["550 649",BOLD,100],["650 749",BOLD,102],["750 1000",BOLD,101.5]];
const pct=x=>(Math.round(x*100)/100)+"%";
const CSS=FACES.map(([w,src,sa])=>'@font-face{font-family:"'+FAMILY+'";src:'+src+';font-weight:'+w+';font-style:normal;size-adjust:'+pct(sa)
 +';ascent-override:'+pct(103.8/sa*100)+';descent-override:'+pct(22.2/sa*100)+';line-gap-override:0%}').join("");
// the stack every Plus Jakarta Sans text uses: web font, then the matched fallback, then the generic families as before
const STACK='"Plus Jakarta Sans","'+FAMILY+'",ui-sans-serif,system-ui,sans-serif';
/* A ch length is the width of "0" in whichever font is drawing at that moment, and Plus Jakarta Sans's digits are much wider
   than Arial's (0.70-0.73em against 0.56em), so the hero h1 on /jobs (max-width:16ch) was 464px wide in the fallback and
   576px in the web font: the fallback alone can't hold that line. The build turns every max-width in ch into the same length
   in em, taken from Plus Jakarta Sans's own "0" at the weight that element uses (ZERO, per 1000 units), so these widths no
   longer change when the font swaps and are the same as before once it has loaded. The build fails if a ch length is left
   that isn't in CH (add it here with its weight). */
const ZERO={400:732,500:724,600:716,700:708,800:700};
// selector -> [ch count, font weight the element is drawn in]
const CH={".phx h1":[16,800],".phx-s":[56,400],".px-bio":[62,400],".uh h1":[16,600],".uh-s":[56,400],".uempty small":[40,400],".v39zip":[12,400],".pl50-hd p":[60,400],".et50>p":[75,400]};
function chToEm(css){const stats={rules:0};
 const out=css.replace(/([^{}]*)\{([^{}]*)\}/g,(m,sel,body)=>{if(!/[\d.]ch\b/.test(body))return m;const k=sel.trim().replace(/^.*[;}]/,"").trim();
  const c=CH[k];if(!c)throw new Error("font62: ch length in a rule not listed in CH: "+k+"{"+body+"}");
  const b2=body.replace(/max-width:([\d.]+)ch\b/g,(x,n)=>{if(+n!==c[0])throw new Error("font62: "+k+" is "+n+"ch, CH says "+c[0]);return "max-width:"+(Math.round(n*ZERO[c[1]]/10)/100)+"em"});
  if(/[\d.]ch\b/.test(b2))throw new Error("font62: ch length other than max-width in "+k);stats.rules++;return sel+"{"+b2+"}"});
 return {css:out,stats}}
module.exports={FAMILY,FACES,CSS,STACK,ZERO,CH,chToEm};
