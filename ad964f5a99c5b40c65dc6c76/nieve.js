// Copitos de nieve (decoración navideña): copos cristalinos de seis puntas y puntos suaves, en tres profundidades. Se desactiva si el sistema pide menos movimiento.
(function(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const cv=document.createElement('canvas');cv.id='nieve';cv.setAttribute('aria-hidden','true');document.body.appendChild(cv);
 const cx=cv.getContext('2d'),claro=!matchMedia('(prefers-color-scheme: dark)').matches,color=claro?'#7fb2e5':'#eef7ff';
 function dibujo(tipo){
  const c=document.createElement('canvas'),g=c.getContext('2d');c.width=c.height=64;g.translate(32,32);
  if(tipo===0){const d=g.createRadialGradient(0,0,0,0,0,30);d.addColorStop(0,color);d.addColorStop(.35,color+'cc');d.addColorStop(1,color+'00');g.fillStyle=d;g.fillRect(-32,-32,64,64);return c}
  if(tipo===4){g.fillStyle=color;g.shadowColor=claro?'#4c7fb5':'#9fd0ff';g.shadowBlur=8;g.beginPath();g.moveTo(0,-26);for(const[x,y]of[[26,0],[0,26],[-26,0],[0,-26]])g.quadraticCurveTo(0,0,x,y);g.fill();return c}
  g.strokeStyle=color;g.lineWidth=3;g.lineCap='round';g.shadowColor=claro?'#4c7fb5':'#9fd0ff';g.shadowBlur=6;
  const ramas=[[[11,7],[20,5]],[[15,9]],[[9,5],[17,8],[23,4]]][tipo-1];
  for(let k=0;k<6;k++){g.beginPath();g.moveTo(0,0);g.lineTo(0,-27);for(const[y,l]of ramas){g.moveTo(-l,-y-l*.8);g.lineTo(0,-y);g.lineTo(l,-y-l*.8)}g.stroke();g.rotate(Math.PI/3)}
  g.beginPath();g.arc(0,0,4,0,7);g.stroke();return c;
 }
 const sprites=[0,1,2,3,4].map(dibujo),azar=(a,b)=>a+Math.random()*(b-a);
 let W,H,copos;
 function medir(){
  const d=devicePixelRatio||1;W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;cx.setTransform(d,0,0,d,0,0);
  copos=Array.from({length:Math.min(80,Math.floor(W/20))},(_,i)=>{const cristal=i%4===0,destello=i%7===3,t=cristal?azar(12,24):destello?azar(8,16):azar(3,9);
   return{x:azar(0,W),y:azar(0,H),t,s:cristal?1+i/4%3|0:destello?4:0,v:.2+t*.035,f:azar(0,6.3),a:azar(0,6.3),g:azar(-.012,.012),o:cristal?azar(.55,.9):azar(.4,.85)}});
 }
 addEventListener('resize',medir);medir();
 let antes=performance.now();
 (function paso(ahora){
  const dt=Math.min(3,Math.max(0,((ahora||antes)-antes)/16.7));antes=ahora||antes;
  cx.clearRect(0,0,W,H);
  for(const c of copos){
   c.y+=c.v*dt;c.f+=.012*dt;c.x+=Math.sin(c.f)*.45*dt;c.a+=c.g*dt;
   if(c.y>H+c.t){c.y=-c.t;c.x=azar(0,W)}
   cx.save();cx.globalAlpha=c.o;cx.translate(c.x,c.y);cx.rotate(c.a);cx.drawImage(sprites[c.s],-c.t/2,-c.t/2,c.t,c.t);cx.restore();
  }
  requestAnimationFrame(paso);
 })();
})();
