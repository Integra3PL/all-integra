// Cámara dentro de la app: el botón la abre de inmediato (frontal, para la selfie) y entrega la foto como archivo.
// Si el navegador no la permite, queda la cámara del teléfono (el <input capture> de respaldo).
async function abrirCamara(respaldo, alTomar) {
  if (!navigator.mediaDevices?.getUserMedia) return respaldo.click();
  let lado = 'user', flujo = null, cerrada = false;
  const m = document.createElement('div'); m.className = 'camara';
  m.innerHTML = `<video autoplay playsinline muted></video><div class="cam-msg">Abriendo la cámara…</div>
    <div class="cam-bar"><button type="button" class="cam-sec" data-c="x">Cancelar</button>
      <button type="button" class="cam-tomar" data-c="ok" aria-label="Tomar la foto" disabled></button>
      <button type="button" class="cam-sec" data-c="giro">Girar</button></div>`;
  document.body.appendChild(m);
  const video = m.querySelector('video'), msg = m.querySelector('.cam-msg'), ok = m.querySelector('[data-c="ok"]');
  const apagar = () => { flujo?.getTracks().forEach(t => t.stop()); flujo = null; };
  const cerrar = () => { cerrada = true; apagar(); m.remove(); };
  const encender = async () => {
    apagar(); ok.disabled = true; msg.hidden = false; msg.textContent = 'Abriendo la cámara…';
    try {
      const f = await navigator.mediaDevices.getUserMedia({ video: { facingMode: lado, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      if (cerrada) return f.getTracks().forEach(t => t.stop());
      flujo = f; video.srcObject = f; video.classList.toggle('espejo', lado === 'user');
      await video.play(); msg.hidden = true; ok.disabled = false;
    } catch (e) {
      msg.innerHTML = 'No se pudo abrir la cámara aquí. Revisa el permiso o usa la cámara del teléfono.<br><button type="button" class="btn" data-c="tel">📷 Usar la cámara del teléfono</button>';
      msg.querySelector('button').onclick = () => { cerrar(); respaldo.click(); };
    }
  };
  m.querySelector('[data-c="x"]').onclick = cerrar;
  m.querySelector('[data-c="giro"]').onclick = () => { lado = lado === 'user' ? 'environment' : 'user'; encender(); };
  ok.onclick = () => {
    const cv = document.createElement('canvas'); cv.width = video.videoWidth; cv.height = video.videoHeight;
    if (!cv.width) return;
    cv.getContext('2d').drawImage(video, 0, 0);
    ok.disabled = true;
    cv.toBlob(b => { cerrar(); if (b) alTomar(new File([b], 'selfie.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', .85);
  };
  await encender();
}

// Marca de agua de la selfie: cliente, fecha y hora en que se tomó. Queda dibujada en la imagen que se guarda.
async function marcarFoto(file, cliente) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d');
  g.drawImage(bmp, 0, 0, cv.width, cv.height);
  const cuando = new Date(file.lastModified || Date.now()), dos = n => String(n).padStart(2, '0');
  const lineas = [String(cliente || '').trim(), `${dos(cuando.getDate())}/${dos(cuando.getMonth() + 1)}/${cuando.getFullYear()}  ${dos(cuando.getHours())}:${dos(cuando.getMinutes())}:${dos(cuando.getSeconds())}`].filter(Boolean);
  const margen = Math.round(cv.width * .03), letra = Math.max(14, Math.round(cv.width * .045)), alto = Math.round(letra * 1.35), banda = alto * lineas.length + margen;
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, cv.height - banda, cv.width, banda);
  g.fillStyle = '#fff'; g.textBaseline = 'middle';
  lineas.forEach((t, i) => { g.font = `700 ${letra}px system-ui, sans-serif`; g.fillText(t, margen, cv.height - banda + margen / 2 + alto * (i + .5), cv.width - margen * 2); });
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .85));
  return new File([blob], 'selfie.jpg', { type: 'image/jpeg', lastModified: cuando.getTime() });
}
