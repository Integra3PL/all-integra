// Cuentas de cobro del personal operativo a Soporte Operativo (actualizacion-27.sql).
// El consecutivo y los servicios cobrados los controla el servidor.
const cc = { uid: '', desde: '', hasta: '', previa: null, lista: [], deudor: null };
const RPC_CC = 'Falta ejecutar en Supabase la actualización 27 (cuentas de cobro).';
async function rpcCc(nombre, args) {
  const r = await sb.rpc(nombre, args);
  if (r.error && /could not find the function/i.test(r.error.message)) throw new Error(RPC_CC);
  return revisar(r);
}
const numCc = n => String(n).padStart(3, '0');
const diaCc = f => f ? String(f).slice(0, 10).split('-').reverse().join('/') : '';
const sumaCc = l => l.reduce((t, x) => t + Number(x.valor || 0), 0);

// Valor en letras (pesos, hasta miles de millones)
function enLetras(n) {
  const U = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
  const D = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const C = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  const tres = x => x === 100 ? 'cien' : [C[Math.floor(x / 100)], x % 100 < 30 ? U[x % 100] : D[Math.floor(x % 100 / 10)] + (x % 10 ? ' y ' + U[x % 10] : '')].filter(Boolean).join(' ');
  const miles = x => { const m = Math.floor(x / 1000); return [m ? (m === 1 ? 'mil' : tres(m) + ' mil') : '', tres(x % 1000)].filter(Boolean).join(' '); };
  n = Math.round(n);
  if (!n) return 'cero pesos';
  const mill = Math.floor(n / 1e6), resto = n % 1e6;
  const t = [mill ? (mill === 1 ? 'un millón' : miles(mill) + ' millones') : '', miles(resto)].filter(Boolean).join(' ');
  return t + (mill && !resto ? ' de pesos' : n === 1 ? ' peso' : ' pesos');
}

async function vCuentas() {
  const u = sesionActual(), campo = u.rol === 'sop_campo';
  if (!campo && !esOpsSop()) { vista = 'nueva'; return vNueva(); }
  if (campo) cc.uid = u.id;
  if (!cc.desde) { const hoy = fechaISO(Date.now()); cc.desde = hoy.slice(0, 8) + '01'; cc.hasta = hoy; }
  cc.previa = null;
  $('#main').innerHTML = '<h1>Cuentas de cobro</h1><p class="muted">Cargando…</p>';
  try { [cc.lista, cc.deudor] = await Promise.all([rpcCc('cuentas_listar'), rpcCc('cuenta_deudor_leer')]); }
  catch (e) { if (vista === 'cuentas') $('#main').innerHTML = `<h1>Cuentas de cobro</h1><div class="warn">${esc(mensajeError(e))}</div>`; return; }
  if (vista === 'cuentas') pintarCuentas();
}

function pintarCuentas() {
  const u = sesionActual(), campo = u.rol === 'sop_campo', jefe = ['admin', 'sop_coord'].includes(u.rol);
  const gente = campo ? [] : personalOperativo().slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const d = cc.deudor || {};
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Cuentas de cobro</h1>
    <p class="muted" style="margin:0 0 14px">Entran los servicios <b>aprobados por Soporte</b> que aún no se han cobrado. El consecutivo es propio de cada persona.</p>
    ${jefe ? `<details class="card" style="margin-bottom:14px" ${cc.deudor ? '' : 'open'}><summary><b>Datos de Soporte Operativo</b> <span class="muted">${cc.deudor ? esc(d.razon) + ' · NIT ' + esc(d.nit) : '— falta llenarlos'}</span></summary>
      <form id="f-deu" class="grid"><div><label>Razón social</label><input id="dz-razon" maxlength="120" value="${esc(d.razon || '')}" required></div>
      <div><label>NIT</label><input id="dz-nit" maxlength="30" value="${esc(d.nit || '')}" required></div>
      <div><label>Ciudad</label><input id="dz-ciudad" maxlength="60" value="${esc(d.ciudad || '')}"></div>
      <div class="full"><button class="btn sec">Guardar datos</button></div></form></details>`
      : cc.deudor ? '' : '<div class="warn" style="margin-bottom:14px">El Gerente debe llenar los datos de Soporte Operativo antes de generar cuentas.</div>'}
    <form class="card" id="f-cc" style="margin-bottom:14px"><h2>Nueva cuenta de cobro</h2><div class="grid">
      ${campo ? '' : `<div class="full"><label>Persona</label><select id="cc-uid" required><option value="">Elige a la persona…</option>${gente.map(g => `<option value="${g.id}" ${g.id === cc.uid ? 'selected' : ''}>${esc(g.nombre)} · ${esc(g.cedula || '')}</option>`).join('')}</select></div>`}
      <div><label>Periodo desde</label><input type="date" id="cc-desde" value="${cc.desde}" required></div>
      <div><label>Periodo hasta</label><input type="date" id="cc-hasta" value="${cc.hasta}" required></div>
      <div class="full"><button class="btn sec">Consultar servicios</button></div></div>
      <div class="err" id="cc-err"></div></form>
    <div id="cc-previa"></div>
    <div class="card"><h2>Cuentas generadas</h2><div class="tw"><table><thead><tr><th>N.º</th>${campo ? '' : '<th>Persona</th>'}<th>Periodo</th><th>Generada</th><th class="num">Total</th><th>Estado</th><th></th></tr></thead><tbody>
      ${cc.lista.map(c => `<tr><td>${numCc(c.numero)}</td>${campo ? '' : `<td>${esc(c.datos.persona.nombre)}</td>`}<td>${diaCc(c.desde)} al ${diaCc(c.hasta)}</td><td>${fechaHora(c.creada)}</td><td class="num">${cop(c.total)}</td>
        <td><span class="pill ${c.anulada ? 'off' : 'ok'}" title="${c.anulada ? esc(c.anulada.motivo) : ''}">${c.anulada ? 'Anulada' : c.pagada ? 'Pagada' : 'Vigente'}</span></td>
        <td><button type="button" class="btn sec" data-ver="${c.id}">Ver / descargar</button>${jefe && !c.anulada && !c.pagada ? ` <button type="button" class="btn sec" data-anu="${c.id}">Anular</button>` : ''}</td></tr>`).join('')
        || `<tr><td colspan="${campo ? 6 : 7}" class="muted">Aún no hay cuentas de cobro.</td></tr>`}</tbody></table></div></div>`;
  if (jefe) $('#f-deu').onsubmit = async e => {
    e.preventDefault();
    const err = await intentar(async () => { await rpcCc('cuenta_deudor_guardar', { p_razon: $('#dz-razon').value, p_nit: $('#dz-nit').value, p_ciudad: $('#dz-ciudad').value }); });
    if (err) return toast(err);
    toast('Datos guardados'); vCuentas();
  };
  $('#f-cc').onsubmit = e => { e.preventDefault(); if (!campo) cc.uid = $('#cc-uid').value; cc.desde = $('#cc-desde').value; cc.hasta = $('#cc-hasta').value; consultarCc(); };
  // si cambia la persona o el periodo, lo consultado ya no vale
  $('#f-cc').onchange = () => { $('#cc-previa').innerHTML = ''; cc.previa = null; };
  document.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => abrirCuenta(cc.lista.find(c => String(c.id) === b.dataset.ver)));
  document.querySelectorAll('[data-anu]').forEach(b => b.onclick = async () => {
    const c = cc.lista.find(x => String(x.id) === b.dataset.anu);
    const motivo = prompt(`Anular la cuenta ${numCc(c.numero)} de ${c.datos.persona.nombre}. Sus servicios se podrán cobrar de nuevo y el número no se reutiliza.\n\nMotivo:`);
    if (!motivo || !motivo.trim()) return;
    const err = await intentar(async () => { await rpcCc('cuenta_anular', { p_id: c.id, p_motivo: motivo }); });
    if (err) return toast(err);
    toast('Cuenta anulada'); vCuentas();
  });
}

async function consultarCc() {
  const err = $('#cc-err'); err.textContent = '';
  try { cc.previa = await rpcCc('cuenta_previa', { p_uid: cc.uid || null, p_desde: cc.desde, p_hasta: cc.hasta }); }
  catch (e) { return err.textContent = mensajeError(e); }
  pintarPrevia();
}

function pintarPrevia() {
  const caja = $('#cc-previa'), p = cc.previa, campo = sesionActual().rol === 'sop_campo';
  if (!p.servicios.length) return caja.innerHTML = '<div class="card" style="margin-bottom:14px"><p class="muted" style="margin:0">No hay servicios aprobados sin cobrar en ese periodo.</p></div>';
  const sinValor = p.servicios.filter(s => s.valor == null).length, total = sumaCc(p.servicios), b = p.banco || {};
  caja.innerHTML = `<form class="card" id="f-gen" style="margin-bottom:14px"><h2>Detalle (${p.servicios.length} ${p.servicios.length === 1 ? 'servicio' : 'servicios'})</h2>
    <div class="tw"><table><thead><tr><th>Orden</th><th>Fecha</th><th>Cliente</th><th>Ciudad</th><th>Servicio</th><th class="num">Valor</th></tr></thead><tbody>
    ${p.servicios.map(s => `<tr><td>${esc(s.id)}</td><td>${diaCc(s.fecha)} ${esc(s.hora || '')}</td><td>${esc(s.cliente)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}</td>
      <td class="num">${s.valor != null ? cop(s.valor) : campo ? 'Sin valor' : `<input type="number" min="0" step="100" inputmode="numeric" id="cv-${s.id}" style="max-width:120px" placeholder="Sin valor"> <button type="button" class="btn sec" data-cv="${s.id}">Guardar</button>`}</td></tr>`).join('')}</tbody></table></div>
    <p style="font-size:18px;margin:10px 0"><b>Total a cobrar: ${cop(total)}</b></p>
    ${sinValor ? `<div class="warn">${sinValor} ${sinValor === 1 ? 'servicio no tiene' : 'servicios no tienen'} valor de pago. ${campo ? 'Pide a Soporte Operativo que lo defina.' : 'Escríbelo arriba'} antes de generar la cuenta.</div>` : ''}
    <h2 style="font-size:14px;margin:12px 0 4px">¿Dónde se consigna?</h2><div class="grid">
      <div><label>Banco o billetera</label><input id="cb-banco" maxlength="60" value="${esc(b.banco || '')}" placeholder="Bancolombia, Nequi…" required></div>
      <div><label>Tipo de cuenta</label><select id="cb-tipo" required>${opts(['AHORROS', 'CORRIENTE', 'DEPÓSITO ELECTRÓNICO'], b.tipo, 'Elige…')}</select></div>
      <div><label>Número de cuenta</label><input id="cb-num" inputmode="numeric" maxlength="30" value="${esc(b.numero || '')}" required></div>
      <div class="full"><button class="btn full" id="cc-gen" ${sinValor || !p.deudor ? 'disabled' : ''}>Generar cuenta de cobro</button></div></div>
    <div class="err" id="gen-err"></div></form>`;
  document.querySelectorAll('[data-cv]').forEach(btn => btn.onclick = async () => {
    const v = $('#cv-' + btn.dataset.cv).value;
    if (v === '' || Number(v) < 0) return toast('Escribe el valor a pagar.');
    const err = await intentar(async () => { await rpcCc('pago_cambiar', { p_id: btn.dataset.cv, p_uid: cc.uid, p_valor: Number(v) }); });
    if (err) return toast(err);
    toast('Valor guardado'); consultarCc();
  });
  $('#f-gen').onsubmit = async e => {
    e.preventDefault();
    const gen = $('#cc-gen'); gen.disabled = true; $('#gen-err').textContent = '';
    let id;
    try { id = await rpcCc('cuenta_crear', { p_uid: cc.uid || null, p_desde: cc.desde, p_hasta: cc.hasta, p_banco: $('#cb-banco').value, p_tipo: $('#cb-tipo').value, p_numero: $('#cb-num').value, p_total: total }); }
    catch (x) { gen.disabled = false; return $('#gen-err').textContent = mensajeError(x); }
    await vCuentas();
    const nueva = cc.lista.find(c => c.id === id);
    toast(nueva ? `Cuenta de cobro ${numCc(nueva.numero)} generada. Descárgala abajo.` : 'Cuenta de cobro generada.');
    if (nueva) abrirCuenta(nueva);   // si el navegador bloquea la ventana, queda en «Cuentas generadas»
  };
}

function htmlCuenta(c) {
  const { persona: p, banco: b, deudor: d, servicios } = c.datos;
  const fecha = fechaISO(c.creada);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cuenta de cobro ${numCc(c.numero)} - ${esc(p.nombre)}</title><style>
    body{font-family:Arial,Helvetica,sans-serif;color:#1b1b1b;margin:28px auto;max-width:720px;padding:0 14px;font-size:12px}
    h1{font-size:19px;margin:0;text-align:center}.der{text-align:right}.cen{text-align:center}.cen p{margin:3px 0}.g{font-size:15px;font-weight:bold}
    table{width:100%;border-collapse:collapse;margin:10px 0}th{background:#0b3d78;color:#fff;text-align:left;font-size:11px}th,td{border:1px solid #cdd8ee;padding:5px 6px;vertical-align:top}
    .n{text-align:right;white-space:nowrap}tr{page-break-inside:avoid}tr.tot td{font-weight:bold;background:#fdf0cf}.firma{margin-top:60px;page-break-inside:avoid}.firma div{border-top:1px solid #000;width:280px;padding-top:4px}
    .anu{color:#b42318;border:3px solid #b42318;padding:8px;text-align:center;font-weight:bold;margin:10px 0}
    .barra{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-bottom:18px}.barra button{font:bold 14px Arial,sans-serif;padding:10px 18px;border-radius:8px;border:2px solid #0b3d78;background:#0b3d78;color:#fff}.barra button.sec{background:#fff;color:#0b3d78}
    @media print{body{margin:14mm auto}.barra{display:none}}</style></head><body>
    <div class="barra"><span id="b-aviso"></span><button id="b-pdf">Descargar PDF</button><button id="b-imp" class="sec">Imprimir</button></div>
    <div id="hoja">
    <h1>CUENTA DE COBRO N.º ${numCc(c.numero)}</h1>
    <p class="der">${esc([p.ciudad, diaCc(fecha)].filter(Boolean).join(', '))}</p>
    ${c.anulada ? `<div class="anu">ANULADA: ${esc(c.anulada.motivo)} (${esc(c.anulada.por)})</div>` : ''}
    <div class="cen"><p class="g">${esc(d.razon)}</p><p>NIT ${esc(d.nit)}${d.ciudad ? ' · ' + esc(d.ciudad) : ''}</p>
      <p style="margin-top:14px"><b>DEBE A:</b></p><p class="g">${esc(p.nombre)}</p><p>C.C. ${esc(p.cedula || '')}</p>
      <p style="margin-top:14px"><b>LA SUMA DE:</b></p><p class="g">${cop(c.total)}</p><p>(${esc(enLetras(c.total).toUpperCase())} M/CTE)</p></div>
    <p><b>Por concepto de:</b> servicios prestados a ${esc(d.razon)} entre el ${diaCc(c.desde)} y el ${diaCc(c.hasta)}, según el siguiente detalle:</p>
    <table><thead><tr><th>Orden</th><th>Fecha y hora</th><th>Cliente</th><th>Ciudad</th><th>Servicio</th><th class="n">Valor</th></tr></thead><tbody>
    ${servicios.map(s => `<tr><td>${esc(s.id)}</td><td>${diaCc(s.fecha)}<br>${esc(s.hora || '')}</td><td>${esc(s.cliente)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}${s.lugar ? `<br><i>${esc(s.lugar)}</i>` : ''}</td><td class="n">${cop(s.valor)}</td></tr>`).join('')}
    <tr class="tot"><td colspan="5">TOTAL (${servicios.length} ${servicios.length === 1 ? 'servicio' : 'servicios'})</td><td class="n">${cop(c.total)}</td></tr></tbody></table>
    <p>Favor consignar en: <b>${esc(b.banco)}</b>, cuenta ${esc(b.tipo.toLowerCase())} N.º <b>${esc(b.numero)}</b>, a nombre de ${esc(p.nombre)}.</p>
    <div class="firma"><p>Cordialmente,</p><br><br><div><b>${esc(p.nombre)}</b><br>C.C. ${esc(p.cedula || '')}<br>Celular ${esc(p.celular || '')}</div></div>
    </div><script src="https://cdn.jsdelivr.net/npm/html2pdf.js@0.14.0/dist/html2pdf.bundle.min.js"><\/script></body></html>`;
}

function abrirCuenta(c) {
  const w = window.open('', '_blank');
  if (!w) return toast('El navegador bloqueó la ventana. Toca «Ver / descargar» en la lista.');
  w.document.open(); w.document.write(htmlCuenta(c)); w.document.close();
  const bPdf = w.document.getElementById('b-pdf'), aviso = w.document.getElementById('b-aviso');
  const nombre = `Cuenta de cobro ${numCc(c.numero)} - ${c.datos.persona.nombre}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
  w.document.getElementById('b-imp').onclick = () => { w.focus(); w.print(); };
  bPdf.onclick = async () => {
    if (!w.html2pdf) return aviso.textContent = 'Aún se está cargando la descarga. Espera unos segundos e intenta de nuevo.';
    bPdf.disabled = true; aviso.textContent = 'Generando PDF…';
    try {
      await w.html2pdf().set({ margin: 12, filename: nombre, image: { type: 'jpeg', quality: .95 }, html2canvas: { scale: 2 },
        jsPDF: { unit: 'mm', format: 'a4' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' } }).from(w.document.getElementById('hoja')).save();
      aviso.textContent = 'PDF descargado.';
    } catch (e) { aviso.textContent = 'No se pudo generar el PDF. Usa Imprimir y elige «Guardar como PDF».'; }
    bPdf.disabled = false;
  };
}
