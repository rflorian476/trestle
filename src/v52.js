/* ===== v52 ===== */
/* (1) SW-109: signing out never leaves the last signed-in screen up. A.logout (client-post.js) calls v52Out once the
   server has ended the session: the modal and #app are emptied, the address goes to "/" and the public home renders from
   the signed-out state at once; then, after Cache Storage is cleared (or 0.8 s at most), the tab reloads "/" so nothing
   from the old account stays in memory either. The reloaded page says "Signed out". */
function v52Out(cp){if(typeof document==="undefined")return;try{const md=document.getElementById("modal");if(md){md.hidden=true;md.innerHTML=""}const a=document.getElementById("app");if(a)a.innerHTML="";history.replaceState(null,"","/");render()}catch(e){}
 Promise.race([cp||0,new Promise(r=>setTimeout(r,800))]).then(()=>{try{sessionStorage.setItem("v52out","1")}catch(e){}location.replace("/")})}
if(typeof document!=="undefined"){
 try{if(sessionStorage.getItem("v52out")){sessionStorage.removeItem("v52out");setTimeout(()=>toast("Signed out"),300)}}catch(e){}
}
