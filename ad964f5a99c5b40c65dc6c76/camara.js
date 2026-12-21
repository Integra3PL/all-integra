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
