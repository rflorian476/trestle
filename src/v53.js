/* ===== v53 ===== */
/* Sign-up says what joining means: next to each way to create an account (under the Google/Apple/Microsoft/Facebook and
   passkey buttons, before the one-time code; under Create free account and Create PM account; under the pro wizard's
   Continue) a line links the Terms of Service and Privacy Policy
   (/terms and /privacy, server-rendered from lib/legal.js). The footer links them too (src/app.html). */
const V53T=`<p class="muted small v53t" style="margin:10px 0 0">By continuing you agree to __BRAND__'s <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>`;
{const w=(k,re)=>{const ov=VIEWS[k];if(ov)VIEWS[k]=function(){const h=ov.apply(this,arguments);return typeof h=="string"?h.replace(re,m=>m[0]=="<"?V53T+m:m+V53T):h}};
 w("signup",/<div class="v3or">|>Create free account<\/button>|>Create PM account<\/button>/g);w("join",/id="obNext">[\s\S]*?<\/button><\/div>/)}
