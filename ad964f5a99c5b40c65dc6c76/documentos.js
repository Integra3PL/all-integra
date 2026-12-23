// Documentos de Soporte Operativo: pagos al personal, cobro a clientes, certificados y soporte de cada orden.
// Pagos y cobros usan actualizacion-28.sql; certificados y soportes salen de los datos que ya hay.
const dc = { tab: 'pagos', desde: '', hasta: '', estado: 'pendientes', compania: '', cDesde: '', cHasta: '', previa: null, titulo: 'PREFACTURA', uid: '', pDesde: '', pHasta: '', buscar: '', config: null, cuentas: [] };
const RPC_DC = 'Falta ejecutar en Supabase la actualización 28 (pagos y cobro a clientes).';
async function rpcDc(nombre, args) {
  const r = await sb.rpc(nombre, args);
  if (r.error && /could not find the function/i.test(r.error.message)) throw new Error(RPC_DC);
  return revisar(r);
}
const mandaDc = () => ['admin', 'sop_coord'].includes(sesionActual().rol);
const TABS_DC = () => [['pagos', 'Pagos al personal'], ...(mandaDc() ? [['cobro', 'Cobro a clientes'], ['cert', 'Certificados']] : []), ['ordenes', 'Soporte de órdenes']];
const soporteSols = () => db.solicitudes.filter(s => s.proveedor === 'SOPORTE OPERATIVO' && activa(s) && s.fechaServicio);
const porFecha = (a, b) => (a.fechaServicio + a.horaServicio).localeCompare(b.fechaServicio + b.horaServicio);
const hoyLargo = () => new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });

// ---------- Ventana del documento (PDF o impresión) ----------
const CSS_DOC = `body{font-family:Arial,Helvetica,sans-serif;color:#1b1b1b;margin:28px auto;max-width:760px;padding:0 14px;font-size:12px}
  h1{font-size:18px;margin:0;color:#0b3d78}h2{font-size:13px;color:#0b3d78;margin:16px 0 4px;border-bottom:2px solid #f3ad11;padding-bottom:3px}
  .top{display:flex;justify-content:space-between;align-items:center;gap:14px;border-bottom:5px solid #f3ad11;padding-bottom:10px;margin-bottom:12px}.top img{height:70px;border-radius:10px}.top div{text-align:right}
  td:first-child{white-space:nowrap}table{width:100%;border-collapse:collapse;margin:8px 0}th{background:#0b3d78;color:#fff;text-align:left;font-size:11px}th,td{border:1px solid #cdd8ee;padding:5px 6px;vertical-align:top}
  .n{text-align:right;white-space:nowrap}tr{page-break-inside:avoid}tr.tot td{font-weight:bold;background:#fdf0cf}
  .datos{display:grid;grid-template-columns:1fr 1fr;gap:4px 20px}.datos b{color:#0b3d78}
  .fotos{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0;width:230px;page-break-inside:avoid}figure img{width:100%;max-height:300px;object-fit:contain;border:1px solid #cdd8ee}figcaption{font-size:11px;margin-top:3px}
  .firma{margin-top:60px;page-break-inside:avoid}.firma div{border-top:1px solid #000;width:280px;padding-top:4px}
  .anu{color:#b42318;border:3px solid #b42318;padding:8px;text-align:center;font-weight:bold;margin:10px 0}.pie{margin-top:20px;font-size:10px;color:#666}
  .barra{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-bottom:18px}.barra button{font:bold 14px Arial,sans-serif;padding:10px 18px;border-radius:8px;border:2px solid #0b3d78;background:#0b3d78;color:#fff}.barra button.sec{background:#fff;color:#0b3d78}
  @media print{body{margin:14mm auto}.barra{display:none}}`;
const paginaDoc = (titulo, cuerpo) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(titulo)}</title><style>${CSS_DOC}</style></head><body>
  <div class="barra"><span id="b-aviso"></span><button id="b-pdf">Descargar PDF</button><button id="b-imp" class="sec">Imprimir</button></div><div id="hoja">${cuerpo}</div>
  <script src="https://cdn.jsdelivr.net/npm/html2pdf.js@0.14.0/dist/html2pdf.bundle.min.js"><\/script></body></html>`;
const encabezado = (titulo, sub) => `<div class="top"><img src="${new URL('logo-sos.jpg', location.href).href}" alt="Soporte Operativo"><div><h1>${esc(titulo)}</h1><p style="margin:3px 0 0">${esc(sub || '')}</p></div></div>`;
// La ventana se abre antes de cargar fotos o datos, para que el navegador no la bloquee
function ventanaDoc() {
  const w = window.open('', '_blank');
  if (!w) { toast('El navegador bloqueó la ventana. Permite ventanas emergentes para este sitio.'); return null; }
  w.document.write('<p style="font-family:sans-serif">Preparando el documento…</p>');
  return w;
}
function escribirDoc(w, titulo, cuerpo) {
  w.document.open(); w.document.write(paginaDoc(titulo, cuerpo)); w.document.close();
  const bPdf = w.document.getElementById('b-pdf'), aviso = w.document.getElementById('b-aviso');
  w.document.getElementById('b-imp').onclick = () => { w.focus(); w.print(); };
  bPdf.onclick = async () => {
    if (!w.html2pdf) return aviso.textContent = 'Aún se está cargando la descarga. Espera unos segundos e intenta de nuevo.';
    bPdf.disabled = true; aviso.textContent = 'Generando PDF…';
    try {
      await w.html2pdf().set({ margin: 10, filename: titulo.replace(/[\\/:*?"<>|]/g, '-') + '.pdf', image: { type: 'jpeg', quality: .95 }, html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4' }, pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', 'figure'] } }).from(w.document.getElementById('hoja')).save();
      aviso.textContent = 'PDF descargado.';
    } catch (e) { aviso.textContent = 'No se pudo generar el PDF. Usa Imprimir y elige «Guardar como PDF».'; }
    bPdf.disabled = false;
  };
}
async function datosEmisor() { return await rpcCc('cuenta_deudor_leer'); }

// ---------- Pantalla ----------
function vDocumentos() {
  if (!esOpsSop()) { vista = primeraVista(); return pintarApp(); }
  if (!TABS_DC().some(t => t[0] === dc.tab)) dc.tab = 'pagos';
  $('#main').innerHTML = `<h1 style="margin:0 0 10px">Documentos</h1>
    <div class="filtros" style="margin-bottom:14px">${TABS_DC().map(([k, n]) => `<button type="button" data-tab="${k}" class="${dc.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="dc"></div>`;
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { dc.tab = b.dataset.tab; dc.previa = null; vDocumentos(); });
  pintarDoc(dc.tab);
}
// Dibuja un documento dentro de #dc (lo usan «Documentos» e «Indicadores»)
function pintarDoc(tab) {
  dc.tab = tab;
  if (!dc.desde) { const hoy = fechaISO(Date.now()), ini = hoy.slice(0, 8) + '01'; Object.assign(dc, { desde: ini, hasta: hoy, cDesde: ini, cHasta: hoy, pDesde: hoy.slice(0, 5) + '01-01', pHasta: hoy }); }
  ({ pagos: tabPagos, cobro: tabCobro, cert: tabCert, ordenes: tabOrdenes })[tab]();
}
const sigueEn = tab => (vista === 'docs' || vista === 'indica') && dc.tab === tab && $('#dc');
const fallo = (tab, e) => { if (sigueEn(tab)) $('#dc').innerHTML = `<div class="warn">${esc(mensajeError(e))}</div>`; };

// ---------- 1. Relación de pagos al personal ----------
async function tabPagos() {
  $('#dc').innerHTML = '<p class="muted">Cargando…</p>';
  try { dc.cuentas = await rpcCc('cuentas_listar'); } catch (e) { return fallo('pagos', e); }
  if (sigueEn('pagos')) pintarPagos();
}
const cuentasFiltradas = () => dc.cuentas.filter(c => !c.anulada && (!dc.desde || fechaISO(c.creada) >= dc.desde) && (!dc.hasta || fechaISO(c.creada) <= dc.hasta)
  && (dc.estado === 'todas' || (dc.estado === 'pagadas') === !!c.pagada)).sort((a, b) => a.datos.persona.nombre.localeCompare(b.datos.persona.nombre, 'es') || a.numero - b.numero);
function pintarPagos() {
  const l = cuentasFiltradas(), manda = mandaDc(), pend = l.filter(c => !c.pagada);
  $('#dc').innerHTML = `<div class="card" style="margin-bottom:14px"><p class="muted" style="margin-top:0">Cuentas de cobro del personal según la <b>fecha en que se generaron</b>. Las anuladas no aparecen.</p>
    <div class="ind-f"><div><label>Generadas desde</label><input type="date" id="pg-desde" value="${dc.desde}"></div><div><label>Hasta</label><input type="date" id="pg-hasta" value="${dc.hasta}"></div>
      <div><label>Estado</label><select id="pg-est">${[['pendientes', 'Por pagar'], ['pagadas', 'Pagadas'], ['todas', 'Todas']].map(([k, n]) => `<option value="${k}" ${dc.estado === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
    <p style="font-size:18px;margin:10px 0"><b>${l.length} ${l.length === 1 ? 'cuenta' : 'cuentas'} · ${cop(l.reduce((t, c) => t + Number(c.total), 0))}</b></p>
    <button type="button" class="btn" id="pg-xls" ${l.length ? '' : 'disabled'}>Descargar Excel para tesorería</button></div>
    <div class="card"><div class="tw"><table><thead><tr>${manda ? '<th></th>' : ''}<th>Persona</th><th>Cédula</th><th>Cuenta N.º</th><th>Banco</th><th>Número de cuenta</th><th class="num">Valor</th><th>Estado</th><th></th></tr></thead><tbody>
    ${l.map(c => `<tr>${manda ? `<td>${c.pagada ? '' : `<input type="checkbox" data-sel="${c.id}" checked style="width:auto" aria-label="Elegir">`}</td>` : ''}<td>${esc(c.datos.persona.nombre)}</td><td>${esc(c.datos.persona.cedula || '')}</td><td>${numCc(c.numero)}</td>
      <td>${esc(c.datos.banco.banco)} · ${esc(c.datos.banco.tipo)}</td><td>${esc(c.datos.banco.numero)}</td><td class="num">${cop(c.total)}</td>
      <td>${c.pagada ? `<span class="pill ok">Pagada ${diaCc(c.pagada.fecha)}</span> <span class="muted">${esc(c.pagada.ref || '')}</span>` : '<span class="pill pend">Por pagar</span>'}</td>
      <td><button type="button" class="btn sec" data-ver="${c.id}">Ver cuenta</button>${manda && c.pagada ? ` <button type="button" class="btn sec" data-des="${c.id}">Quitar pago</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="${manda ? 9 : 8}" class="muted">No hay cuentas con ese filtro.</td></tr>`}</tbody></table></div>
    ${manda && pend.length ? `<div class="grid" style="margin-top:12px"><div><label>Fecha de pago</label><input type="date" id="pg-fecha" value="${fechaISO(Date.now())}"></div><div><label>Referencia o comprobante (opcional)</label><input id="pg-ref" maxlength="80"></div>
      <div class="full"><button type="button" class="btn" id="pg-marcar">Marcar las elegidas como pagadas</button></div></div>` : ''}</div>`;
  for (const [id, k] of [['pg-desde', 'desde'], ['pg-hasta', 'hasta'], ['pg-est', 'estado']]) $('#' + id).onchange = e => { dc[k] = e.target.value; pintarPagos(); };
  $('#pg-xls').onclick = () => descargar('Pagos personal', ['Persona', 'Cédula', 'Celular', 'Banco', 'Tipo de cuenta', 'Número de cuenta', 'Valor', 'Cuenta de cobro N.º', 'Periodo desde', 'Periodo hasta', 'Estado', 'Fecha de pago', 'Referencia'],
    cuentasFiltradas().map(c => [c.datos.persona.nombre, String(c.datos.persona.cedula || ''), String(c.datos.persona.celular || ''), c.datos.banco.banco, c.datos.banco.tipo, String(c.datos.banco.numero), Number(c.total), numCc(c.numero), c.desde, c.hasta, c.pagada ? 'PAGADA' : 'POR PAGAR', c.pagada?.fecha || '', c.pagada?.ref || '']));
  document.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => abrirCuenta(dc.cuentas.find(c => String(c.id) === b.dataset.ver)));
  document.querySelectorAll('[data-des]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Quitar la marca de pagada a esta cuenta?')) return;
    const err = await intentar(async () => { await rpcDc('cuenta_despagar', { p_id: Number(b.dataset.des) }); });
    if (err) return toast(err);
    tabPagos();
  });
  if ($('#pg-marcar')) $('#pg-marcar').onclick = async () => {
    const ids = [...document.querySelectorAll('[data-sel]:checked')].map(x => Number(x.dataset.sel));
    if (!ids.length) return toast('Elige al menos una cuenta.');
    const total = dc.cuentas.filter(c => ids.includes(Number(c.id))).reduce((t, c) => t + Number(c.total), 0);
    if (!confirm(`¿Marcar ${ids.length} cuenta(s) por ${cop(total)} como pagadas?`)) return;
    const err = await intentar(async () => { await rpcDc('cuentas_pagar', { p_ids: ids, p_fecha: $('#pg-fecha').value, p_ref: $('#pg-ref').value }); });
    if (err) return toast(err);
    toast('Pago registrado'); tabPagos();
  };
}

// ---------- 2. Cobro a clientes ----------
async function tabCobro() {
  $('#dc').innerHTML = '<p class="muted">Cargando…</p>';
  dc.previa = null;
  try { dc.config = await rpcDc('cobro_config'); } catch (e) { return fallo('cobro', e); }
  if (sigueEn('cobro')) pintarCobro();
}
function pintarCobro() {
  const k = dc.config, b = k.banco || {}, companias = [...new Set(soporteSols().filter(s => s.aprobacionSoporte && s.compania).map(s => s.compania))].sort((a, z) => a.localeCompare(z, 'es'));
  $('#dc').innerHTML = `${k.emisor ? '' : '<div class="warn" style="margin-bottom:14px">Primero llena la razón social y el NIT de Soporte Operativo en «Cuentas de cobro».</div>'}
    <details class="card" style="margin-bottom:14px"><summary><b>Cuenta de Soporte y numeración</b> <span class="muted">${b.numero ? esc(b.banco) + ' · ' + esc(b.numero) : 'sin cuenta bancaria registrada'}</span></summary>
      <form id="f-emi" class="grid"><div><label>Banco</label><input id="em-banco" maxlength="60" value="${esc(b.banco || '')}"></div>
      <div><label>Tipo de cuenta</label><select id="em-tipo">${opts(['AHORROS', 'CORRIENTE'], b.tipo, 'Elige…')}</select></div>
      <div><label>Número de cuenta</label><input id="em-num" maxlength="30" value="${esc(b.numero || '')}"></div>
      <div><label>Empezar la numeración en</label><input id="em-ini" type="number" min="1" value="${b.inicial || 1}"></div>
      <div class="full"><button class="btn sec">Guardar</button></div></form></details>
    <form class="card" id="f-cob" style="margin-bottom:14px"><h2>Nuevo cobro</h2><p class="muted">Entran los servicios <b>aprobados por Soporte</b> que no se hayan cobrado.</p>
      <div class="ind-f"><div><label>Cliente</label><select id="co-com" required>${opts(companias, dc.compania, companias.length ? 'Elige el cliente…' : 'Aún no hay órdenes aprobadas')}</select></div>
      <div><label>Servicio desde</label><input type="date" id="co-desde" value="${dc.cDesde}" required></div><div><label>Servicio hasta</label><input type="date" id="co-hasta" value="${dc.cHasta}" required></div></div>
      <button class="btn sec" style="margin-top:8px">Consultar servicios</button><div class="err" id="co-err"></div></form>
    <div id="co-previa"></div>
    <div class="card"><h2>Cobros generados</h2><div class="tw"><table><thead><tr><th>N.º</th><th>Documento</th><th>Cliente</th><th>Periodo</th><th>Generado</th><th class="num">Total</th><th>Estado</th><th></th></tr></thead><tbody>
    ${k.cobros.map(c => `<tr><td>${String(c.numero).padStart(4, '0')}</td><td>${esc(c.titulo)}</td><td>${esc(c.compania)}</td><td>${diaCc(c.desde)} al ${diaCc(c.hasta)}</td><td>${fechaHora(c.creada)}</td><td class="num">${cop(c.total)}</td>
      <td><span class="pill ${c.anulada ? 'off' : 'ok'}">${c.anulada ? 'Anulado' : 'Vigente'}</span></td>
      <td><button type="button" class="btn sec" data-cver="${c.id}">Ver / descargar</button> <button type="button" class="btn sec" data-cxls="${c.id}">Excel</button>${c.anulada ? '' : ` <button type="button" class="btn sec" data-canu="${c.id}">Anular</button>`}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Aún no hay cobros.</td></tr>'}</tbody></table></div></div>`;
  $('#f-emi').onsubmit = async e => {
    e.preventDefault();
    const err = await intentar(async () => { await rpcDc('cobro_emisor_guardar', { p_banco: $('#em-banco').value, p_tipo: $('#em-tipo').value, p_numero: $('#em-num').value, p_inicial: Number($('#em-ini').value) || 1 }); });
    if (err) return toast(err);
    toast('Datos guardados'); tabCobro();
  };
  $('#f-cob').onchange = () => { $('#co-previa').innerHTML = ''; dc.previa = null; };
  $('#f-cob').onsubmit = async e => {
    e.preventDefault(); $('#co-err').textContent = '';
    dc.compania = $('#co-com').value; dc.cDesde = $('#co-desde').value; dc.cHasta = $('#co-hasta').value;
    try { dc.previa = await rpcDc('cobro_previa', { p_compania: dc.compania, p_desde: dc.cDesde, p_hasta: dc.cHasta }); }
    catch (x) { return $('#co-err').textContent = mensajeError(x); }
    previaCobro();
  };
  const cobro = id => k.cobros.find(c => String(c.id) === id);
  document.querySelectorAll('[data-cver]').forEach(x => x.onclick = () => abrirCobro(cobro(x.dataset.cver)));
  document.querySelectorAll('[data-cxls]').forEach(x => x.onclick = () => { const c = cobro(x.dataset.cxls);
    descargar('Cobro ' + c.numero, ['Orden', 'Fecha', 'Hora', 'Subcliente', 'Ciudad', 'Servicio', 'Placa o bodega', 'Manifiesto', 'Solicitados', 'Llegaron', 'Valor sin IVA'],
      c.datos.servicios.map(s => [s.id, s.fecha, s.hora, s.subcliente, s.ciudad, s.servicio, s.referencia || '', s.manifiesto || '', s.numAux, s.llegaron ?? '', Number(s.valor)])); });
  document.querySelectorAll('[data-canu]').forEach(x => x.onclick = async () => {
    const c = cobro(x.dataset.canu);
    const motivo = prompt(`Anular el documento ${String(c.numero).padStart(4, '0')} de ${c.compania}. Sus servicios se podrán cobrar de nuevo y el número no se reutiliza.\n\nMotivo:`);
    if (!motivo || !motivo.trim()) return;
    const err = await intentar(async () => { await rpcDc('cobro_anular', { p_id: c.id, p_motivo: motivo }); });
    if (err) return toast(err);
    toast('Documento anulado'); tabCobro();
  });
}
function previaCobro() {
  const caja = $('#co-previa'), l = dc.previa;
  if (!l.length) return caja.innerHTML = '<div class="card" style="margin-bottom:14px"><p class="muted" style="margin:0">No hay servicios aprobados sin cobrar de ese cliente en el periodo.</p></div>';
  const c = dc.config.clientes.find(x => x.compania === dc.compania) || {}, sinConf = l.filter(s => !s.confirmado).length;
  caja.innerHTML = `<form class="card" id="f-gcob" style="margin-bottom:14px"><h2>Servicios para cobrar</h2>
    ${sinConf ? `<div class="warn">${sinConf} ${sinConf === 1 ? 'servicio aún no está confirmado' : 'servicios aún no están confirmados'}: su valor puede cambiar (llegadas tarde o cancelaciones). Vienen sin marcar.</div>` : ''}
    <div class="tw"><table><thead><tr><th>Incluir</th><th>Orden</th><th>Fecha</th><th>Subcliente</th><th>Ciudad</th><th>Servicio</th><th class="num">Aux.</th><th>Confirmado</th><th class="num">Valor</th></tr></thead><tbody>
    ${l.map(s => `<tr><td><input type="checkbox" data-inc="${esc(s.id)}" style="width:auto" ${s.valor == null ? 'disabled' : s.confirmado ? 'checked' : ''} aria-label="Incluir ${esc(s.id)}"></td><td>${esc(s.id)}</td><td>${diaCc(s.fecha)}</td><td>${esc(s.subcliente)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}</td><td class="num">${s.llegaron ?? s.numAux}</td><td>${s.confirmado ? 'Sí' : 'No'}</td><td class="num">${s.valor == null ? 'Sin tarifa' : cop(s.valor)}</td></tr>`).join('')}</tbody></table></div>
    <p style="font-size:18px;margin:10px 0"><b id="co-total"></b></p>
    <div class="grid"><div><label>Tipo de documento</label><select id="co-tit">${['PREFACTURA', 'CUENTA DE COBRO'].map(t => `<option ${dc.titulo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label>Razón social del cliente</label><input id="co-razon" maxlength="120" value="${esc(c.razon || dc.compania)}" required></div>
      <div><label>NIT del cliente</label><input id="co-nit" maxlength="30" value="${esc(c.nit || '')}" required></div>
      <div><label>Ciudad del cliente</label><input id="co-ciu" maxlength="60" value="${esc(c.ciudad || '')}"></div>
      <div class="full"><button class="btn full" id="co-gen">Generar documento</button></div></div><div class="err" id="gco-err"></div></form>`;
  const elegidos = () => l.filter(s => caja.querySelector(`[data-inc="${CSS.escape(s.id)}"]`).checked);
  const total = () => elegidos().reduce((t, s) => t + Number(s.valor), 0);
  const sumar = () => { $('#co-total').textContent = `Total sin IVA: ${cop(total())} · ${elegidos().length} servicio(s)`; $('#co-gen').disabled = !elegidos().length || !dc.config.emisor; };
  caja.querySelectorAll('[data-inc]').forEach(x => x.onchange = sumar); sumar();
  $('#f-gcob').onsubmit = async e => {
    e.preventDefault(); $('#gco-err').textContent = ''; $('#co-gen').disabled = true; dc.titulo = $('#co-tit').value;
    let id;
    try { id = await rpcDc('cobro_crear', { p_compania: dc.compania, p_desde: dc.cDesde, p_hasta: dc.cHasta, p_ids: elegidos().map(s => s.id), p_total: total(), p_titulo: dc.titulo,
      p_razon: $('#co-razon').value, p_nit: $('#co-nit').value, p_ciudad: $('#co-ciu').value }); }
    catch (x) { $('#co-gen').disabled = false; return $('#gco-err').textContent = mensajeError(x); }
    await tabCobro();
    const nuevo = dc.config?.cobros.find(x => x.id === id);
    toast('Documento generado.'); if (nuevo) abrirCobro(nuevo);
  };
}
function htmlCobro(c) {
  const { emisor: e, banco: b, cliente: k, servicios } = c.datos, num = String(c.numero).padStart(4, '0');
  return `${encabezado(`${c.titulo} N.º ${num}`, `${e.ciudad ? e.ciudad + ', ' : ''}${diaCc(fechaISO(c.creada))}`)}
    ${c.anulada ? `<div class="anu">ANULADO: ${esc(c.anulada.motivo)} (${esc(c.anulada.por)})</div>` : ''}
    <div class="datos"><div><b>De:</b> ${esc(e.razon)}<br>NIT ${esc(e.nit)}</div><div><b>Para:</b> ${esc(k.razon)}<br>NIT ${esc(k.nit)}${k.ciudad ? ' · ' + esc(k.ciudad) : ''}</div></div>
    <p><b>Concepto:</b> servicios de Soporte Operativo prestados entre el ${diaCc(c.desde)} y el ${diaCc(c.hasta)}.</p>
    <table><thead><tr><th>Orden</th><th>Fecha</th><th>Subcliente</th><th>Ciudad</th><th>Servicio</th><th class="n">Aux.</th><th class="n">Valor</th></tr></thead><tbody>
    ${servicios.map(s => `<tr><td>${esc(s.id)}</td><td>${diaCc(s.fecha)}</td><td>${esc(s.subcliente)}${s.referencia ? `<br><i>${esc(s.referencia)}</i>` : ''}</td><td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}</td><td class="n">${s.llegaron ?? s.numAux}</td><td class="n">${cop(s.valor)}</td></tr>`).join('')}
    <tr class="tot"><td colspan="6">TOTAL SIN IVA (${servicios.length} ${servicios.length === 1 ? 'servicio' : 'servicios'})</td><td class="n">${cop(c.total)}</td></tr></tbody></table>
    <p><b>Son:</b> ${esc(enLetras(c.total).toUpperCase())} M/CTE</p>
    ${b?.numero ? `<p>Favor consignar en: <b>${esc(b.banco)}</b>, cuenta ${esc(String(b.tipo).toLowerCase())} N.º <b>${esc(b.numero)}</b>, a nombre de ${esc(e.razon)}.</p>` : ''}
    <div class="firma"><br><br><div><b>${esc(e.razon)}</b><br>${esc(c.creada_por)}</div></div>
    <p class="pie">${c.titulo === 'PREFACTURA' ? 'Este documento es una prefactura: no reemplaza la factura electrónica. ' : ''}Valores sin IVA.</p>`;
}
function abrirCobro(c) {
  const w = ventanaDoc();
  if (w) escribirDoc(w, `${c.titulo} ${String(c.numero).padStart(4, '0')} - ${c.compania}`, htmlCobro(c));
}

// ---------- 3. Certificado de servicios prestados ----------
const serviciosDe = (uid, desde, hasta) => soporteSols().filter(s => s.aprobacionSoporte && (s.personal || []).some(p => p.uid === uid)
  && (!desde || s.fechaServicio >= desde) && (!hasta || s.fechaServicio <= hasta)).sort(porFecha);
function tabCert() {
  const gente = personalOperativo().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const l = dc.uid ? serviciosDe(dc.uid, dc.pDesde, dc.pHasta) : [];
  $('#dc').innerHTML = `<div class="card"><p class="muted" style="margin-top:0">Certifica los servicios <b>aprobados por Soporte</b> que prestó una persona. No incluye valores.</p>
    <div class="ind-f"><div><label>Persona</label><select id="ce-uid"><option value="">Elige a la persona…</option>${gente.map(g => `<option value="${g.id}" ${g.id === dc.uid ? 'selected' : ''}>${esc(g.nombre)} · ${esc(g.cedula || '')}</option>`).join('')}</select></div>
      <div><label>Desde</label><input type="date" id="ce-desde" value="${dc.pDesde}"></div><div><label>Hasta</label><input type="date" id="ce-hasta" value="${dc.pHasta}"></div></div>
    <p>${dc.uid ? `<b>${l.length}</b> ${l.length === 1 ? 'servicio' : 'servicios'} en el periodo.` : ''}</p>
    <button type="button" class="btn" id="ce-gen" ${l.length ? '' : 'disabled'}>Ver certificado (descargar PDF o imprimir)</button></div>`;
  for (const [id, k] of [['ce-uid', 'uid'], ['ce-desde', 'pDesde'], ['ce-hasta', 'pHasta']]) $('#' + id).onchange = e => { dc[k] = e.target.value; tabCert(); };
  $('#ce-gen').onclick = async () => {
    const w = ventanaDoc(); if (!w) return;
    let e;
    try { e = await datosEmisor(); } catch (x) { w.close(); return toast(mensajeError(x)); }
    if (!e) { w.close(); return toast('Llena primero la razón social y el NIT de Soporte en «Cuentas de cobro».'); }
    const p = db.usuarios.find(u => u.id === dc.uid);
    escribirDoc(w, `Certificado - ${p.nombre}`, htmlCert(e, p, l, dc.pDesde || l[0].fechaServicio, dc.pHasta || l[l.length - 1].fechaServicio, sesionActual()));
  };
}
function htmlCert(e, p, l, desde, hasta, firma) {
  return `${encabezado('CERTIFICADO DE SERVICIOS PRESTADOS', `${e.ciudad ? e.ciudad + ', ' : ''}${hoyLargo()}`)}
    <p style="text-align:center;margin:18px 0"><b>${esc(e.razon)}</b><br>NIT ${esc(e.nit)}</p>
    <p style="text-align:center"><b>CERTIFICA QUE:</b></p>
    <p style="line-height:1.6"><b>${esc(p.nombre)}</b>, con cédula de ciudadanía ${esc(p.cedula || '')}, prestó ${l.length} ${l.length === 1 ? 'servicio' : 'servicios'} a ${esc(e.razon)} entre el ${diaCc(desde)} y el ${diaCc(hasta)}, según el siguiente detalle:</p>
    <table><thead><tr><th>Orden</th><th>Fecha</th><th>Ciudad</th><th>Cliente</th><th>Servicio</th></tr></thead><tbody>
    ${l.map(s => `<tr><td>${esc(s.id)}</td><td>${diaCc(s.fechaServicio)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.cliente)}</td><td>${esc(s.servicio)}</td></tr>`).join('')}</tbody></table>
    <p>Se expide a solicitud de la persona interesada.</p>
    <div class="firma"><p>Atentamente,</p><br><br><div><b>${esc(firma.nombre)}</b><br>${firma.rol === 'sop_coord' ? 'Gerente' : 'Administrador'} · ${esc(e.razon)}</div></div>`;
}

// ---------- 4. Soporte de prestación del servicio ----------
function tabOrdenes() {
  const todas = soporteSols().filter(s => s.aprobacionSoporte).sort((a, b) => porFecha(b, a));
  const q = sinAcento(dc.buscar);
  const l = todas.filter(s => !q || sinAcento([s.id, s.compania, s.cliente, s.ciudad, s.servicio, s.fechaServicio, s.referencia, ...(s.personal || []).map(p => p.nombre)].join(' ')).includes(q));
  $('#dc').innerHTML = `<div class="card"><p class="muted" style="margin-top:0">Evidencia para el cliente de cada orden aprobada: personal, fotos, seguimientos y aprobación. No incluye valores.</p>
    <input type="search" id="so-q" placeholder="Buscar por orden, cliente, ciudad, fecha o persona…" value="${esc(dc.buscar)}" style="max-width:420px;margin-bottom:10px">
    <div id="so-lista"></div></div>`;
  const pintar = lista => {
    $('#so-lista').innerHTML = lista.slice(0, 60).map(s => `<div class="agenda"><div class="hora">${esc(s.fechaServicio.slice(8) + '/' + s.fechaServicio.slice(5, 7))}<small>${esc(s.horaServicio || '')}</small></div>
      <div class="que"><b>${esc(s.id)} · ${esc(s.servicio)}</b><span class="muted">${esc(s.compania || '')} · ${esc(s.cliente)} · ${esc(s.ciudad)} · ${(s.personal || []).length} persona(s)</span></div>
      <button type="button" class="btn sec" data-so="${esc(s.id)}">PDF</button></div>`).join('') || '<p class="muted">No hay órdenes aprobadas.</p>';
    if (lista.length > 60) $('#so-lista').insertAdjacentHTML('beforeend', `<p class="muted">Se muestran 60 de ${lista.length}. Usa el buscador.</p>`);
    document.querySelectorAll('[data-so]').forEach(b => b.onclick = () => abrirSoporteOrden(todas.find(s => s.id === b.dataset.so)));
  };
  pintar(l);
  $('#so-q').oninput = e => { dc.buscar = e.target.value; const t = sinAcento(dc.buscar);
    pintar(todas.filter(s => !t || sinAcento([s.id, s.compania, s.cliente, s.ciudad, s.servicio, s.fechaServicio, s.referencia, ...(s.personal || []).map(p => p.nombre)].join(' ')).includes(t))); };
}
const aDataUrl = blob => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = mal; r.readAsDataURL(blob); });
function htmlSoporteOrden(s, fotos, anexo) {
  const segs = seguimientosDe(s), a = s.aprobacionSoporte, c = s.confirmacion;
  const dato = (n, v) => v ? `<div><b>${n}:</b> ${esc(v)}</div>` : '';
  return `${encabezado('SOPORTE DE PRESTACIÓN DEL SERVICIO', `Orden ${s.id}`)}
    <div class="datos">${dato('Cliente', s.compania)}${dato('Subcliente', s.cliente)}${dato('Ciudad', s.ciudad)}${dato('Servicio', s.servicio)}${dato('Fecha y hora', `${diaCc(s.fechaServicio)} ${s.horaServicio || ''}`)}
      ${dato('Auxiliares solicitados', String(s.numAux))}${c ? dato('Auxiliares que llegaron', String(c.llegaron)) : ''}${dato(s.tipoRef === 'PLACA' ? 'Placa' : 'Bodega', placaCompleta(s))}${dato('Lugar de actividad', s.lugar)}${dato('Manifiesto', s.manifiesto)}</div>
    <h2>Personal</h2><table><thead><tr><th>Nombre</th><th>Cédula</th><th>Foto enviada</th></tr></thead><tbody>
      ${(s.personal || []).map(p => `<tr><td>${esc(p.nombre)}</td><td>${esc(p.cedula || '')}</td><td>${p.selfie ? esc(fechaHora(p.selfie.at)) : '—'}</td></tr>`).join('')}</tbody></table>
    <h2>Fotos en el servicio</h2><div class="fotos">${fotos.map(f => `<figure>${f.url ? `<img src="${f.url}" alt="${esc(f.nombre)}">` : '<p>No se pudo cargar la foto.</p>'}<figcaption><b>${esc(f.nombre)}</b><br>${esc(fechaHora(f.at))}</figcaption></figure>`).join('') || '<p>Sin fotos.</p>'}</div>
    <h2>Seguimientos</h2>${segs.length ? `<table><thead><tr><th>Fecha y hora</th><th>Registrado por</th><th>Nota</th></tr></thead><tbody>${segs.map(g => `<tr><td>${esc(fechaHora(g.at))}</td><td>${esc(g.usuarioNombre || '')}</td><td>${esc(g.nota || 'Seguimiento registrado')}</td></tr>`).join('')}</tbody></table>` : '<p>Sin seguimientos.</p>'}
    ${anexo ? `<h2>Soporte de la confirmación</h2><figure style="width:100%">${anexo.url ? `<img src="${anexo.url}" alt="Soporte" style="max-height:600px">` : ''}<figcaption>${esc(anexo.nombre)}${anexo.url ? '' : ' (archivo adjunto en la aplicación)'}</figcaption></figure>` : ''}
    <h2>Aprobación</h2><p>Aprobado por Soporte Operativo: <b>${esc(a.usuarioNombre)}</b>, ${esc(fechaHora(a.at))}${s.aprobacion ? `<br>Aprobado por el cliente: <b>${esc(s.aprobacion.usuarioNombre)}</b>, ${esc(fechaHora(s.aprobacion.at))}` : ''}</p>
    <p class="pie">Documento generado el ${esc(fechaHora(Date.now()))}</p>`;
}
async function abrirSoporteOrden(s) {
  const w = ventanaDoc(); if (!w) return;
  const fotos = await Promise.all((s.personal || []).filter(p => p.selfie).map(async p => {
    let url = '';
    try { url = await aDataUrl(await leerSelfie(p.selfie.ruta)); } catch (e) { /* se informa en el documento */ }
    return { nombre: p.nombre, at: p.selfie.at, url };
  }));
  const meta = s.confirmacion?.soporte;
  let anexo = null;
  if (meta) {
    anexo = { nombre: meta.nombre || 'Archivo', url: '' };
    if (String(meta.tipo).startsWith('image/')) try { const b = await leerArchivo(s.id); if (b) anexo.url = await aDataUrl(b); } catch (e) { /* queda solo el nombre */ }
  }
  if (!w.closed) escribirDoc(w, `Soporte ${s.id} - ${s.compania || s.cliente}`, htmlSoporteOrden(s, fotos, anexo));
}
