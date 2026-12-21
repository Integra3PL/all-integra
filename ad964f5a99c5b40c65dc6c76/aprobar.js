// Aprobación del servicio por Soporte Operativo. Es independiente de la aprobación de Integra u Orion.
// Requiere: personal completo, todas las fotos aprobadas y al menos un seguimiento.
function faltaParaAprobar(s) {
  const falta = [];
  if (!personalCompleto(s)) falta.push('asignar todo el personal');
  if (!(s.personal || []).length || (s.personal || []).some(p => estadoRev(p.selfie) !== 'APROBADA')) falta.push('aprobar las fotos');
  if (faltaSeguimiento(s)) falta.push('registrar un seguimiento');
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
  return `<div class="card"><div class="tw"><table><thead><tr><th>N.º</th><th>Cliente</th><th>Ciudad</th><th>Servicio</th><th>Para cuándo</th><th>Personal</th><th>Seguimientos</th><th>Aprobó</th><th></th></tr></thead><tbody>
    ${lista.map(s => `<tr><td><b>${s.id}</b></td><td>${esc(s.cliente)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}</td><td>${esc(s.fechaServicio)} ${esc(s.horaServicio)}</td>
      <td>${(s.personal || []).map(p => `${esc(p.nombre)}${p.selfie ? ` <button class="btn sec" data-selfie="${esc(p.selfie.ruta)}" data-t="${esc(p.nombre)}">foto</button>` : ''}`).join('<br>')}</td>
      <td>${seguimientosDe(s).map(g => `<span class="muted">${fechaHora(g.at)}</span> ${esc(g.nota || 'Seguimiento registrado')}`).join('<br>')}</td>
      <td>${esc(s.aprobacionSoporte.usuarioNombre)}<br><span class="muted">${fechaHora(s.aprobacionSoporte.at)}</span></td>
      <td>${puedeQuitar && (s.externo || !s.confirmacion) ? `<button class="btn sec" data-quitar="${s.id}">Quitar aprobación</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">Aún no hay órdenes de servicio aprobadas.</td></tr>'}</tbody></table></div></div>`;
}
function vOrdenes() {
  if (!esOpsSop()) { vista = 'nueva'; return vNueva(); }
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Órdenes de servicio</h1>
    <p class="muted" style="margin:0 0 14px">Servicios ya aprobados por Soporte Operativo, con su personal, fotos y seguimientos.</p>${tablaAprobadasSop()}`;
  enlazarImagenes(); enlazarAprobarSop();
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
