// Indicadores de Soporte Operativo: reportes por fecha del servicio, compañía, cliente, tipo de servicio y ciudad.
// Se calculan con los datos que cada rol ya tiene. Venta y margen: administrador y Gerente. Costo: además Operaciones.
const ind = { desde: '', hasta: '', compania: '', cliente: '', servicio: '', ciudad: '', medida: 'aux', por: 'cliente', iniciado: false, doc: '' };   // doc: pestaña de documento abierta
const veVenta = () => ['admin', 'sop_coord'].includes(sesionActual().rol);
const veCosto = () => ['admin', 'sop_coord', 'sop_ops'].includes(sesionActual().rol);
const baseInd = () => db.solicitudes.filter(s => s.proveedor === 'SOPORTE OPERATIVO');

// Costo del personal de una orden; null si no hay personas asignadas o a alguna le falta el valor
function costoOrden(s) {
  const ps = (s.personal || []).filter(p => p.uid);
  if (!ps.length || ps.length !== (s.personal || []).length) return null;
  const v = ps.map(p => pagoDe(s.id, p.uid));
  return v.some(x => x == null) ? null : v.reduce((t, x) => t + Number(x), 0);
}
function medir(lista) {
  const r = { serv: 0, aux: 0, anul: 0, conf: 0, pedConf: 0, llegaron: 0, tarde: 0, venta: 0, sinTarifa: 0, costo: 0, sinCosto: 0, margen: 0, ventaMargen: 0, conMargen: 0 };
  for (const s of lista) {
    if (s.anulacion) { r.anul++; continue; }
    r.serv++; r.aux += Number(s.numAux) || 0;
    const c = s.confirmacion;
    if (c) { r.conf++; r.pedConf += Number(s.numAux) || 0; r.llegaron += Number(c.llegaron) || 0; if (c.descuento?.tipo === 'TARDE') r.tarde++; }
    const hayValor = s.tarifa != null || c?.totalConfirmado != null, v = hayValor ? Number(valorSol(s)) || 0 : 0, k = costoOrden(s);
    if (hayValor) r.venta += v; else r.sinTarifa++;
    if (k != null) r.costo += k; else r.sinCosto++;
    if (hayValor && k != null) { r.margen += v - k; r.ventaMargen += v; r.conMargen++; }   // el margen solo con venta y costo completos
  }
  r.cumpl = r.pedConf ? r.llegaron / r.pedConf * 100 : null;
  r.pct = r.ventaMargen ? r.margen / r.ventaMargen * 100 : null;
  return r;
}
const pctInd = v => v == null ? '—' : v.toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' %';
const numInd = v => Number(v).toLocaleString('es-CO');
const cortoInd = v => { const a = Math.abs(v); return a >= 1e6 ? (v / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' M' : a >= 1e4 ? Math.round(v / 1e3).toLocaleString('es-CO') + ' mil' : numInd(v); };
const medidas = () => [['aux', 'Auxiliares'], ['serv', 'Servicios'], ...(veVenta() ? [['venta', 'Venta']] : []), ...(veCosto() ? [['costo', 'Costo personal']] : []), ...(veVenta() && veCosto() ? [['margen', 'Margen']] : [])];
const esPlata = m => ['venta', 'costo', 'margen'].includes(m);
const valorInd = (v, m) => esPlata(m) ? cop(v) : numInd(v);

// ---------- Filtros y periodos ----------
const isoInd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const fechaInd = f => { const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d); };
const RAPIDOS = [['mes', 'Este mes'], ['ant', 'Mes anterior'], ['90', 'Últimos 90 días'], ['anio', 'Este año'], ['todo', 'Todo']];
function rango(k) {
  const h = new Date(), y = h.getFullYear(), m = h.getMonth();
  if (k === 'mes') return [isoInd(new Date(y, m, 1)), isoInd(new Date(y, m + 1, 0))];
  if (k === 'ant') return [isoInd(new Date(y, m - 1, 1)), isoInd(new Date(y, m, 0))];
  if (k === '90') return [isoInd(new Date(y, m, h.getDate() - 89)), isoInd(h)];
  if (k === 'anio') return [y + '-01-01', y + '-12-31'];
  return ['', ''];
}
// Periodo anterior: los mismos meses completos, o la misma cantidad de días justo antes
function periodoAnterior() {
  if (!ind.desde || !ind.hasta || ind.desde > ind.hasta) return null;
  const a = fechaInd(ind.desde), b = fechaInd(ind.hasta);
  const sig = new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1);
  if (a.getDate() === 1 && sig.getDate() === 1) {
    const n = (sig.getFullYear() - a.getFullYear()) * 12 + sig.getMonth() - a.getMonth();
    return [isoInd(new Date(a.getFullYear(), a.getMonth() - n, 1)), isoInd(new Date(a.getFullYear(), a.getMonth(), 0))];
  }
  const dias = Math.round((b - a) / 864e5) + 1;
  return [isoInd(new Date(a.getFullYear(), a.getMonth(), a.getDate() - dias)), isoInd(new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1))];
}
const CAMPOS_IND = [['compania', 'Compañía'], ['cliente', 'Cliente'], ['servicio', 'Tipo de servicio'], ['ciudad', 'Ciudad']];
const filtrarInd = (desde, hasta) => baseInd().filter(s => (!desde || s.fechaServicio >= desde) && (!hasta || s.fechaServicio <= hasta)
  && CAMPOS_IND.every(([k]) => !ind[k] || s[k] === ind[k]));

// ---------- Agrupaciones ----------
const GRUPOS = () => [['cliente', 'Cliente'], ['servicio', 'Tipo de servicio'], ['ciudad', 'Ciudad'], ['compania', 'Compañía'], ...(veCosto() ? [['persona', 'Persona']] : [])];
function agrupar(lista, por) {
  const g = new Map();
  for (const s of lista) { const k = s[por] || '(sin dato)'; if (!g.has(k)) g.set(k, []); g.get(k).push(s); }
  return [...g].map(([nombre, l]) => ({ nombre, ...medir(l) }));
}
function porPersona(lista) {
  const g = new Map();
  for (const s of lista) {
    if (s.anulacion) continue;
    for (const p of s.personal || []) {
      const k = p.uid || p.cedula || p.nombre;
      const x = g.get(k) || { nombre: p.nombre, cedula: p.cedula || '', serv: 0, pago: 0, sinValor: 0 };
      const v = p.uid ? pagoDe(s.id, p.uid) : null;
      x.serv++; if (v == null) x.sinValor++; else x.pago += Number(v);
      g.set(k, x);
    }
  }
  return [...g.values()].sort((a, b) => b.serv - a.serv || b.pago - a.pago);
}
// Columnas de las tablas y del Excel: [título, campo, formato]
const columnas = () => [['Servicios', 'serv', numInd], ['Auxiliares', 'aux', numInd], ['Cumplimiento', 'cumpl', pctInd], ['Anulados', 'anul', numInd], ['Llegadas tarde', 'tarde', numInd],
  ...(veVenta() ? [['Venta', 'venta', cop]] : []), ...(veCosto() ? [['Costo personal', 'costo', cop]] : []), ...(veVenta() && veCosto() ? [['Margen', 'margen', cop], ['% margen', 'pct', pctInd]] : [])];

// ---------- Pantalla ----------
// Arriba van los reportes y, al lado, los mismos documentos de la opción «Documentos»
const pestanasInd = () => `<div class="filtros" style="margin-bottom:14px">${[['', 'Reportes'], ...TABS_DC()].map(([k, n]) => `<button type="button" data-doc="${k}" class="${ind.doc === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
const enlazarPestanasInd = () => document.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => { ind.doc = b.dataset.doc; dc.previa = null; vIndica(); });
function vIndica() {
  if (!esOpsSop()) { vista = primeraVista(); return pintarApp(); }
  if (ind.doc && !TABS_DC().some(t => t[0] === ind.doc)) ind.doc = '';
  if (ind.doc) {
    $('#main').innerHTML = `<h1 style="margin:0 0 10px">Indicadores</h1>${pestanasInd()}<div id="dc"></div>`;
    enlazarPestanasInd();
    return pintarDoc(ind.doc);
  }
  if (!ind.iniciado) { [ind.desde, ind.hasta] = rango('mes'); ind.iniciado = true; }
  if (!medidas().some(m => m[0] === ind.medida)) ind.medida = 'aux';
  if (!GRUPOS().some(g => g[0] === ind.por)) ind.por = 'cliente';
  const base = baseInd(), lista = filtrarInd(ind.desde, ind.hasta), t = medir(lista);
  const ant = periodoAnterior(), tAnt = ant ? medir(filtrarInd(ant[0], ant[1])) : null;
  const delta = (k, fmt, puntos) => {
    if (!tAnt || (!tAnt.serv && !tAnt.anul) || t[k] == null || tAnt[k] == null) return '';
    const d = t[k] - tAnt[k];
    if (!d) return 'Igual que el periodo anterior';
    const cuanto = puntos ? Math.abs(d).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' puntos' : tAnt[k] ? pctInd(Math.abs(d / tAnt[k] * 100)) : fmt(Math.abs(d));
    return `${d > 0 ? '▲' : '▼'} ${cuanto} vs. anterior`;
  };
  const kpi = (titulo, valor, nota, extra = '') => `<div class="ik"><span>${titulo}</span><b>${valor}</b>${nota ? `<small>${nota}</small>` : ''}${extra ? `<small>${extra}</small>` : ''}</div>`;
  const opciones = k => [...new Set([...base.map(s => s[k]).filter(Boolean), ...(ind[k] ? [ind[k]] : [])])].sort((a, b) => a.localeCompare(b, 'es'));
  const activo = RAPIDOS.find(([k]) => rango(k).join() === [ind.desde, ind.hasta].join())?.[0];
  $('#main').innerHTML = `<h1 style="margin:0 0 10px">Indicadores</h1>${pestanasInd()}
    <p class="muted" style="margin:0 0 12px">Se filtra por la <b>fecha del servicio</b>. Los anulados y rechazados se cuentan aparte y no suman.</p>
    <div class="card" style="margin-bottom:14px"><div class="filtros" style="margin-bottom:10px">${RAPIDOS.map(([k, n]) => `<button type="button" data-rango="${k}" class="${activo === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="ind-f"><div><label>Desde</label><input type="date" data-f="desde" value="${ind.desde}"></div><div><label>Hasta</label><input type="date" data-f="hasta" value="${ind.hasta}"></div>
      ${CAMPOS_IND.map(([k, n]) => `<div><label>${n}</label><select data-f="${k}">${opts(opciones(k), ind[k], 'Todos')}</select></div>`).join('')}</div>
      <div class="bar" style="justify-content:flex-start;margin-top:10px"><button type="button" class="btn sec" id="i-limpiar">Quitar filtros</button><button type="button" class="btn" id="i-xls" ${lista.length ? '' : 'disabled'}>Descargar Excel</button></div></div>
    <div class="iks">
      ${kpi('Servicios', numInd(t.serv), delta('serv', numInd))}
      ${kpi('Auxiliares solicitados', numInd(t.aux), delta('aux', numInd))}
      ${kpi('Cumplimiento de personal', pctInd(t.cumpl), t.pedConf ? `Llegaron ${numInd(t.llegaron)} de ${numInd(t.pedConf)} confirmados` : 'Aún no hay confirmados', delta('cumpl', pctInd, true))}
      ${kpi('Sin confirmar', numInd(t.serv - t.conf), `${numInd(t.conf)} confirmados`)}
      ${kpi('Anulados o rechazados', numInd(t.anul), t.serv + t.anul ? pctInd(t.anul / (t.serv + t.anul) * 100) + ' de las solicitudes' : '')}
      ${kpi('Con llegada tarde', numInd(t.tarde), t.conf ? pctInd(t.tarde / t.conf * 100) + ' de los confirmados' : '')}
      ${veVenta() ? kpi('Venta (sin IVA)', cop(t.venta), delta('venta', cop), t.sinTarifa ? `${t.sinTarifa} sin tarifa todavía` : '') : ''}
      ${veCosto() ? kpi('Costo del personal', cop(t.costo), delta('costo', cop), t.sinCosto ? `${t.sinCosto} sin costo completo` : '') : ''}
      ${veVenta() && veCosto() ? kpi('Margen', cop(t.conMargen ? t.margen : null), t.pct != null ? pctInd(t.pct) + ' sobre la venta' : '', `Sobre ${t.conMargen} de ${t.serv} servicios con venta y costo`) : ''}
    </div>
    ${lista.length ? `<div class="card ind-ver" style="margin-bottom:14px"><label>Qué medir en las gráficas</label><div class="filtros">${medidas().map(([k, n]) => `<button type="button" data-m="${k}" class="${ind.medida === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="card" style="margin-bottom:14px">${graficaTiempo(lista)}</div>
    <div class="card"><div class="filtros" style="margin-bottom:12px">${GRUPOS().map(([k, n]) => `<button type="button" data-por="${k}" class="${ind.por === k ? 'on' : ''}">${n}</button>`).join('')}</div>${ranking(lista)}</div>`
    : '<div class="card"><p class="muted" style="margin:0">No hay servicios con esos filtros.</p></div>'}`;
  enlazarPestanasInd();
  document.querySelectorAll('[data-rango]').forEach(b => b.onclick = () => { [ind.desde, ind.hasta] = rango(b.dataset.rango); vIndica(); });
  document.querySelectorAll('[data-f]').forEach(x => x.onchange = () => { ind[x.dataset.f] = x.value; vIndica(); });
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { ind.medida = b.dataset.m; vIndica(); });
  document.querySelectorAll('[data-por]').forEach(b => b.onclick = () => { ind.por = b.dataset.por; vIndica(); });
  $('#i-limpiar').onclick = () => { CAMPOS_IND.forEach(([k]) => ind[k] = ''); [ind.desde, ind.hasta] = rango('mes'); vIndica(); };
  $('#i-xls').onclick = () => excelInd(lista);
  const nota = $('#i-nota');
  document.querySelectorAll('[data-tip]').forEach(c => c.onclick = c.onmouseenter = c.onfocus = () => nota.textContent = c.dataset.tip);
}

// Evolución: por día hasta dos meses; si el periodo es más largo, por mes
function graficaTiempo(lista) {
  const fechas = lista.map(s => s.fechaServicio).filter(Boolean).sort();
  if (!fechas.length) return '';
  const desde = ind.desde || fechas[0], hasta = ind.hasta || fechas[fechas.length - 1];
  const porDia = (fechaInd(hasta) - fechaInd(desde)) / 864e5 <= 62, largo = porDia ? 10 : 7;
  const claves = [];
  for (let d = fechaInd(porDia ? desde : desde.slice(0, 7) + '-01'); isoInd(d) <= hasta && claves.length < 400; porDia ? d.setDate(d.getDate() + 1) : d.setMonth(d.getMonth() + 1)) claves.push(isoInd(d).slice(0, largo));
  const datos = claves.map(k => ({ k, v: medir(lista.filter(s => String(s.fechaServicio).slice(0, largo) === k))[ind.medida] }));
  const max = Math.max(0, ...datos.map(d => d.v)), min = Math.min(0, ...datos.map(d => d.v)), tramo = max - min || 1;
  const cero = -min / tramo * 100;
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const eti = k => porDia ? `${k.slice(8)}/${k.slice(5, 7)}` : `${MES[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`;
  const cada = Math.ceil(datos.length / 8), nombre = medidas().find(m => m[0] === ind.medida)[1];
  return `<h2 style="margin:0 0 2px">${nombre} por ${porDia ? 'día' : 'mes'}</h2>
    <p class="muted" id="i-nota" style="margin:0 0 8px;min-height:1.4em" aria-live="polite">Toca o pasa el cursor por una barra para ver su valor.</p>
    <div class="ig"><div class="ig-y"><span>${cortoInd(max)}</span>${min < 0 ? `<span>${cortoInd(min)}</span>` : '<span>0</span>'}</div>
    <div class="ig-b"><i class="ig-cero" style="bottom:${cero}%"></i>${datos.map(d => `<button type="button" class="ig-c" data-tip="${esc(eti(d.k))}: ${esc(valorInd(d.v, ind.medida))}" aria-label="${esc(eti(d.k))}: ${esc(valorInd(d.v, ind.medida))}">
      ${d.v ? `<i class="${d.v < 0 ? 'neg' : ''}" style="bottom:${d.v < 0 ? cero - Math.abs(d.v) / tramo * 100 : cero}%;height:${Math.abs(d.v) / tramo * 100}%"></i>` : ''}</button>`).join('')}</div>
    <div></div><div class="ig-x">${datos.map((d, i) => `<span>${i % cada ? '' : eti(d.k)}</span>`).join('')}</div></div>`;
}

function ranking(lista) {
  const titulo = GRUPOS().find(g => g[0] === ind.por)[1];
  if (ind.por === 'persona') {
    const p = porPersona(lista), max = Math.max(1, ...p.map(x => x.serv));
    if (!p.length) return '<p class="muted" style="margin:0">No hay personal asignado en estos servicios.</p>';
    return `<h2 style="margin:0 0 8px">Servicios por persona</h2>${barras(p.slice(0, 12).map(x => ({ nombre: x.nombre, v: x.serv, txt: numInd(x.serv) })), max)}
      <div class="tw" style="margin-top:14px"><table><thead><tr><th>Persona</th><th>Cédula</th><th class="num">Servicios</th><th class="num">Pago</th><th class="num">Sin valor</th></tr></thead><tbody>
      ${p.map(x => `<tr><td>${esc(x.nombre)}</td><td>${esc(x.cedula)}</td><td class="num">${numInd(x.serv)}</td><td class="num">${cop(x.pago)}</td><td class="num">${x.sinValor}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const m = ind.medida, g = agrupar(lista, ind.por).sort((a, b) => b[m] - a[m] || b.aux - a.aux);
  const total = g.reduce((s, x) => s + x[m], 0), max = Math.max(1, ...g.map(x => Math.abs(x[m])));
  const top = g.slice(0, 12).map(x => ({ nombre: x.nombre, v: x[m], txt: valorInd(x[m], m) + (m !== 'margen' && total > 0 ? ` · ${pctInd(x[m] / total * 100)}` : '') }));
  const cols = columnas();
  return `<h2 style="margin:0 0 8px">${medidas().find(x => x[0] === m)[1]} por ${titulo.toLowerCase()}</h2>${barras(top, max)}
    ${g.length > 12 ? `<p class="muted">La gráfica muestra los 12 primeros de ${g.length}; la tabla los trae todos.</p>` : ''}
    <div class="tw" style="margin-top:14px"><table><thead><tr><th>${titulo}</th>${cols.map(c => `<th class="num">${c[0]}</th>`).join('')}</tr></thead><tbody>
    ${g.map(x => `<tr><td>${esc(x.nombre)}</td>${cols.map(c => `<td class="num">${c[2](x[c[1]])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const barras = (filas, max) => `<div class="ib">${filas.map(f => `<div class="ib-f" title="${esc(f.nombre)}: ${esc(f.txt)}"><span class="ib-n">${esc(f.nombre)}</span><span class="ib-t"><i class="${f.v < 0 ? 'neg' : ''}" style="width:${Math.abs(f.v) / max * 100}%"></i></span><span class="ib-v">${esc(f.txt)}</span></div>`).join('')}</div>`;

function excelInd(lista) {
  const wb = XLSX.utils.book_new(), cols = columnas();
  const hoja = (nombre, cab, filas) => { const ws = XLSX.utils.aoa_to_sheet([cab, ...filas]); ws['!cols'] = cab.map(c => ({ wch: Math.max(14, c.length + 2) })); XLSX.utils.book_append_sheet(wb, ws, nombre); };
  const celda = v => v == null ? '' : typeof v === 'number' ? Math.round(v * 10) / 10 : v;
  const t = medir(lista);
  hoja('Resumen', ['Dato', 'Valor'], [['Desde', ind.desde || 'Sin límite'], ['Hasta', ind.hasta || 'Sin límite'], ...CAMPOS_IND.map(([k, n]) => [n, ind[k] || 'Todos']), ...cols.map(c => [c[0], celda(t[c[1]])])]);
  GRUPOS().filter(g => g[0] !== 'persona').forEach(([k, n]) => hoja('Por ' + n.toLowerCase(), [n, ...cols.map(c => c[0])], agrupar(lista, k).sort((a, b) => b.aux - a.aux).map(x => [x.nombre, ...cols.map(c => celda(x[c[1]]))])));
  if (veCosto()) hoja('Por persona', ['Persona', 'Cédula', 'Servicios', 'Pago', 'Sin valor'], porPersona(lista).map(x => [x.nombre, x.cedula, x.serv, x.pago, x.sinValor]));
  hoja('Detalle', ['N.º', 'Fecha del servicio', 'Hora', 'Estado', 'Compañía', 'Cliente', 'Ciudad', 'Tipo de servicio', 'Auxiliares', 'Llegaron', ...(veVenta() ? ['Venta'] : []), ...(veCosto() ? ['Costo personal'] : [])],
    lista.slice().sort((a, b) => (a.fechaServicio + a.horaServicio).localeCompare(b.fechaServicio + b.horaServicio)).map(s => [s.id, s.fechaServicio, s.horaServicio, estadoDe(s), s.compania || '', s.cliente, s.ciudad, s.servicio, Number(s.numAux), s.confirmacion ? Number(s.confirmacion.llegaron) : '',
      ...(veVenta() ? [!s.anulacion && (s.tarifa != null || s.confirmacion?.totalConfirmado != null) ? valorSol(s) : ''] : []), ...(veCosto() ? [s.anulacion ? '' : celda(costoOrden(s))] : [])]));
  XLSX.writeFile(wb, `Indicadores ${ind.desde || 'inicio'} a ${ind.hasta || 'hoy'}.xlsx`);
}
