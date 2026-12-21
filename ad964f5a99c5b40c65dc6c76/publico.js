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
  const ciudades = [...new Set(emp.servicios.map(s => s.ciudad))], hoy = fechaISO(Date.now());
  const campo = (etiqueta, id, attrs = '', ancho = '') => `<div class="${ancho}"><label>${etiqueta}</label><input id="${id}" ${attrs}></div>`;
  cajaPublica(`<form class="card" id="f-pub" novalidate><h1>Solicitud de servicio</h1><p class="muted">Soporte Operativo</p>
    <label>Empresa</label><div class="bar"><b style="font-size:16px">${esc(emp.nombre)}</b>${desdeBuscador ? '<button type="button" class="btn sec" id="p-otra">Cambiar</button>' : ''}</div>
    <div class="grid">
      ${campo('Tu nombre *', 'p-contacto', 'maxlength="120" autocomplete="name"')}${campo('Celular *', 'p-celular', 'type="tel" maxlength="20" autocomplete="tel"')}
      ${campo('Correo *', 'p-correo', 'type="email" maxlength="120" autocomplete="email"')}${campo('Cliente o sede <span class="muted">(opcional)</span>', 'p-cliente', 'maxlength="120"')}
      <div><label>Ciudad *</label><select id="p-ciudad">${opts(ciudades, '', 'Selecciona la ciudad…')}</select></div>
      <div><label>Tipo de servicio *</label><select id="p-servicio" disabled></select></div>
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
  const elegido = () => emp.servicios.find(s => s.ciudad === v('p-ciudad') && s.servicio === v('p-servicio'));
  const valor = () => {
    const s = elegido(), n = Number(v('p-num'));
    $('#p-valor').innerHTML = s && s.tarifa != null ? `<div class="info">Tarifa por auxiliar: <b>${cop(s.tarifa)}</b>${n >= 1 ? ` · Total (${n}): <b>${cop(s.tarifa * n)}</b>` : ''} <span class="muted">sin IVA</span></div>` : '';
  };
  $('#p-ciudad').onchange = () => {
    const lista = emp.servicios.filter(s => s.ciudad === v('p-ciudad')).map(s => s.servicio);
    $('#p-servicio').disabled = !lista.length;
    $('#p-servicio').innerHTML = opts(lista, lista.length === 1 ? lista[0] : '', 'Selecciona el servicio…');
    valor();
  };
  $('#p-servicio').onchange = valor; $('#p-num').oninput = valor;
  $('#p-tipo').onchange = () => { $('#p-veh-box').hidden = v('p-tipo') !== 'PLACA'; };
  $('#f-pub').onsubmit = async e => {
    e.preventDefault();
    if ($('#p-web').value) return;   // campo invisible: solo lo llenan programas automáticos
    const d = { contacto: v('p-contacto'), celular: v('p-celular'), correo: v('p-correo'), cliente: v('p-cliente'), ciudad: v('p-ciudad'), servicio: v('p-servicio'),
      numAux: v('p-num'), fecha: v('p-fecha'), hora: v('p-hora'), tipoRef: v('p-tipo'), vehiculo: v('p-tipo') === 'PLACA' ? v('p-veh') : '',
      referencia: v('p-tipo') === 'PLACA' ? v('p-ref').toUpperCase().replace(/[^A-Z0-9]/g, '') : v('p-ref'), lugar: v('p-lugar'), manifiesto: v('p-man'), observaciones: v('p-obs') };
    const falta = ['contacto', 'celular', 'correo', 'ciudad', 'servicio', 'numAux', 'fecha', 'hora', 'tipoRef', 'referencia', 'lugar'].some(k => !d[k]) || (d.tipoRef === 'PLACA' && !d.vehiculo);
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
    : s.estado === 'CAMBIOS' ? ['Te proponen un cambio', 'pend'] : ['En revisión', 'pend'];
  cajaPublica(`<div class="card"><div class="bar"><h1>Solicitud ${esc(s.id)}</h1><span class="pill ${clase}">${texto}</span></div>
    <table class="kv"><tr><td>Empresa</td><td>${esc(s.empresa)} · ${esc(s.cliente)}</td></tr><tr><td>Servicio</td><td><b>${esc(s.servicio)}</b></td></tr><tr><td>Ciudad</td><td>${esc(s.ciudad)} · ${esc(s.lugar)}</td></tr>
      <tr><td>Cuándo</td><td>${esc(s.fecha)} ${esc(s.hora)}</td></tr><tr><td>Auxiliares</td><td>${s.numAux}</td></tr></table>
    ${s.anulada ? `<div class="warn">${esc(s.motivo)}</div>` : ''}
    ${s.estado === 'CAMBIOS' && !s.anulada ? `<div class="info">Soporte puede atender con <b>${s.propuesta}</b> auxiliares.<br>${esc(s.observacion)}</div>
      <button class="btn full" data-r="ACEPTAR">Aceptar el cambio</button><button class="btn sec" style="width:100%;margin-top:10px" data-r="RECHAZAR">No aceptar</button>` : ''}
    <button class="btn sec" style="width:100%;margin-top:14px" onclick="location.reload()">Actualizar</button></div>`);
  document.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    if (b.dataset.r === 'RECHAZAR' && !confirm('¿No aceptar el cambio? Soporte decidirá si atiende lo que pediste.')) return;
    b.disabled = true;
    try { await rpcPublico('publico_responder', { p_seg: seg, p_accion: b.dataset.r }); pintarEstadoPublico(seg); }
    catch (e) { b.disabled = false; toast(mensajeError(e)); }
  });
}

// ---------- Empresas y tarifas (Gerente y administrador) ----------
const COLS_EMP = ['Empresa', 'Ciudad', 'Tipo de servicio', 'Tarifa por auxiliar'];
let cargaEmp = null;
function plantillaEmpresas() {
  const ws = XLSX.utils.aoa_to_sheet([COLS_EMP]); ws['!cols'] = [{ wch: 36 }, { wch: 24 }, { wch: 52 }, { wch: 20 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'TARIFAS');
  XLSX.writeFile(wb, 'Plantilla empresas y tarifas - Soporte.xlsx');
}
async function vEmpresas() {
  if (!['admin', 'sop_coord'].includes(sesionActual().rol)) { vista = primeraVista(); return pintarApp(); }
  $('#main').innerHTML = `<div class="card"><h1>Empresas y tarifas</h1>
    <p class="muted">Comparte el <b>enlace único</b>: cada empresa escribe su nombre y pide sin usuario. Al cargar el archivo se <b>reemplazan las tarifas</b> de las empresas que incluya.</p>
    <div class="info" style="word-break:break-all">${esc(urlBase() + '?solicitar')}</div>
    <div class="bar" style="justify-content:flex-start;margin-top:8px"><button class="btn" data-copiar="${esc(urlBase() + '?solicitar')}">Copiar enlace único</button>
      <a class="btn sec" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Para solicitar servicios a Soporte Operativo: ' + urlBase() + '?solicitar')}">Enviar por WhatsApp</a></div>
    <div class="bar" style="justify-content:flex-start;margin-top:12px"><button class="btn sec" id="em-plantilla">1. Descargar plantilla</button>
      <label style="margin:0">2. Subirla llena</label><input id="em-file" type="file" accept=".xlsx,.xls,.csv" style="max-width:340px"></div>
    <div id="em-res" style="margin-top:10px"></div></div><div class="card"><div id="em-lista"><p class="muted">Cargando…</p></div></div>`;
  enlazarImagenes();
  $('#em-plantilla').onclick = plantillaEmpresas;
  $('#em-file').onchange = async ev => {
    const file = ev.target.files[0]; if (!file) return;
    const mal = m => { cargaEmp = null; $('#em-res').innerHTML = `<div class="warn">${m}</div>`; };
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const filas = XLSX.utils.sheet_to_json(wb.Sheets['TARIFAS'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
      if (sinAcento(filas[0]?.[0]) !== 'EMPRESA') return mal('El archivo no es la plantilla. Descárgala en el paso 1.');
      const datos = filas.slice(1).map((f, i) => ({ n: i + 2, f })).filter(x => x.f.slice(0, 4).some(c => String(c).trim() !== ''));
      if (!datos.length || datos.length > 3000) return mal('El archivo debe tener entre 1 y 3000 filas.');
      const filasOk = [], errores = [];
      datos.forEach(({ n, f }) => {
        const [empresa, ciudad, servicio] = [0, 1, 2].map(i => String(f[i] ?? '').trim());
        const tarifa = typeof f[3] === 'number' ? f[3] : Number(String(f[3]).replace(/[$\s.]/g, '').replace(',', '.'));
        if (!empresa || !ciudad || !servicio || String(f[3]).trim() === '' || !(tarifa >= 0)) errores.push(`Fila ${n}: faltan datos o la tarifa no es un número`);
        else if (/^(INTEGRA|ORION)/.test(sinAcento(empresa))) errores.push(`Fila ${n}: Integra y Orion usan el flujo normal`);
        else filasOk.push({ empresa, ciudad, servicio, tarifa: String(tarifa) });
      });
      if (errores.length) return mal('No se cargó nada:<br>' + errores.slice(0, 15).map(esc).join('<br>'));
      cargaEmp = filasOk;
      $('#em-res').innerHTML = `<div class="info">${filasOk.length} tarifa(s) de ${new Set(filasOk.map(x => sinAcento(x.empresa))).size} empresa(s).</div><button class="btn" id="em-ok" style="margin-top:8px">Cargar</button>`;
      $('#em-ok').onclick = async () => {
        $('#em-ok').disabled = true;
        const err = await intentar(async () => { await rpcPublico('empresas_cargar', { p: cargaEmp }); });
        if (err) { $('#em-ok').disabled = false; return toast(err); }
        cargaEmp = null; toast('Empresas y tarifas cargadas'); vEmpresas();
      };
    } catch (e) { mal('No se pudo leer el archivo. Usa la plantilla en formato .xlsx.'); }
  };
  let empresas, tarifas;
  try {
    empresas = revisar(await sb.from('sop_empresas').select('*').order('nombre'));
    tarifas = revisar(await sb.from('sop_tarifas').select('*').order('ciudad'));
  } catch (e) { const l = $('#em-lista'); if (l) l.innerHTML = `<div class="warn">${/sop_empresas|schema cache/i.test(e.message) ? 'Falta ejecutar en Supabase la actualización 19 (formulario público).' : esc(mensajeError(e))}</div>`; return; }
  const lista = $('#em-lista'); if (!lista || vista !== 'empresas') return;
  lista.innerHTML = empresas.map(e => { const t = tarifas.filter(x => x.empresa_id === e.id), url = urlBase() + '?e=' + e.token;
    return `<div class="empresa"><div class="bar"><b style="font-size:16px">${esc(e.nombre)}</b><span class="pill ${e.activa ? 'ok' : 'off'}">${e.activa ? 'Enlace activo' : 'Desactivado'}</span></div>
      <div class="muted" style="word-break:break-all;margin:6px 0">${esc(url)}</div>
      <div class="bar" style="justify-content:flex-start"><button class="btn" data-copiar="${esc(url)}">Copiar enlace</button>
        <a class="btn sec" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Para solicitar servicios a Soporte Operativo: ' + url)}">Enviar por WhatsApp</a>
        <button class="btn sec" data-em="activa" data-id="${e.id}" data-v="${e.activa ? '' : '1'}">${e.activa ? 'Desactivar' : 'Activar'}</button>
        <button class="btn sec" data-em="ver" data-id="${e.id}" data-v="${e.ver_tarifas ? '' : '1'}">${e.ver_tarifas ? '👁 Ve las tarifas · ocultar' : 'Tarifas ocultas · mostrar'}</button>
        <button class="btn sec danger" data-em="nuevo" data-id="${e.id}">Cambiar enlace</button>
        <button class="btn sec danger" data-em="borrar" data-id="${e.id}" data-n="${esc(e.nombre)}">Borrar empresa</button></div>
      <details><summary>${t.length} tarifa(s)</summary><div class="tw"><table><thead><tr><th>Ciudad</th><th>Servicio</th><th class="num">Tarifa</th></tr></thead><tbody>${t.map(x => `<tr><td>${esc(x.ciudad)}</td><td>${esc(x.servicio)}</td><td class="num">${cop(x.tarifa)}</td></tr>`).join('')}</tbody></table></div></details></div>`; }).join('')
    || '<p class="muted">Aún no hay empresas. Descarga la plantilla, llénala y súbela.</p>';
  enlazarImagenes();   // botones «Copiar enlace»
  document.querySelectorAll('[data-em]').forEach(b => b.onclick = async () => {
    const t = b.dataset.em;
    if (t === 'borrar') {
      if (!confirm(`¿Borrar la empresa ${b.dataset.n} y sus tarifas? No se puede recuperar. Las solicitudes que ya envió no se borran.`)) return;
      const e2 = await intentar(async () => {
        const r = await sb.rpc('empresa_borrar', { p_id: b.dataset.id });
        if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 21 (borrar empresa).';
        revisar(r);
      });
      if (e2) return toast(e2);
      toast('Empresa borrada'); return vEmpresas();
    }
    if (t === 'nuevo' && !confirm('¿Cambiar el enlace? El enlace anterior deja de funcionar.')) return;
    const err = await intentar(async () => { await rpcPublico('empresa_ajustar', { p_id: b.dataset.id, p_activa: t === 'activa' ? !!b.dataset.v : null, p_ver: t === 'ver' ? !!b.dataset.v : null, p_nuevo_enlace: t === 'nuevo' }); });
    if (err) return toast(err);
    vEmpresas();
  });
}
