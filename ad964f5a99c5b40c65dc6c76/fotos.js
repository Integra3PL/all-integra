// Aprobación de las fotos del personal: Operaciones, el Gerente de Soporte o el administrador.
const estadoRev = selfie => selfie?.revision?.estado || '';
const fotosDe = () => db.solicitudes.filter(activa).flatMap(s => (s.personal || []).filter(p => p.selfie).map(p => ({ s, p })));
const fotosPendientes = () => fotosDe().filter(f => !estadoRev(f.p.selfie));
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

function vFotos() {
  if (!esOpsSop()) { vista = 'nueva'; return vNueva(); }
  const pend = fotosPendientes();
  const hechas = fotosDe().filter(f => estadoRev(f.p.selfie)).sort((a, b) => b.p.selfie.revision.at - a.p.selfie.revision.at).slice(0, 60);
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Aprobar fotos</h1>
    <p class="muted" style="margin:0 0 14px">Revisa la foto que envió cada persona. Si la rechazas, escribe el motivo: la persona lo verá y podrá tomar otra.</p>
    ${pend.length ? `<div class="fotos">${pend.map(({ s, p }) => `<div class="card foto"><div class="foto-img" data-ruta="${esc(p.selfie.ruta)}" data-t="${esc(p.nombre)}"><span class="muted">Cargando foto…</span></div>
      <b>${esc(p.nombre)}</b><span class="muted">${s.id} · ${esc(s.cliente)} · ${esc(s.ciudad)}<br>Servicio ${esc(s.fechaServicio)} ${esc(s.horaServicio)} · foto ${fechaHora(p.selfie.at)}</span>
      <div class="foto-bot"><button class="btn" data-ok="1" data-id="${s.id}" data-r="${esc(p.selfie.ruta)}">Aprobar</button><button class="btn sec danger" data-ok="" data-id="${s.id}" data-r="${esc(p.selfie.ruta)}">Rechazar</button></div></div>`).join('')}</div>`
      : '<div class="card"><div class="vacio">📷<p>No hay fotos por aprobar.</p></div></div>'}
    <div class="card" style="margin-top:16px"><h2>Ya revisadas</h2><div class="tw"><table><thead><tr><th>N.º</th><th>Persona</th><th>Cliente</th><th>Estado</th><th>Revisó</th><th>Foto</th></tr></thead><tbody>
    ${hechas.map(({ s, p }) => { const v = p.selfie.revision; return `<tr><td><b>${s.id}</b></td><td>${esc(p.nombre)}</td><td>${esc(s.cliente)}</td><td><span class="pill ${v.estado === 'APROBADA' ? 'ok' : 'off'}">${v.estado === 'APROBADA' ? 'Aprobada' : 'Rechazada'}</span>${v.motivo ? `<br>${esc(v.motivo)}` : ''}</td><td>${esc(v.usuarioNombre)}<br><span class="muted">${fechaHora(v.at)}</span></td><td><button class="btn sec" data-selfie="${esc(p.selfie.ruta)}" data-t="${esc(p.nombre)}">Ver foto</button></td></tr>`; }).join('')
      || '<tr><td colspan="6" class="muted">Aún no hay fotos revisadas.</td></tr>'}</tbody></table></div></div>`;
  enlazarImagenes();
  document.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => revisarFoto(b.dataset.id, b.dataset.r, !!b.dataset.ok));
  document.querySelectorAll('.foto-img').forEach(async caja => {
    const ruta = caja.dataset.ruta;
    try {
      urlsFotos[ruta] ||= URL.createObjectURL(await leerSelfie(ruta));
      caja.innerHTML = `<img src="${urlsFotos[ruta]}" alt="${esc(caja.dataset.t)}">`;
      caja.onclick = () => verImagen(ruta, caja.dataset.t);
    } catch (e) { caja.innerHTML = '<span class="muted">No se pudo cargar la foto.</span>'; }
  });
}
