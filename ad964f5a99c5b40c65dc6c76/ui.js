// Mejoras de presentación: inicio «Hoy», avance de cada servicio y listas con buscador, filtros y detalle.

// ---------- Avance ----------
function pasos(s) {
  if (s.anulacion) return '';
  const sop = !!s.soporte;
  const lista = sop ? [['Aceptado', habilitada(s)], ['Personal', personalCompleto(s)], ['Foto', personalCompleto(s) && s.personal.every(p => estadoRev(p.selfie) === 'APROBADA')], ['Soporte', !!s.aprobacionSoporte], ['Cerrado', !!s.confirmacion]]
    : [['Solicitado', true], ['Confirmado', !!s.confirmacion]];
  if (!s.externo) lista.push(['Aprobado', !!s.aprobacion]);
  return barraPasos(lista);
}
const barraPasos = lista => `<div class="pasos" title="${lista.map(([n, ok]) => (ok ? '✓ ' : '○ ') + n).join('  ')}">${lista.map(([n, ok]) => `<span class="${ok ? 'si' : ''}"><i></i>${n}</span>`).join('')}</div>`;

// ---------- Inicio ----------
function vInicio() {
  const u = sesionActual(), hoy = fechaISO(Date.now());
  const sols = esSop() || u.rol === 'admin' ? db.solicitudes : solicitudesVisibles();
  const propias = solicitudesVisibles();
  const tarjetas = [];
  const t = (vistaDestino, titulo, n, nota, tono) => tarjetas.push({ vistaDestino, titulo, n, nota, tono });
  if (puedeConfirmar()) {
    t('conf', 'Por confirmar', propias.filter(s => !s.confirmacion && activa(s) && porConfirmar(s)).length, 'Listos para confirmar');
    t('camb', 'Respuestas de Soporte', cambiosMios().length + cambiosServicioMios().length, 'Cambios que esperan tu respuesta', 'aviso');
  }
  if (puedeAprobar()) t('aprob', 'Por aprobar', propias.filter(s => s.confirmacion && !s.aprobacion && activa(s)).length, 'Confirmados sin aprobar');
  if (esOpsSop()) {
    t('sop', 'Por responder', db.solicitudes.filter(enSoporte).length, 'Solicitudes esperando a Soporte', 'aviso');
    t('asig', 'Sin personal', db.solicitudes.filter(faltaAsignar).length, 'Órdenes por asignar', 'aviso');
    t('seg', 'Alertas', alertasSop().length, 'Seguimientos pendientes', 'alerta');
    t('seg', 'Sin foto hoy', db.solicitudes.filter(s => aceptadaSop(s) && !s.confirmacion && s.fechaServicio <= hoy && personalCompleto(s) && s.personal.some(p => !p.selfie || estadoRev(p.selfie) === 'RECHAZADA')).length, 'Falta la foto o fue rechazada', 'alerta');
    t('seg', 'Fotos por aprobar', fotosPendientes().length, 'Enviadas por el personal', 'aviso');
    t('seg', 'Listos para aprobar', listasSop().length, 'Aprobación de Soporte', 'activo');
    t('ext', 'Otros clientes', db.solicitudes.filter(s => s.externo && !s.confirmacion && activa(s)).length, 'Servicios sin cerrar');
  }
  const orden = (a, b) => (a.fechaServicio + a.horaServicio).localeCompare(b.fechaServicio + b.horaServicio);
  const vivos = sols.filter(s => activa(s) && s.fechaServicio);
  let dia = vivos.filter(s => s.fechaServicio === hoy).sort(orden), titulo = 'Servicios de hoy';
  if (!dia.length) { dia = vivos.filter(s => s.fechaServicio > hoy).sort(orden).slice(0, 6); titulo = 'Hoy no hay servicios · próximos'; }
  const nombre = String(u.nombre || '').split(' ')[0];
  $('#main').innerHTML = `<div class="hola"><h1>Hola, ${esc(nombre)}</h1><p class="muted">${new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
    <div class="kpis">${tarjetas.map(k => `<button class="kpi ${k.n ? k.tono || 'activo' : 'cero'}" data-ir="${k.vistaDestino}"><b>${k.n}</b><span>${k.titulo}</span><small>${k.nota}</small></button>`).join('')}</div>
    <div class="card"><h2>${titulo}</h2>
    ${dia.map(s => `<div class="agenda"><div class="hora">${esc(s.horaServicio || '—')}<small>${s.fechaServicio === hoy ? '' : esc(s.fechaServicio.slice(8) + '/' + s.fechaServicio.slice(5, 7))}</small></div>
      <div class="que"><b>${esc(s.servicio)}</b><span class="muted">${s.id} · ${s.compania ? esc(s.compania) + ' · ' : ''}${esc(s.cliente)} · ${esc(s.ciudad)} · ${s.numAux} aux.</span>${pasos(s)}</div></div>`).join('')
      || '<div class="vacio">🗓️<p>No hay servicios programados.</p></div>'}</div>`;
  document.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => irA(b.dataset.ir));
}

// ---------- Listas ----------
// Columnas que se ven de una; las demás aparecen al tocar la fila
const PRINCIPALES = {
  lista: ['N.º', 'Estado', 'Cliente', 'Tipo de servicio', 'Aux.', 'Servicio para', 'Total pedido', 'Confirmación', 'Acciones'],
  ext: ['N.º', 'Estado', 'Empresa', 'Cliente', 'Tipo de servicio', 'Para cuándo', 'Aux.', 'Cierre', 'Acciones']
};
const CON_BUSCADOR = ['lista', 'ext', 'sop', 'pers', 'ordenes', 'empresas', 'camb', 'usuarios', 'accesos'];
const memoria = {};   // lo escrito, el filtro y las filas abiertas sobreviven a la actualización automática

function mejorarTabla(tabla) {
  tabla.dataset.ok = '1';
  const cab = [...tabla.querySelectorAll('thead th')].map(th => th.textContent.trim());
  const filas = [...tabla.querySelectorAll('tbody tr')].filter(tr => !tr.querySelector('td[colspan]'));
  tabla.classList.add('lista-v');
  filas.forEach(tr => [...tr.children].forEach((td, i) => td.dataset.col = cab[i] || ''));
  if (tabla.closest('#e-res,#p-res,#m-res')) return;   // vistas previas de carga: se ven completas
  const caja = tabla.closest('.tw'), k = vista + ':' + cab.join('|').slice(0, 60);
  const m = memoria[k] ||= { q: '', estado: '', abiertas: new Set() };

  const principales = PRINCIPALES[vista];
  if (principales) filas.forEach(tr => {
    const ocultas = [...tr.children].filter(td => !principales.includes(td.dataset.col));
    if (!ocultas.length) return;
    ocultas.forEach(td => { td.classList.add('extra'); tabla.querySelectorAll('thead th')[td.cellIndex].classList.add('extra'); });
    const id = tr.children[0].textContent.trim();
    const det = document.createElement('tr'); det.className = 'detalle';
    det.innerHTML = `<td colspan="${cab.length}"><dl>${ocultas.map(td => `<div><dt>${esc(td.dataset.col)}</dt><dd>${td.innerHTML}</dd></div>`).join('')}</dl></td>`;
    const abrir = si => { det.hidden = !si; tr.classList.toggle('abierta', si); };
    tr.classList.add('plegable'); tr.after(det); abrir(m.abiertas.has(id));
    tr.onclick = e => { if (e.target.closest('button,a,input,select,textarea,label')) return; const si = det.hidden; si ? m.abiertas.add(id) : m.abiertas.delete(id); abrir(si); };
  });

  if (!CON_BUSCADOR.includes(vista) || !filas.length) return;
  const iEst = cab.indexOf('Estado');
  const estadoFila = tr => iEst < 0 ? '' : (tr.children[iEst].querySelector('.pill') || tr.children[iEst]).textContent.trim();
  const estados = [...new Set(filas.map(estadoFila).filter(Boolean))];
  if (!estados.includes(m.estado)) m.estado = '';
  const barra = document.createElement('div'); barra.className = 'herr';
  barra.innerHTML = `<input type="search" placeholder="Buscar…" aria-label="Buscar en la lista" value="${esc(m.q)}">
    ${estados.length > 1 ? `<div class="filtros">${['', ...estados].map(e => `<button type="button" data-e="${esc(e)}">${e ? esc(e) : 'Todos'} <em>${e ? filas.filter(tr => estadoFila(tr) === e).length : filas.length}</em></button>`).join('')}</div>` : ''}
    <div class="nada vacio" hidden>🔍<p>Nada coincide con la búsqueda.</p></div>`;
  caja.before(barra);
  const filtrar = () => {
    const q = sinAcento(m.q);
    let n = 0;
    filas.forEach(tr => {
      const ver = (!m.estado || estadoFila(tr) === m.estado) && (!q || sinAcento([...tr.children].map(td => td.querySelector('select,input')?.value ?? td.textContent).join(' ')).includes(q));
      tr.hidden = !ver; if (ver) n++;
      const det = tr.nextElementSibling;
      if (det?.classList.contains('detalle')) det.hidden = !ver || !tr.classList.contains('abierta');
    });
    barra.querySelector('.nada').hidden = n > 0;
    barra.querySelectorAll('[data-e]').forEach(b => b.classList.toggle('on', b.dataset.e === m.estado));
  };
  barra.querySelector('input').oninput = e => { m.q = e.target.value; filtrar(); };
  barra.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { m.estado = b.dataset.e; filtrar(); });
  filtrar();
}
new MutationObserver(() => document.querySelectorAll('.main .tw > table:not([data-ok])').forEach(mejorarTabla))
  .observe(document.getElementById('root'), { childList: true, subtree: true });
