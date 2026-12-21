// Cambio del tipo de servicio desde «Seguimiento»: Soporte lo propone y lo aprueba quien hizo la solicitud.
async function rpcCambio(nombre, args) {
  const r = await sb.rpc(nombre, args);
  if (r.error && /could not find the function/i.test(r.error.message)) throw new Error('Falta ejecutar en Supabase la actualización 26 (cambio de servicio).');
  return revisar(r);
}
const puedeCambiarServicio = s => !!s.soporte && habilitada(s) && activa(s) && !s.confirmacion && !s.aprobacionSoporte;
// Cambios que me toca responder: los de mis solicitudes (y, en «Otros clientes», quien las cargó o el Gerente)
const cambiosServicioMios = () => db.solicitudes.filter(s => s.cambioServicio && activa(s) && !s.publico
  && (s.externo ? ['admin', 'sop_coord'].includes(sesionActual().rol) || s.usuarioCorreo === sesionActual().correo : !esSop() && esMia(s)));
const resumenCambio = c => `<span class="muted">${esc(c.anterior)}</span> → <b>${esc(c.servicio)}</b>`;

function cajaCambioServicio(s) {
  const c = s.cambioServicio, previos = (s.cambiosServicio || []).map(h => `<div class="muted">Cambio ${h.estado === 'APROBADO' ? 'aprobado' : 'no aprobado'}: ${esc(h.anterior)} → ${esc(h.servicio)} · ${esc(h.respondioNombre)} ${fechaHora(h.respondioAt)}</div>`).join('');
  if (c) return `${previos}<div class="warn">Cambio de servicio esperando aprobación: ${resumenCambio(c)}<br>${esc(c.observacion)} <span class="muted">· ${esc(c.usuarioNombre)} ${fechaHora(c.at)}</span>
    <br><button type="button" class="btn sec" data-retirar="${s.id}" style="margin-top:6px">Retirar el cambio</button></div>`;
  return previos + (puedeCambiarServicio(s) ? `<button type="button" class="btn sec" data-cambiar="${s.id}" style="margin:4px 0">✏️ Cambiar tipo de servicio</button>` : '');
}
function enlazarCambioServicio() {
  document.querySelectorAll('[data-cambiar]').forEach(b => b.onclick = () => ventanaCambioServicio(b.dataset.cambiar));
  document.querySelectorAll('[data-retirar]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Retirar el cambio de servicio?')) return;
    const err = await intentar(async () => { await rpcCambio('soporte_cambiar_servicio', { p_id: b.dataset.retirar, p_servicio: '', p_tarifa: null, p_costo: null, p_obs: '' }); await sincronizar().catch(() => {}); });
    if (err) return toast(err);
    pintarApp();
  });
}
function ventanaCambioServicio(id) {
  const s = db.solicitudes.find(x => x.id === id); if (!s) return;
  const lista = serviciosPara('SOPORTE OPERATIVO', s.ciudad, s.compania, s.cliente).filter(x => x.servicio !== s.servicio);
  const gerente = ['admin', 'sop_coord'].includes(sesionActual().rol);
  const elegibles = lista.filter(x => gerente || !x.porCotizar);   // lo que no tiene tarifa solo lo cambia el Gerente
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<form class="card" style="width:100%;max-width:480px;margin:auto"><h1>Cambiar tipo de servicio</h1>
    <p class="muted">${s.id} · ${esc(s.cliente)} · ${esc(s.ciudad)}<br>Hoy: <b>${esc(s.servicio)}</b></p>
    <label>Nuevo tipo de servicio *</label><select id="cs-serv"><option value="">Selecciona…</option>${elegibles.map((x, i) => `<option value="${i}">${esc(x.servicio)}${x.porCotizar ? ' · por cotizar' : ' · ' + cop(x.tarifa)}</option>`).join('')}</select>
    <div id="cs-otro-box" hidden><label>Describe el servicio *</label><input id="cs-otro" maxlength="160"></div>
    <div id="cs-cot" hidden><label>Tarifa por auxiliar $ *</label><input id="cs-t" type="number" min="1" step="any" inputmode="numeric"><label>Costo (pago al personal) $ *</label><input id="cs-c" type="number" min="0" step="any" inputmode="numeric"></div>
    <label>Razón del cambio *</label><textarea id="cs-o" rows="2" maxlength="500"></textarea>
    <div class="err" id="cs-err"></div>
    <div class="bar" style="margin-top:10px"><button type="button" class="btn sec" id="cs-x">Cancelar</button><button class="btn" id="cs-ok">Enviar para aprobación</button></div></form>`;
  document.body.appendChild(m);
  const $m = q => m.querySelector(q), elegido = () => elegibles[$m('#cs-serv').value === '' ? -1 : Number($m('#cs-serv').value)];
  $m('#cs-serv').onchange = () => { const x = elegido(); $m('#cs-otro-box').hidden = x?.servicio !== 'OTRO'; $m('#cs-cot').hidden = !x?.porCotizar; };
  $m('#cs-x').onclick = () => m.remove();
  $m('form').onsubmit = async e => {
    e.preventDefault();
    const x = elegido(), obs = $m('#cs-o').value.trim(), servicio = x?.servicio === 'OTRO' ? $m('#cs-otro').value.trim() : x?.servicio;
    const t = Number($m('#cs-t').value), c = $m('#cs-c').value;
    if (!servicio) return $m('#cs-err').textContent = 'Elige o describe el nuevo servicio.';
    if (x.porCotizar && (!(t > 0) || c === '' || Number(c) < 0 || Number(c) > t)) return $m('#cs-err').textContent = 'Escribe la tarifa y el costo (el costo no puede ser mayor).';
    if (!obs) return $m('#cs-err').textContent = 'Escribe la razón del cambio.';
    $m('#cs-ok').disabled = true;
    const err = await intentar(async () => { await rpcCambio('soporte_cambiar_servicio', { p_id: id, p_servicio: servicio, p_tarifa: x.porCotizar ? t : null, p_costo: x.porCotizar ? Number(c) : null, p_obs: obs }); await sincronizar().catch(() => {}); });
    if (err) { $m('#cs-ok').disabled = false; return $m('#cs-err').textContent = err; }
    m.remove(); toast('Cambio enviado para aprobación'); pintarApp();
  };
}

// En «Respuestas de Soporte»: quien pidió aprueba o no el cambio (ve el precio para decidir)
function tarjetasCambioServicio() {
  return cambiosServicioMios().map(s => { const c = s.cambioServicio, n = s.numAux;
    return `<div class="card" style="margin-bottom:14px"><div class="bar"><b style="font-size:16px">${s.id}</b><span class="pill pend">Cambio de tipo de servicio</span></div>
      <p>${resumenCambio(c)}</p>
      <div class="info"><span class="muted">Antes:</span> ${c.tarifaAnterior != null ? cop(c.tarifaAnterior * n) : '—'} · <span class="muted">Con el cambio:</span> <b>${cop(c.tarifa * n)}</b> <span class="muted">(${n} auxiliar(es), sin IVA)</span><br>${esc(c.observacion)}<br><span class="muted">${esc(c.usuarioNombre)} · ${fechaHora(c.at)} · ${esc(s.cliente)} · ${esc(s.ciudad)}</span></div>
      <div class="bar" style="justify-content:flex-start;margin-top:10px"><button class="btn" data-resp="1" data-id="${s.id}">Aprobar cambio</button><button class="btn sec danger" data-resp="" data-id="${s.id}">No aprobar</button></div></div>`; }).join('');
}
function enlazarRespuestaServicio() {
  document.querySelectorAll('[data-resp]').forEach(b => b.onclick = async () => {
    const ok = !!b.dataset.resp;
    if (!confirm(ok ? '¿Aprobar el cambio de tipo de servicio?' : '¿No aprobar? La solicitud sigue con el servicio original.')) return;
    const err = await intentar(async () => { await rpcCambio('responder_cambio_servicio', { p_id: b.dataset.id, p_ok: ok }); await sincronizar().catch(() => {}); });
    if (err) return toast(err);
    toast(ok ? 'Cambio aprobado' : 'Cambio no aprobado'); pintarApp();
  });
}
