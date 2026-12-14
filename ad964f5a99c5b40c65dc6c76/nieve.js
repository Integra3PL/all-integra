// Copitos de nieve (decoración navideña, mismo estilo que el portal de dashboards). Se desactiva si el sistema pide menos movimiento.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.id = 'nieve'; document.body.appendChild(c);
  const x = c.getContext('2d');
  let W, H, F = [];
  const rs = () => { W = c.width = innerWidth; H = c.height = innerHeight; };
  addEventListener('resize', rs); rs();
  for (let i = 0; i < 70; i++) F.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2.2 + .8, v: Math.random() * .5 + .25, s: Math.random() * Math.PI * 2, a: Math.random() * .35 + .15 });
  (function t() {
    x.clearRect(0, 0, W, H);
    F.forEach(f => {
      f.y += f.v; f.s += .01; f.x += Math.sin(f.s) * .35;
      if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
      x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.283);
      x.fillStyle = 'rgba(150,190,240,' + (f.a + .2) + ')';
      x.shadowColor = 'rgba(160,190,255,.5)'; x.shadowBlur = 3; x.fill();
    });
    requestAnimationFrame(t);
  })();
})();
