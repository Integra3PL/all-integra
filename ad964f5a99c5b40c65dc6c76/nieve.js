// Copitos de nieve (decoración navideña). Se desactiva si el sistema pide menos movimiento.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.id = 'nieve'; document.body.appendChild(cv);
  const cx = cv.getContext('2d');
  let W, H, copos = [];
  const medir = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; };
  addEventListener('resize', medir); medir();
  const n = Math.min(90, Math.floor(W / 18));
  for (let i = 0; i < n; i++) copos.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.6, v: .3 + Math.random() * .9, f: Math.random() * 6.28 });
  (function paso() {
    cx.clearRect(0, 0, W, H);
    cx.fillStyle = 'rgba(255,255,255,.85)';
    for (const c of copos) {
      c.y += c.v; c.f += .012; c.x += Math.sin(c.f) * .4;
      if (c.y > H + 5) { c.y = -5; c.x = Math.random() * W; }
      cx.beginPath(); cx.arc(c.x, c.y, c.r, 0, 6.28); cx.fill();
    }
    requestAnimationFrame(paso);
  })();
})();
