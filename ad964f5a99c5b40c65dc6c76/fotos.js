// Aprobación de las fotos del personal (dentro de «Seguimiento»): Operaciones, el Gerente de Soporte o el administrador.
const estadoRev = selfie => selfie?.revision?.estado || '';
const fotosPendientes = () => db.solicitudes.filter(activa).flatMap(s => (s.personal || []).filter(p => p.selfie && !estadoRev(p.selfie)));
const textoFoto = p => !p.selfie ? '⏳ Sin foto' : estadoRev(p.selfie) === 'APROBADA' ? '✅ Foto aprobada' : estadoRev(p.selfie) === 'RECHAZADA' ? '❌ Foto rechazada' : '🕓 Por aprobar';
const urlsFotos = {};   // ruta → imagen ya descargada

async function revisarFoto(id, ruta, aprobada) {
  let motivo = '';
  if (!aprobada) {
    motivo = prompt('¿Por qué se rechaza la foto? La persona verá este mensaje.');
    if (motivo === null) return;
    if (!motivo.trim()) return toast('Escribe el motivo del rechazo.');
  }
  const err = await intentar(async () => {
    const r = await sb.rpc('soporte_revisar_foto', { p_id: id, p_ruta: ruta, p_aprobada: aprobada, p_motivo: motivo.trim() });
    if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 13 (aprobar fotos).';
    revisar(r); await sincronizar().catch(() => {});
  });
  if (err) return toast(err);
  toast(aprobada ? 'Foto aprobada' : 'Foto rechazada'); pintarApp();
}

// En «Seguimiento»: cada persona con su foto, el estado y los botones para aprobar o rechazar
function personaSeg(s, p) {
  const sf = p.selfie, est = estadoRev(sf);
  return `<div class="per ${est === 'RECHAZADA' ? 'mal' : ''}">
    ${sf ? `<div class="foto-img" data-ruta="${esc(sf.ruta)}" data-t="${esc(p.nombre)}"><span class="muted">Cargando…</span></div>` : '<div class="foto-img"><span class="muted">⏳ Sin foto</span></div>'}
    <b>${esc(p.nombre)}</b>
    <span class="muted">${textoFoto(p)}${sf ? ' · ' + fechaHora(sf.at) : ` · <a href="tel:${esc(p.celular)}">${esc(p.celular)}</a>`}${est ? `<br>por ${esc(sf.revision.usuarioNombre)}` : ''}${sf?.revision?.motivo ? `<br>${esc(sf.revision.motivo)}` : ''}</span>
    ${sf && !est ? `<div class="foto-bot"><button class="btn" data-ok="1" data-id="${s.id}" data-r="${esc(sf.ruta)}">Aprobar</button><button class="btn sec danger" data-ok="" data-id="${s.id}" data-r="${esc(sf.ruta)}">Rechazar</button></div>` : ''}</div>`;
}
function enlazarFotos() {
  document.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => revisarFoto(b.dataset.id, b.dataset.r, !!b.dataset.ok));
  document.querySelectorAll('.foto-img[data-ruta]').forEach(async caja => {
    const ruta = caja.dataset.ruta;
    try {
      urlsFotos[ruta] ||= URL.createObjectURL(await leerSelfie(ruta));
      caja.innerHTML = `<img src="${urlsFotos[ruta]}" alt="${esc(caja.dataset.t)}">`;
      caja.onclick = () => verImagen(ruta, caja.dataset.t);
    } catch (e) { caja.innerHTML = '<span class="muted">No se pudo cargar la foto.</span>'; }
  });
}
const conFotoPendiente = s => activa(s) && (s.personal || []).some(p => p.selfie && !estadoRev(p.selfie));
