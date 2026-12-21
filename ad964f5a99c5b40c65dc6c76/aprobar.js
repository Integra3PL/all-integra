// Aprobación del servicio por Soporte Operativo. Es independiente de la aprobación de Integra u Orion.
// Requiere: personal completo, todas las fotos aprobadas y al menos un seguimiento.
function faltaParaAprobar(s) {
  const falta = [];
  if (!personalCompleto(s)) falta.push('asignar todo el personal');
  if (!(s.personal || []).length || (s.personal || []).some(p => estadoRev(p.selfie) !== 'APROBADA')) falta.push('aprobar las fotos');
  if (faltaSeguimiento(s)) falta.push('registrar un seguimiento');
  if (s.cambioServicio) falta.push('la respuesta al cambio de servicio');
  return falta;
}
const listasSop = () => db.solicitudes.filter(s => aceptadaSop(s) && !s.aprobacionSoporte && !faltaParaAprobar(s).length);

function cajaAprobarSop(s) {
  const a = s.aprobacionSoporte;
  if (a) return `<div class="info">✅ Aprobado por Soporte · ${fechaHora(a.at)} · ${esc(a.usuarioNombre)}</div>`;
  if (!aceptadaSop(s)) return '';
  const falta = faltaParaAprobar(s);
  return `<div class="apr-sop"><button class="btn full" data-aprsop="${s.id}" ${falta.length ? 'disabled' : ''}>✔ Aprobar servicio (Soporte)</button>
    ${falta.length ? `<span class="muted">Falta: ${falta.join(', ')}.</span>` : ''}</div>`;
}
function tablaAprobadasSop() {
  const lista = db.solicitudes.filter(s => s.aprobacionSoporte && activa(s)).sort((a, b) => b.aprobacionSoporte.at - a.aprobacionSoporte.at).slice(0, 60);
  const puedeQuitar = ['admin', 'sop_coord'].includes(sesionActual().rol);
  return `<div class="card"><div class="tw"><table><thead><tr><th>N.º</th><th>Cliente</th><th>Subcliente</th><th>Ciudad</th><th>Servicio</th><th>Para cuándo</th><th>Personal</th><th>Seguimientos</th><th>Aprobó</th><th></th></tr></thead><tbody>
    ${lista.map(s => `<tr><td><b>${s.id}</b></td><td>${esc(clienteSop(s))}</td><td>${esc(s.cliente)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}</td><td>${esc(s.fechaServicio)} ${esc(s.horaServicio)}</td>
      <td>${(s.personal || []).map(p => `${esc(p.nombre)}${pagoDe(s.id, p.uid) != null ? ' · ' + cop(pagoDe(s.id, p.uid)) : ''}${p.selfie ? ` <button class="btn sec" data-selfie="${esc(p.selfie.ruta)}" data-t="${esc(p.nombre)}">foto</button>` : ''}`).join('<br>')}</td>
      <td>${seguimientosDe(s).map(g => `<span class="muted">${fechaHora(g.at)}</span> ${esc(g.nota || 'Seguimiento registrado')}`).join('<br>')}</td>
      <td>${esc(s.aprobacionSoporte.usuarioNombre)}<br><span class="muted">${fechaHora(s.aprobacionSoporte.at)}</span></td>
      <td>${puedeQuitar && (s.externo || !s.confirmacion) ? `<button class="btn sec" data-quitar="${s.id}">Quitar aprobación</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="10" class="muted">Aún no hay órdenes de servicio aprobadas.</td></tr>'}</tbody></table></div></div>`;
}
// Para Soporte el cliente es Integra, Orion u otra empresa; el cliente de ellos (p. ej. Davita) es el subcliente
const clienteSop = s => s.compania || 'SIN COMPAÑÍA';
let dsSop = { cliente: '', desde: '', hasta: '', tarifas: true };
const listaDocSop = () => db.solicitudes.filter(s => s.aprobacionSoporte && clienteSop(s) === dsSop.cliente && s.fechaServicio
  && (!dsSop.desde || s.fechaServicio >= dsSop.desde) && (!dsSop.hasta || s.fechaServicio <= dsSop.hasta))
  .sort((x, y) => (x.fechaServicio + x.horaServicio).localeCompare(y.fechaServicio + y.horaServicio));
function cajaDocSop() {
  const clientes = [...new Set(db.solicitudes.filter(s => s.aprobacionSoporte).map(clienteSop))].sort((a, b) => a.localeCompare(b, 'es'));
  const n = dsSop.cliente ? listaDocSop().length : 0;
  return `<div class="card" style="margin-bottom:16px"><h2>Documento para el cliente</h2>
    <div class="filters" style="max-width:900px">
      <div style="grid-column:span 2"><label>Cliente *</label><select id="ds-cli">${opts(clientes, dsSop.cliente, clientes.length ? 'Selecciona el cliente…' : 'Aún no hay órdenes aprobadas')}</select></div>
      <div><label>Servicio desde</label><input type="date" id="ds-desde" value="${dsSop.desde}"></div>
      <div><label>Servicio hasta</label><input type="date" id="ds-hasta" value="${dsSop.hasta}"></div>
    </div>
    ${V(`<label style="display:flex;gap:8px;align-items:center;font-weight:600;margin:0 0 12px"><input type="checkbox" id="ds-tar" style="width:auto" ${dsSop.tarifas ? 'checked' : ''}> Incluir tarifas y totales en el documento</label>`)}
    <button class="btn" id="ds-gen" ${n ? '' : 'disabled'}>Ver documento (descargar PDF o imprimir)${dsSop.cliente ? ` · ${n} orden(es)` : ''}</button></div>`;
}
function enlazarDocSop() {
  for (const [id, k] of [['ds-cli', 'cliente'], ['ds-desde', 'desde'], ['ds-hasta', 'hasta']]) $('#' + id).onchange = e => { dsSop[k] = e.target.value; vOrdenes(); };
  if ($('#ds-tar')) $('#ds-tar').onchange = e => { dsSop.tarifas = e.target.checked; };
  $('#ds-gen').onclick = () => abrirDocSol(listaDocSop(), dsSop, true);
}
function vOrdenes() {
  if (!esOpsSop()) { vista = 'nueva'; return vNueva(); }
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Órdenes de servicio</h1>
    <p class="muted" style="margin:0 0 14px">Servicios ya aprobados por Soporte Operativo, con su personal, fotos y seguimientos.</p>${cajaDocSop()}${tablaAprobadasSop()}`;
  enlazarImagenes(); enlazarAprobarSop(); enlazarDocSop();
}
async function aprobarSop(id, aprobar) {
  if (!confirm(aprobar ? `¿Aprobar el servicio ${id} por Soporte Operativo?` : `¿Quitar la aprobación de Soporte del servicio ${id}?`)) return;
  const err = await intentar(async () => {
    const r = await sb.rpc('soporte_aprobar', { p_id: id, p_aprobar: aprobar });
    if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 15 (aprobación de Soporte).';
    revisar(r); await sincronizar().catch(() => {});
  });
  if (err) return toast(err);
  toast(aprobar ? `Servicio ${id} aprobado por Soporte` : 'Aprobación retirada'); pintarApp();
}
function enlazarAprobarSop() {
  document.querySelectorAll('[data-aprsop]').forEach(b => b.onclick = () => aprobarSop(b.dataset.aprsop, true));
  document.querySelectorAll('[data-quitar]').forEach(b => b.onclick = () => aprobarSop(b.dataset.quitar, false));
}
