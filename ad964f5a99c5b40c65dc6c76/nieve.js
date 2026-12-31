(function(){if(document.getElementById("ny-fx"))return;
var C=["#ffcb05","#8b46ff","#ff2e88","#00c2ff","#3ddc5a","#ff7a1a"];
function el(t,id,css){var e=document.createElement(t);if(id)e.id=id;e.className="ny";e.setAttribute("aria-hidden","true");e.style.cssText=css;document.body.appendChild(e);return e}
var st=document.createElement("style");st.textContent="@media print{.ny{display:none!important}}";document.head.appendChild(st);
var c=el("canvas","ny-fx","position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:9998");
var g="";for(var i=0;i<160;i++)g+='<path d="M'+i*50+' 4 h42 l-21 30 z" fill="'+C[i%6]+'"/>';
el("div","ny-flags","position:fixed;left:0;right:0;top:0;height:18px;overflow:hidden;pointer-events:none;z-index:9996").innerHTML='<svg width="5333" height="24" viewBox="0 0 8000 36"><path d="M0 4 H8000" stroke="#ffcb05" stroke-width="3"/>'+g+'</svg>';
el("div","ny-msg","position:fixed;right:14px;bottom:14px;pointer-events:none;z-index:9997;padding:10px 20px;border-radius:999px;font:800 18px system-ui,sans-serif;color:#fff;background:linear-gradient(90deg,#8b46ff,#ff2e88,#ff7a1a);box-shadow:0 6px 22px rgba(255,46,136,.45);text-shadow:0 1px 3px rgba(0,0,0,.35)").textContent="🎆 ¡Feliz 2027! 🥂";
function copa(t){var b="";for(var i=0;i<7;i++)b+='<circle cx="'+(20+i*3.4)+'" cy="50" r="'+(1+i%3*.6)+'" fill="#fff"><animate attributeName="cy" values="52;22" dur="'+(1+i*.23)+'s" repeatCount="indefinite"/></circle>';
return '<g transform="'+t+'"><path d="M16 14 H46 Q46 58 31 60 Q16 58 16 14Z" fill="rgba(200,230,255,.35)" stroke="#9fd8ff" stroke-width="2"/><path d="M17 24 H45 Q44 56 31 58 Q18 56 17 24Z" fill="#ffcf40"/><ellipse cx="31" cy="24" rx="14" ry="3" fill="#fff3b0"/>'+b+'<path d="M31 60 V92 M18 94 H44" stroke="#9fd8ff" stroke-width="4" stroke-linecap="round"/></g>'}
st.textContent+="@keyframes nyL{0%,60%,100%{transform:rotate(0)}75%{transform:rotate(9deg)}}@keyframes nyR{0%,60%,100%{transform:rotate(0)}75%{transform:rotate(-9deg)}}#ny-copas .l{animation:nyL 2.4s infinite;transform-origin:35px 100px}#ny-copas .r{animation:nyR 2.4s infinite;transform-origin:95px 100px}@media (prefers-reduced-motion:reduce){#ny-copas g{animation:none!important}}@media (max-width:700px){#ny-copas{display:none}}";
el("div","ny-copas","position:fixed;left:10px;bottom:6px;width:96px;pointer-events:none;z-index:9997;filter:drop-shadow(0 4px 8px rgba(0,0,0,.35))").innerHTML='<svg viewBox="0 0 130 104" width="100%" style="overflow:visible"><g class="l">'+copa("translate(4 4) rotate(10 31 60)")+'</g><g class="r">'+copa("translate(64 4) rotate(-10 31 60)")+'</g><text x="65" y="12" text-anchor="middle" font-size="18">✨</text></svg>';
var HAT='<svg viewBox="0 0 100 100" width="100%"><path d="M50 10 L84 88 Q50 99 16 88 Z" fill="#8b46ff"/><path d="M38 38 L66 46 M29 59 L75 72" stroke="#ffcb05" stroke-width="8"/><circle cx="50" cy="11" r="11" fill="#ff2e88"/></svg>';
var h=el("div",null,"position:absolute;pointer-events:none;z-index:9997");
function hat(){if(document.querySelector("img[data-nohat]")){h.style.display="none";return}var L=[].slice.call(document.images).filter(function(i){var r=i.getBoundingClientRect();return r.width>=28&&r.width<=320&&r.height>=20&&r.top+scrollY<300})[0];
 if(L){var r=L.getBoundingClientRect(),w=Math.max(28,Math.min(46,r.width*.5));h.innerHTML=HAT;h.style.width=w+"px";h.style.left=(r.left+scrollX-w*.35)+"px";h.style.top=Math.max(0,r.top+scrollY-w*.6)+"px";h.style.fontSize=""}
 else{h.textContent="🎉";h.style.width="";h.style.left="8px";h.style.top="30px";h.style.fontSize="26px"}}
hat();addEventListener("load",hat);addEventListener("resize",hat);setTimeout(hat,800);setInterval(hat,3000);
if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
var x=c.getContext("2d"),W,H,P=[],F=[],n=0;function rs(){W=c.width=innerWidth;H=c.height=innerHeight}rs();addEventListener("resize",rs);
var R=[];function rocket(){R.push({x:W*(.06+Math.random()*.88),y:H,t:H*(.06+Math.random()*.45),k:C[Math.random()*6|0]})}
function boom(cx,cy){var k=C[Math.random()*6|0],k2=C[Math.random()*6|0];for(var i=0;i<80;i++){var a=i/80*6.283,v=(i%2?1.6:2.8)+Math.random();P.push({x:cx,y:cy,u:Math.cos(a)*v,v:Math.sin(a)*v,l:1,k:i%2?k2:k})}}
for(var i=0;i<60;i++)F.push({x:Math.random()*W,y:Math.random()*H,v:.6+Math.random(),s:Math.random()*6.28,k:C[i%6],w:5+Math.random()*4});
boom(W*.2,H*.25);boom(W*.5,H*.14);boom(W*.8,H*.3);for(var i=0;i<4;i++)rocket();
(function t(){x.clearRect(0,0,W,H);
if(n--<=0){n=8+Math.random()*16;rocket();if(Math.random()<.35)rocket()}
R=R.filter(function(r){r.y-=9;x.globalAlpha=.9;x.fillStyle=r.k;x.fillRect(r.x-1.5,r.y,3,16);if(r.y>r.t)return true;boom(r.x,r.y);if(Math.random()<.3)boom(r.x+60-Math.random()*120,r.y+40);return false});
x.globalAlpha=.8;F.forEach(function(f){f.y+=f.v;f.s+=.05;f.x+=Math.sin(f.s*.5)*.7;if(f.y>H+10){f.y=-10;f.x=Math.random()*W}
x.save();x.translate(f.x,f.y);x.rotate(f.s);x.fillStyle=f.k;x.fillRect(-f.w/2,-2,f.w,4*Math.abs(Math.cos(f.s))+1);x.restore()});
P=P.filter(function(p){p.x+=p.u;p.y+=p.v;p.v+=.025;p.u*=.975;p.v*=.975;p.l-=.012;if(p.l<=0)return false;x.globalAlpha=p.l*.9;x.fillStyle=p.k;x.beginPath();x.arc(p.x,p.y,3,0,6.283);x.fill();x.fillRect(p.x-p.u*3,p.y-p.v*3,1.5,1.5);return true});
x.globalAlpha=1;requestAnimationFrame(t)})();
})();
(function(){var s=document.createElement("style");s.textContent=".deco,.lw .hat{display:none!important}";document.head.appendChild(s)})();
