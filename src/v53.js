/* ===== v53 ===== */
/* Sign-up says what joining means: next to each way to create an account (under the Google/Apple/Microsoft/Facebook and
   passkey buttons, before the one-time code; under Create free account and Create PM account; under the pro wizard's
   Continue) a line links the Terms of Service and Privacy Policy
   (/terms and /privacy, server-rendered from lib/legal.js). The footer links them too (src/app.html). */
const V53T=`<p class="muted small v53t" style="margin:10px 0 0">By continuing you agree to __BRAND__'s <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.</p>`;
/* v54 SW-111: the auth-card line goes right after the .v3oauth block (OAuth + passkey buttons). It used to be keyed on
   <div class="v3or">, which src/v39.js folds away while sign-in codes can't be delivered (the live beta), so the
   passkey-only card had no line. Same markup on the server prerender and in the browser. */
{const w=(k,re)=>{const ov=VIEWS[k];if(ov)VIEWS[k]=function(){const h=ov.apply(this,arguments);return typeof h=="string"?h.replace(re,m=>m+V53T):h}};
 w("signup",/<span>Sign in with a passkey<\/span><\/button><\/div>|>Create free account<\/button>|>Create PM account<\/button>/g);w("join",/id="obNext">[\s\S]*?<\/button><\/div>/)}
