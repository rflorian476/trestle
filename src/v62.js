/* ===== v62 (QA v61 idea 3 / observation 1): on signed-out /tdash the page starts with its own heading. The v7 traveler
   toolkit (Document wallet, Lodging board, Per diem guide) was put in front of every /tdash render, so a signed-out visitor
   at 390 saw three toolkit cards before the "Traveler dashboard" heading and its sign-in card. Signed out, the toolkit now
   follows the heading and the sign-in card; signed in, /tdash is unchanged. ===== */
{const ov=VIEWS.tdash;if(ov)VIEWS.tdash=(p,q)=>{const h=ov(p,q);if(me())return h;const k=/<div class="o7-wrap"><nav class="v7kit"[\s\S]*?<\/nav><\/div>/.exec(h);
 return k?h.slice(0,k.index)+h.slice(k.index+k[0].length)+k[0]:h}}
