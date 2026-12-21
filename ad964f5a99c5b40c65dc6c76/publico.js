// Formulario público (sin usuario) para las empresas de Soporte, y pantalla «Empresas y tarifas» del Gerente.
const urlBase = () => location.href.split('#')[0].split('?')[0];
async function rpcPublico(nombre, args) {
  const r = await sb.rpc(nombre, args);
  if (r.error && /could not find the function/i.test(r.error.message)) throw new Error('Falta ejecutar en Supabase la actualización 19 (formulario público).');
  return revisar(r);
}
function cajaPublica(cuerpo) {
  document.body.classList.add('sos');
  $('#root').innerHTML = `<div class="publico"><div class="logo-box sos-logo"><img src="logo-sos.jpg" alt="Soporte Operativo"></div>${cuerpo}</div>`;
}
const avisoPublico = (titulo, texto) => cajaPublica(`<div class="card"><h1>${titulo}</h1><p class="muted">${texto}</p></div>`);

// Enlace único: se escribe la empresa y desde 3 letras aparecen las que coinciden
function pintarBuscarEmpresa() {
  cajaPublica(`<div class="card"><h1>Solicitud de servicio</h1><p class="muted">Soporte Operativo</p>
    <label>Empresa *</label><input id="p-emp" autocomplete="off" maxlength="80" placeholder="Escribe al menos 3 letras" autofocus>
    <div id="p-sug" class="sugerencias"></div></div>`);
  let turno = 0;
  $('#p-emp').oninput = async () => {
    const texto = $('#p-emp').value.trim(), mio = ++turno, caja = $('#p-sug');
    if (texto.length < 3) return caja.innerHTML = '';
    let r;
    try { r = await rpcPublico('publico_buscar', { p_texto: texto }); } catch (e) { return caja.innerHTML = `<div class="warn">${esc(mensajeError(e))}</div>`; }
    if (mio !== turno) return;   // ya se escribió algo más
    caja.innerHTML = r.map(x => `<button type="button" data-token="${esc(x.token)}">${esc(x.nombre)}</button>`).join('')
      || '<p class="muted">No encontramos esa empresa. Comunícate con Soporte Operativo.</p>';
    caja.querySelectorAll('[data-token]').forEach(b => b.onclick = () => pintarPublico(b.dataset.token, true));
  };
}
async function pintarPublico(token, desdeBuscador) {
  cajaPublica('<div class="card"><p class="muted">Cargando…</p></div>');
  let emp;
  try { emp = await rpcPublico('publico_empresa', { p_token: token }); } catch (e) { return avisoPublico('No se pudo cargar', esc(mensajeError(e))); }
  if (!emp) return avisoPublico('Enlace no disponible', 'Este enlace no existe o fue desactivado. Comunícate con Soporte Operativo.');
  const tarCli = [...new Set(emp.servicios.map(s => s.cliente).filter(Boolean))];
  const ciudades = [...new Set(emp.servicios.map(s => s.ciudad))], hoy = fechaISO(Date.now());
  const campo = (etiqueta, id, attrs = '', ancho = '') => `<div class="${ancho}"><label>${etiqueta}</label><input id="${id}" ${attrs}></div>`;
  cajaPublica(`<form class="card" id="f-pub" novalidate><h1>Solicitud de servicio</h1><p class="muted">Soporte Operativo</p>
    <label>Empresa</label><div class="bar"><b style="font-size:16px">${esc(emp.nombre)}</b>${desdeBuscador ? '<button type="button" class="btn sec" id="p-otra">Cambiar</button>' : ''}</div>
    <div class="grid">
      ${campo('Tu nombre *', 'p-contacto', 'maxlength="120" autocomplete="name"')}${campo('Celular *', 'p-celular', 'type="tel" maxlength="20" autocomplete="tel"')}
      ${campo('Correo *', 'p-correo', 'type="email" maxlength="120" autocomplete="email"')}${tarCli.length > 1 ? `<div><label>Cliente *</label><select id="p-ctar">${opts(tarCli, '', 'Selecciona el cliente…')}</select></div>` : campo('Cliente o sede <span class="muted">(opcional)</span>', 'p-cliente', 'maxlength="120"')}
      <div><label>Ciudad *</label><select id="p-ciudad">${opts(ciudades, '', 'Selecciona la ciudad…')}</select></div>
      <div><label>Tipo de servicio *</label><select id="p-servicio" disabled></select></div>
      <div class="full" id="p-otro-box" hidden><label>Describe el servicio *</label><input id="p-otro" maxlength="160" placeholder="Escribe el servicio que necesitas"></div>
      <div class="full" id="p-valor"></div>
      ${campo('N.º de auxiliares *', 'p-num', 'type="number" min="1" max="99" inputmode="numeric"')}${campo('Fecha del servicio *', 'p-fecha', `type="date" min="${hoy}"`)}
      ${campo('Hora *', 'p-hora', 'type="time"')}
      <div><label>Placa o bodega *</label><select id="p-tipo">${opts(['PLACA', 'BODEGA'], '', 'Selecciona…')}</select></div>
      <div id="p-veh-box" hidden><label>Tipo de vehículo *</label><select id="p-veh">${opts(VEHICULOS, '', 'Selecciona el vehículo…')}</select></div>
      ${campo('Placa o nombre de la bodega *', 'p-ref', 'maxlength="60"')}
      ${campo('Lugar de actividad *', 'p-lugar', 'maxlength="120"', 'full')}
      ${campo('N.º de manifiesto <span class="muted">(opcional)</span>', 'p-man', 'maxlength="40"', 'full')}
      <div class="full"><label>Observaciones <span class="muted">(opcional)</span></label><textarea id="p-obs" rows="3" maxlength="500"></textarea></div>
    </div>
    <input class="trampa" id="p-web" tabindex="-1" autocomplete="off" aria-hidden="true">
    <button class="btn full grande">Enviar solicitud</button><div class="err" id="p-err"></div></form>`);
  if (desdeBuscador) $('#p-otra').onclick = pintarBuscarEmpresa;
  const v = id => $('#' + id).value.trim();
  const delCliente = s => !s.cliente || tarCli.length <= 1 || s.cliente === v('p-ctar');
  const elegido = () => emp.servicios.find(s => delCliente(s) && s.ciudad === v('p-ciudad') && s.servicio === v('p-servicio'));
  const valor = () => {
    const s = v('p-servicio') === 'OTRO' ? { porCotizar: true } : elegido(), n = Number(v('p-num'));
    $('#p-otro-box').hidden = v('p-servicio') !== 'OTRO';
    $('#p-valor').innerHTML = s?.porCotizar ? '<div class="info">Este servicio se cotiza: Soporte te enviará la tarifa a tu enlace de seguimiento para que la apruebes.</div>' : s && s.tarifa != null ? `<div class="info">Tarifa por auxiliar: <b>${cop(s.tarifa)}</b>${n >= 1 ? ` · Total (${n}): <b>${cop(s.tarifa * n)}</b>` : ''} <span class="muted">sin IVA</span></div>` : '';
  };
  $('#p-ciudad').onchange = () => {
    const lista = [...new Set(emp.servicios.filter(s => delCliente(s) && s.ciudad === v('p-ciudad')).map(s => s.servicio))];
    if (v('p-ciudad')) lista.push('OTRO');
    $('#p-servicio').disabled = !lista.length;
    $('#p-servicio').innerHTML = opts(lista, '', 'Selecciona el servicio…');
    valor();
  };
  if ($('#p-ctar')) $('#p-ctar').onchange = () => $('#p-ciudad').onchange();
  $('#p-servicio').onchange = valor; $('#p-num').oninput = valor;
  $('#p-tipo').onchange = () => { $('#p-veh-box').hidden = v('p-tipo') !== 'PLACA'; };
  $('#f-pub').onsubmit = async e => {
    e.preventDefault();
    if ($('#p-web').value) return;   // campo invisible: solo lo llenan programas automáticos
    const d = { contacto: v('p-contacto'), celular: v('p-celular'), correo: v('p-correo'), cliente: tarCli.length > 1 ? v('p-ctar') : v('p-cliente'), clienteTarifa: tarCli.length > 1 ? v('p-ctar') : '', ciudad: v('p-ciudad'), servicio: v('p-servicio'), otro: v('p-servicio') === 'OTRO' ? v('p-otro') : '',
      numAux: v('p-num'), fecha: v('p-fecha'), hora: v('p-hora'), tipoRef: v('p-tipo'), vehiculo: v('p-tipo') === 'PLACA' ? v('p-veh') : '',
      referencia: v('p-tipo') === 'PLACA' ? v('p-ref').toUpperCase().replace(/[^A-Z0-9]/g, '') : v('p-ref'), lugar: v('p-lugar'), manifiesto: v('p-man'), observaciones: v('p-obs') };
    const falta = ['contacto', 'celular', 'correo', 'ciudad', 'servicio', 'numAux', 'fecha', 'hora', 'tipoRef', 'referencia', 'lugar'].some(k => !d[k]) || (d.tipoRef === 'PLACA' && !d.vehiculo) || (tarCli.length > 1 && !d.cliente) || (d.servicio === 'OTRO' && !d.otro);
    if (falta) return $('#p-err').textContent = 'Completa todos los campos marcados con *.';
    const boton = $('#f-pub button'); boton.disabled = true; $('#p-err').textContent = '';
    try {
      const seg = await rpcPublico('publico_solicitar', { p_token: token, p: d });
      const enlace = urlBase() + '?s=' + seg;
      cajaPublica(`<div class="card"><h1>✅ Solicitud enviada</h1><p>Soporte Operativo la va a revisar.</p>
        <p><b>Guarda este enlace</b> para saber en qué va y responder si te proponen un cambio. No se envía por correo.</p>
        <div class="info" style="word-break:break-all">${esc(enlace)}</div>
        <button class="btn full" id="p-copiar">Copiar enlace</button>
        <a class="btn sec" style="width:100%;margin-top:10px" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Seguimiento de mi solicitud: ' + enlace)}">Guardarlo en WhatsApp</a>
        <a class="btn sec" style="width:100%;margin-top:10px" href="${esc(enlace)}">Ver estado</a></div>`);
      $('#p-copiar').onclick = async () => { try { await navigator.clipboard.writeText(enlace); toast('Enlace copiado'); } catch (err) { prompt('Copia el enlace:', enlace); } };
    } catch (err) { boton.disabled = false; $('#p-err').textContent = mensajeError(err); }
  };
}

async function pintarEstadoPublico(seg) {
  cajaPublica('<div class="card"><p class="muted">Cargando…</p></div>');
  let s;
  try { s = await rpcPublico('publico_estado', { p_seg: seg }); } catch (e) { return avisoPublico('No se pudo cargar', esc(mensajeError(e))); }
  if (!s) return avisoPublico('Enlace no válido', 'No encontramos esta solicitud.');
  const aceptada = ['ACEPTADA', 'CAMBIOS_ACEPTADOS'].includes(s.estado);
  const [texto, clase] = s.anulada ? ['No se atenderá', 'off'] : s.aprobado || s.cerrado ? ['Servicio realizado', 'ok'] : aceptada ? ['Aceptada', 'ok']
    : s.estado === 'CAMBIOS' ? [s.cotizacion ? 'Aprueba la tarifa' : 'Te proponen un cambio', 'pend'] : ['En revisión', 'pend'];
  cajaPublica(`<div class="card"><div class="bar"><h1>Solicitud ${esc(s.id)}</h1><span class="pill ${clase}">${texto}</span></div>
    <table class="kv"><tr><td>Empresa</td><td>${esc(s.empresa)} · ${esc(s.cliente)}</td></tr><tr><td>Servicio</td><td><b>${esc(s.servicio)}</b></td></tr><tr><td>Ciudad</td><td>${esc(s.ciudad)} · ${esc(s.lugar)}</td></tr>
      <tr><td>Cuándo</td><td>${esc(s.fecha)} ${esc(s.hora)}</td></tr><tr><td>Auxiliares</td><td>${s.numAux}</td></tr></table>
    ${s.anulada ? `<div class="warn">${esc(s.motivo)}</div>` : ''}
    ${s.cambioServicio && !s.anulada ? `<div class="info">Soporte propone cambiar el servicio:<br>${esc(s.cambioServicio.anterior)} → <b>${esc(s.cambioServicio.servicio)}</b><br>Total con el cambio: <b>${cop(s.cambioServicio.tarifa * s.numAux)}</b> <span class="muted">sin IVA</span><br>${esc(s.cambioServicio.observacion)}</div>
      <button class="btn full" data-rs="1">Aprobar el cambio</button><button class="btn sec" style="width:100%;margin-top:10px" data-rs="">No aprobar</button>` : ''}
    ${s.estado === 'CAMBIOS' && !s.anulada ? `<div class="info">${s.cotizacion ? `Tarifa por auxiliar: <b>${cop(s.cotizacion)}</b><br>Total por ${s.propuesta}: <b>${cop(s.cotizacion * s.propuesta)}</b> <span class="muted">sin IVA</span>` : `Soporte puede atender con <b>${s.propuesta}</b> auxiliares.`}<br>${esc(s.observacion)}</div>
      <button class="btn full" data-r="ACEPTAR">${s.cotizacion ? 'Aprobar la tarifa' : 'Aceptar el cambio'}</button><button class="btn sec" style="width:100%;margin-top:10px" data-r="RECHAZAR">No aceptar</button>` : ''}
    <button class="btn sec" style="width:100%;margin-top:14px" onclick="location.reload()">Actualizar</button></div>`);
  document.querySelectorAll('[data-rs]').forEach(b => b.onclick = async () => {
    if (!b.dataset.rs && !confirm('¿No aprobar el cambio? El servicio sigue como lo pediste.')) return;
    b.disabled = true;
    try { await rpcPublico('publico_responder_servicio', { p_seg: seg, p_ok: !!b.dataset.rs }); pintarEstadoPublico(seg); }
    catch (e) { b.disabled = false; toast(mensajeError(e)); }
  });
  document.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    if (b.dataset.r === 'RECHAZAR' && !confirm('¿No aceptar el cambio? Soporte decidirá si atiende lo que pediste.')) return;
    b.disabled = true;
    try { await rpcPublico('publico_responder', { p_seg: seg, p_accion: b.dataset.r }); pintarEstadoPublico(seg); }
    catch (e) { b.disabled = false; toast(mensajeError(e)); }
  });
}

// ---------- Tarifario y empresas (Gerente y administrador) ----------
const COLS_TAR = ['COMPAÑÍA', 'CLIENTE', 'TIPO DE SERVICIO', 'REGIONAL', 'TARIFA', 'COSTO'];
let cargaTar = null;
function descargarTarifario() {
  const ws = XLSX.utils.aoa_to_sheet([COLS_TAR, ...TARIFARIO.map(t => [t.compania, t.cliente, t.servicio, t.regional, Number(t.tarifa), t.costo == null ? '' : Number(t.costo)])]);
  ws['!cols'] = [{ wch: 26 }, { wch: 26 }, { wch: 52 }, { wch: 18 }, { wch: 14 }, { wch: 14 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'TARIFARIO');
  if (GENERALES.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['TIPO DE SERVICIO'], ...GENERALES.map(g => [g])]), 'GENERAL');
  XLSX.writeFile(wb, TARIFARIO.length ? `Tarifario Soporte ${fechaISO(Date.now())}.xlsx` : 'Plantilla tarifario Soporte.xlsx');
}
// Acepta «$ 69.500», 69500 o vacío
const aValor = v => typeof v === 'number' ? v : String(v).trim() === '' ? null : Number(String(v).replace(/[$\s.]/g, '').replace(',', '.'));
function leerTarifario(filas) {
  const h = filas.findIndex(f => f.some(c => llave(c).startsWith('COMPA')));
  if (h < 0) return { error: 'No encuentro la fila de encabezados (COMPAÑÍA, CLIENTE, TIPO DE SERVICIO, REGIONAL, TARIFA, COSTO).' };
  const col = nombre => filas[h].findIndex(c => llave(c).startsWith(nombre));
  const i = { compania: col('COMPA'), cliente: col('CLIENTE'), servicio: col('TIPO'), regional: col('REGIONAL'), tarifa: col('TARIFA'), costo: col('COSTO') };
  const falta = ['compania', 'cliente', 'servicio', 'regional', 'tarifa'].filter(k => i[k] < 0);
  if (falta.length) return { error: 'Faltan columnas: ' + falta.join(', ') };
  const rows = [], errores = [];
  filas.slice(h + 1).forEach((f, n) => {
    const t = k => String(f[i[k]] ?? '').replace(/\s+/g, ' ').trim();
    if (!['compania', 'cliente', 'servicio', 'regional', 'tarifa'].some(k => t(k))) return;
    const tarifa = aValor(f[i.tarifa] ?? ''), costo = i.costo < 0 ? null : aValor(f[i.costo] ?? '');
    if (!t('compania') && !t('servicio')) return;   // filas de adorno
    if (!t('compania') || !t('servicio') || !t('regional') || !(tarifa >= 0) || tarifa === null || (costo !== null && !(costo >= 0))) errores.push(`Fila ${h + n + 2}: faltan datos o un valor no es un número`);
    else rows.push({ compania: t('compania'), cliente: t('cliente') || t('compania'), servicio: t('servicio'), regional: t('regional'), tarifa: String(tarifa), costo: costo === null ? '' : String(costo) });
  });
  return errores.length ? { error: 'No se cargó nada:<br>' + errores.slice(0, 15).map(esc).join('<br>') } : { rows };
}
async function vEmpresas() {
  if (!['admin', 'sop_coord'].includes(sesionActual().rol)) { vista = primeraVista(); return pintarApp(); }
  const general = urlBase() + '?solicitar';
  $('#main').innerHTML = `<div class="card"><h1>Tarifas y empresas</h1>
    <p class="muted">El tarifario define los servicios y valores de Integra, Orion y las demás empresas. El <b>costo</b> es lo que se le paga al personal. Al cargar se <b>reemplazan las tarifas</b> de las compañías que incluya el archivo.</p>
    <div class="bar" style="justify-content:flex-start;margin-top:12px"><button class="btn sec" id="em-plantilla">1. Descargar ${TARIFARIO.length ? 'el tarifario actual' : 'la plantilla'}</button>
      <label style="margin:0">2. Subirlo actualizado</label><input id="em-file" type="file" accept=".xlsx,.xls,.csv" style="max-width:340px"></div>
    <div id="em-res" style="margin-top:10px"></div></div>
    <div class="card"><h2>Enlace único para las empresas</h2><div class="info" style="word-break:break-all;margin-top:0">${esc(general)}</div>
      <div class="bar" style="justify-content:flex-start;margin-top:8px"><button class="btn" data-copiar="${esc(general)}">Copiar enlace</button>
      <a class="btn sec" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Para solicitar servicios a Soporte Operativo: ' + general)}">Enviar por WhatsApp</a></div>
      <div id="em-lista"><p class="muted">Cargando…</p></div></div>
    <div class="card"><h2>Servicios generales (${GENERALES.length})</h2><p class="muted">Los puede pedir cualquier cliente que no los tenga; el Gerente les pone tarifa. Salen de la hoja GENERAL.</p>${GENERALES.map(g => `<span class="chip">${esc(g)}</span>`).join(' ')}</div>
    <div class="card"><h2>Tarifario vigente (${TARIFARIO.length})</h2><div class="tw"><table><thead><tr><th>Compañía</th><th>Cliente</th><th>Tipo de servicio</th><th>Regional</th><th class="num">Tarifa</th><th class="num">Costo</th><th>Acciones</th></tr></thead><tbody>
      ${TARIFARIO.map(t => `<tr><td>${esc(t.compania)}</td><td>${esc(t.cliente)}</td><td>${esc(t.servicio)}${t.origen === 'cotizada' ? ' <span class="pill">Cotizada</span>' : ''}</td><td>${esc(t.regional)}</td><td class="num">${cop(t.tarifa)}</td><td class="num">${t.costo == null ? '—' : cop(t.costo)}</td><td><button class="btn sec" data-editar="${t.id}">Modificar</button> <button class="btn sec danger" data-quitar-tar="${t.id}">Eliminar</button></td></tr>`).join('')
        || '<tr><td colspan="7" class="muted">Aún no se ha cargado. Si ya lo cargaste, falta ejecutar en Supabase la actualización 22.</td></tr>'}</tbody></table></div></div>`;
  enlazarImagenes();   // botón «Copiar enlace»
  $('#em-plantilla').onclick = descargarTarifario;
  document.querySelectorAll('[data-editar]').forEach(b => b.onclick = () => ventanaTarifa(b.dataset.editar));
  document.querySelectorAll('[data-quitar-tar]').forEach(b => b.onclick = async () => {
    const t = TARIFARIO.find(x => String(x.id) === b.dataset.quitarTar);
    if (!t) return toast('Falta ejecutar en Supabase la actualización 25 (modificar tarifas).');
    if (!confirm(`¿Eliminar la tarifa de ${t.compania} · ${t.cliente}?\n${t.servicio} (${t.regional}) ${cop(t.tarifa)}`)) return;
    const err = await intentar(async () => { await rpcTar('tarifa_borrar', { p_id: t.id }); await sincronizar().catch(() => {}); });
    if (err) return toast(err);
    toast('Tarifa eliminada'); vEmpresas();
  });
  $('#em-file').onchange = async ev => {
    const file = ev.target.files[0]; if (!file) return;
    const mal = m => { cargaTar = null; $('#em-res').innerHTML = `<div class="warn">${m}</div>`; };
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const r = leerTarifario(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }));
      if (r.error) return mal(r.error);
      if (!r.rows.length || r.rows.length > 5000) return mal('El archivo debe tener entre 1 y 5000 filas.');
      cargaTar = r.rows;
      const hg = wb.SheetNames.find(n => llave(n) === 'GENERAL');
      const generales = hg ? XLSX.utils.sheet_to_json(wb.Sheets[hg], { header: 1, defval: '' }).map(f => String(f[0] ?? '').trim()).filter(x => x && !llave(x).startsWith('TIPO DE SE')) : [];
      const sinCosto = cargaTar.filter(x => x.costo === '').length, comp = [...new Set(cargaTar.map(x => llave(x.compania)))];
      $('#em-res').innerHTML = `<div class="info">${cargaTar.length} tarifa(s) de ${comp.length} compañía(s): ${esc(comp.join(', '))}.${generales.length ? ` Más ${generales.length} servicio(s) generales.` : ''}${sinCosto ? `<br>⚠️ ${sinCosto} sin costo: el personal quedará sin valor de pago en esos servicios.` : ''}</div><button class="btn" id="em-ok" style="margin-top:8px">Cargar tarifario</button>`;
      $('#em-ok').onclick = async () => {
        $('#em-ok').disabled = true;
        const err = await intentar(async () => { await rpcTar('tarifario_cargar', { p: cargaTar }); if (generales.length) await rpcTar('generales_cargar', { p: generales }); await sincronizar().catch(() => {}); });
        if (err) { $('#em-ok').disabled = false; return toast(err); }
        cargaTar = null; toast('Tarifario cargado'); vEmpresas();
      };
    } catch (e) { mal('No se pudo leer el archivo. Usa un .xlsx.'); }
  };
  let empresas;
  try { empresas = revisar(await sb.from('sop_empresas').select('*').order('nombre')); }
  catch (e) { const l = $('#em-lista'); if (l) l.innerHTML = `<div class="warn">${esc(mensajeError(e))}</div>`; return; }
  const lista = $('#em-lista'); if (!lista || vista !== 'empresas') return;
  lista.innerHTML = empresas.map(e => { const n = tarifarioDe(e.nombre).length, url = urlBase() + '?e=' + e.token;
    return `<div class="empresa"><div class="bar"><b style="font-size:16px">${esc(e.nombre)}</b><span class="pill ${e.activa ? 'ok' : 'off'}">${e.activa ? 'Activa' : 'Desactivada'}</span></div>
      <div class="muted" style="margin:4px 0">${n} tarifa(s)</div>
      <div class="bar" style="justify-content:flex-start"><button class="btn sec" data-copiar="${esc(url)}">Copiar su enlace directo</button>
        <button class="btn sec" data-em="activa" data-id="${e.id}" data-v="${e.activa ? '' : '1'}">${e.activa ? 'Desactivar' : 'Activar'}</button>
        <button class="btn sec" data-em="ver" data-id="${e.id}" data-v="${e.ver_tarifas ? '' : '1'}">${e.ver_tarifas ? '👁 Ve las tarifas · ocultar' : 'Tarifas ocultas · mostrar'}</button>
        <button class="btn sec" data-em="copiar" data-id="${e.id}" data-n="${esc(e.nombre)}">Copiar tarifas de Integra</button>
        <button class="btn sec danger" data-em="nuevo" data-id="${e.id}">Cambiar enlace</button>
        <button class="btn sec danger" data-em="borrar" data-id="${e.id}" data-n="${esc(e.nombre)}">Borrar empresa</button></div></div>`; }).join('')
    || '<p class="muted">Aún no hay empresas externas. Aparecen al cargar el tarifario.</p>';
  enlazarImagenes();
  document.querySelectorAll('[data-em]').forEach(b => b.onclick = async () => {
    const t = b.dataset.em, id = b.dataset.id;
    if (t === 'nuevo' && !confirm('¿Cambiar el enlace? El enlace anterior deja de funcionar.')) return;
    if (t === 'borrar' && !confirm(`¿Borrar la empresa ${b.dataset.n} y sus tarifas? No se puede recuperar. Las solicitudes que ya envió no se borran.`)) return;
    if (t === 'copiar' && !confirm(`¿Reemplazar las tarifas de ${b.dataset.n} por las de Integra?`)) return;
    const err = await intentar(async () => {
      if (t === 'borrar') await rpcTar('empresa_borrar', { p_id: id });
      else if (t === 'copiar') await rpcTar('empresa_copiar_integra', { p_id: id });
      else await rpcPublico('empresa_ajustar', { p_id: id, p_activa: t === 'activa' ? !!b.dataset.v : null, p_ver: t === 'ver' ? !!b.dataset.v : null, p_nuevo_enlace: t === 'nuevo' });
      await sincronizar().catch(() => {});
    });
    if (err) return toast(err);
    vEmpresas();
  });
}
function ventanaTarifa(id) {
  const t = TARIFARIO.find(x => String(x.id) === id);
  if (!t) return toast('Falta ejecutar en Supabase la actualización 25 (modificar tarifas).');
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<form class="card" style="width:100%;max-width:440px;margin:auto"><h1>Modificar tarifa</h1>
    <p class="muted">${esc(t.compania)} · ${esc(t.cliente)}<br>${esc(t.servicio)} · ${esc(t.regional)}</p>
    <label>Tarifa por auxiliar $ *</label><input id="tm-t" type="number" min="0" step="any" inputmode="numeric" value="${Number(t.tarifa)}" required>
    <label>Costo (pago al personal) $</label><input id="tm-c" type="number" min="0" step="any" inputmode="numeric" value="${t.costo == null ? '' : Number(t.costo)}">
    <div class="err" id="tm-err"></div>
    <div class="bar" style="margin-top:10px"><button type="button" class="btn sec" id="tm-x">Cancelar</button><button class="btn" id="tm-ok">Guardar</button></div></form>`;
  document.body.appendChild(m);
  m.querySelector('#tm-x').onclick = () => m.remove();
  m.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const b = m.querySelector('#tm-ok'); b.disabled = true;
    const c = m.querySelector('#tm-c').value;
    const err = await intentar(async () => { await rpcTar('tarifa_guardar', { p_id: t.id, p_tarifa: Number(m.querySelector('#tm-t').value), p_costo: c === '' ? null : Number(c) }); await sincronizar().catch(() => {}); });
    if (err) { b.disabled = false; return m.querySelector('#tm-err').textContent = err; }
    m.remove(); toast('Tarifa actualizada'); vEmpresas();
  };
}
async function rpcTar(nombre, args) {
  const r = await sb.rpc(nombre, args);
  if (r.error && /could not find the function/i.test(r.error.message)) throw new Error('Falta ejecutar en Supabase la actualización ' + (/^tarifa_/.test(nombre) ? '25 (modificar tarifas).' : '22 (tarifario y pagos).'));
  return revisar(r);
}
