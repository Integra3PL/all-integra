// Pantallas de Servicios Complementarios
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cop = n => n == null ? '—' : '$ ' + Number(n).toLocaleString('es-CO');
const fechaHora = t => new Date(t).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
const fechaISO = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const opts = (arr, sel, ph) => `<option value="">${esc(ph)}</option>` + arr.map(v => `<option ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, 3500);
}

let vista = 'nueva';
let confId = null;
const COMPANIAS = ['INTEGRA', 'ORION'];
const formVacio = () => ({ compania: '', ciudad: '', cliente: '', proveedor: '', servicio: '', servicioOtro: '', numAux: '', fecha: '', hora: '', tipoRef: '', vehiculo: '', referencia: '', lugar: '', manifiesto: '', observaciones: '' });
let form = formVacio();
let filtro = { desde: '', hasta: '', usuario: '', proveedor: '', cliente: '', ciudad: '', compania: '' };

// Roles: «Crea y confirma», «Aprueba» (también crea y confirma) y Administrador
const ROLES = { admin: 'Administrador', crea_confirma: 'Crea y confirma', aprobador: 'Aprueba', sop_coord: 'Soporte · Gerente', sop_ops: 'Soporte · Operaciones', sop_campo: 'Soporte · Personal operativo' };
const puedeCrear = () => ['admin', 'crea_confirma', 'aprobador'].includes(sesionActual().rol);
const puedeConfirmar = () => ['admin', 'crea_confirma', 'aprobador'].includes(sesionActual().rol);
const puedeAnular = () => ['admin', 'crea_confirma', 'aprobador', 'sop_coord'].includes(sesionActual().rol);   // quien puede confirmar
const puedeAprobar = () => ['admin', 'aprobador'].includes(sesionActual().rol);
const primeraVista = () => sesionActual().rol === 'sop_campo' ? 'mis' : 'inicio';
const esCoordSop = () => ['admin', 'sop_coord', 'sop_ops'].includes(sesionActual().rol);   // acepta, propone cambios o rechaza
const esOpsSop = () => ['admin', 'sop_ops', 'sop_coord'].includes(sesionActual().rol);   // crea personal, asigna y hace seguimiento (el Gerente administra todo el módulo)
const esSop = () => /^sop_/.test(sesionActual().rol);
const enSoporte = s => s.soporte?.estado === 'PENDIENTE' && activa(s);
const esMia = s => sesionActual().rol === 'admin' || s.usuarioCorreo === sesionActual().correo;
const cambiosMios = () => db.solicitudes.filter(s => s.soporte?.estado === 'CAMBIOS' && !s.externo && activa(s) && esMia(s));
const esAdmin = () => sesionActual().rol === 'admin';
const puedeBorrar = s => esAdmin() || (sesionActual().rol === 'sop_coord' && s.proveedor === 'SOPORTE OPERATIVO');
// Tarifas, totales y descuentos solo los ven quien aprueba y el administrador
const verValores = () => ['admin', 'aprobador'].includes(sesionActual().rol);
const V = html => verValores() ? html : '';
const activa = s => !s.anulacion;

async function boot() {
  const aux = new URLSearchParams(location.search).get('a');
  if (aux) return pintarAuxiliar(aux);
  const q = new URLSearchParams(location.search);
  if (q.has('solicitar')) return pintarBuscarEmpresa();
  if (q.get('e')) return pintarPublico(q.get('e'));
  if (q.get('s')) return pintarEstadoPublico(q.get('s'));
  try {
    await sincronizar();
    if (sesionActual()) { vista = primeraVista(); return pintarApp(); }
    if (!await hayUsuarios()) return pintarPrimerAdmin();
    pintarLogin();
  } catch (e) {
    cajaLogin('Servicios Complementarios', esc(mensajeError(e)), '<button class="btn full">Reintentar</button>');
    $('#f-acceso').onsubmit = ev => { ev.preventDefault(); location.reload(); };
  }
}
// Antes de cambiar de pantalla se traen los datos del servidor, para ver lo que hicieron otros
async function irA(v) {
  vista = v; porPintar = false;
  try { await sincronizar(); } catch (e) { toast(mensajeError(e)); }
  if (!sesionActual()) return pintarLogin();
  pintarApp();
}

// ---------- Actualización automática ----------
// Cada 20 s, y al volver a la pestaña, se trae lo que hicieron otros. Las pantallas con formulario
// no se repintan (solo los contadores del menú), para no borrar lo que se esté escribiendo.
let porPintar = false, actualizando = false;
const datosEnPantalla = () => JSON.stringify(vista === 'accesos' ? db.accesos : vista === 'mis' ? db.mias
  : vista === 'aprob' ? db.solicitudes.filter(s => s.confirmacion && !s.aprobacion && activa(s)) : db.solicitudes);
const etiqueta = l => esc(l).replace(/ \((\d+)\)$/, ' <span class="badge">$1</span>');   // «Seguimiento (2)» → contador destacado
function pintarContadores() {
  const poner = (v, texto, n) => { const b = document.querySelector(`.nav[data-v="${v}"]`); if (b) b.innerHTML = etiqueta(texto + (n ? ` (${n})` : '')); };
  poner('conf', 'Confirmaciones', solicitudesVisibles().filter(s => !s.confirmacion && activa(s) && porConfirmar(s)).length);
  poner('sop', 'Solicitudes de Soporte', db.solicitudes.filter(enSoporte).length);
  poner('camb', 'Respuestas de Soporte', cambiosMios().length + cambiosServicioMios().length);
  poner('asig', 'Asignar personal', db.solicitudes.filter(faltaAsignar).length);
  poner('seg', 'Seguimiento', alertasSop().length + fotosPendientes().length + listasSop().length);
  poner('aprob', 'Por aprobar', solicitudesVisibles().filter(s => s.confirmacion && !s.aprobacion && activa(s)).length);
}
async function actualizarSolo() {
  if (actualizando || document.hidden || !$('.layout')) return;
  actualizando = true;
  try {
    const antes = datosEnPantalla(), rol = sesionActual()?.rol;
    await sincronizar();
    if (!$('.layout')) return;               // cerró sesión mientras se consultaba
    if (!sesionActual()) return pintarLogin();   // usuario desactivado o sesión vencida
    if (sesionActual().rol !== rol) return pintarApp();
    pintarContadores();
    if (datosEnPantalla() !== antes) porPintar = true;
    const soloLectura = ['ordenes', 'inicio', 'lista', 'aprob', 'accesos', 'sop', 'camb', 'seg', 'mis'].includes(vista) || (vista === 'indica' && !ind.doc) || (vista === 'ext' && !externas) || (vista === 'conf' && !confId);
    const enUso = document.querySelector('.modal') || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
    if (porPintar && soloLectura && !enUso) {
      const y = window.scrollY, x = $('.tw')?.scrollLeft;
      porPintar = false; pintarApp();
      if ($('.tw')) $('.tw').scrollLeft = x || 0;
      window.scrollTo(0, y);
    }
  } catch (e) { /* sin conexión: se reintenta en la próxima vuelta */ }
  finally { actualizando = false; }
}
setInterval(actualizarSolo, 20000);
document.addEventListener('visibilitychange', actualizarSolo);
window.addEventListener('focus', actualizarSolo);

// ---------- Acceso ----------
function cajaLogin(titulo, sub, cuerpo) {
  $('#root').innerHTML = `<div class="login-wrap"><form class="card login" id="f-acceso" autocomplete="on">
    <div class="deco" aria-hidden="true"><span class="t">🎄</span><span class="m">⛄</span></div><div class="logo-box"><span class="lw"><img src="logo-integra.png" alt="Integra"><i class="hat"></i><i class="hat b"></i></span></div><h1>${titulo}</h1><p class="muted">${sub}</p>${cuerpo}<div class="err" id="err"></div></form></div>`;
}
function pintarLogin() {
  document.body.classList.remove('sos');
  cajaLogin('Servicios Complementarios', 'Ingresa con tu correo (o tu cédula, si eres personal operativo) y tu clave.', `
    <label for="correo">Correo o cédula</label><input id="correo" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus>
    <label for="clave">Clave</label><input id="clave" type="password" autocomplete="current-password" required>
    <button class="btn full">Ingresar</button>`);
  $('#f-acceso').onsubmit = async e => {
    e.preventDefault();
    const err = await iniciarSesion($('#correo').value, $('#clave').value);
    if (err) $('#err').textContent = err; else { vista = primeraVista(); pintarApp(); }
  };
}
function pintarPrimerAdmin() {
  cajaLogin('Crear administrador', 'Primera vez: crea el usuario administrador. Desde ahí podrás crear los demás.', `
    <label>Nombre</label><input id="nombre" required>
    <label>Correo</label><input id="correo" type="email" required>
    <label>Clave (mínimo 6 caracteres)</label><input id="clave" type="password" minlength="6" required>
    <button class="btn full">Crear y entrar</button>`);
  $('#f-acceso').onsubmit = async e => {
    e.preventDefault();
    const err = await crearUsuario({ nombre: $('#nombre').value, correo: $('#correo').value, clave: $('#clave').value, rol: 'admin' });
    if (err) return $('#err').textContent = err;
    const mal = await iniciarSesion($('#correo').value, $('#clave').value);
    if (mal) return $('#err').textContent = mal;
    pintarApp();
  };
}

// ---------- Estructura ----------
function pintarApp() {
  const u = sesionActual();
  const admin = u.rol === 'admin';
  document.body.classList.toggle('sos', esSop());
  const pend = solicitudesVisibles().filter(s => !s.confirmacion && activa(s) && porConfirmar(s)).length;
  const nSop = db.solicitudes.filter(enSoporte).length, nCamb = cambiosMios().length + cambiosServicioMios().length, nAsig = db.solicitudes.filter(faltaAsignar).length, nSeg = alertasSop().length + fotosPendientes().length + listasSop().length;
  const itemsCoord = [['sop', 'Solicitudes de Soporte' + (nSop ? ` (${nSop})` : '')]];
  const itemsOps = [['asig', 'Asignar personal' + (nAsig ? ` (${nAsig})` : '')], ['seg', 'Seguimiento' + (nSeg ? ` (${nSeg})` : '')], ['ordenes', 'Órdenes de servicio'], ...(['admin', 'sop_coord'].includes(u.rol) ? [['empresas', 'Tarifas y empresas']] : []), ['pers', 'Personal operativo'], ['ext', 'Otros clientes'], ['cuentas', 'Cuentas de cobro'], ['docs', 'Documentos'], ['indica', 'Indicadores']];
  const porAprobar = solicitudesVisibles().filter(s => s.confirmacion && !s.aprobacion && activa(s)).length;
  const items = u.rol === 'sop_coord' ? [...itemsCoord, ...itemsOps, ['lista', 'Solicitudes']] : u.rol === 'sop_ops' ? [...itemsCoord, ...itemsOps] : u.rol === 'sop_campo' ? [['mis', 'Mis servicios'], ['cuentas', 'Cuentas de cobro']] : [...(puedeCrear() ? [['nueva', 'Nueva solicitud'], ['masiva', 'Carga masiva']] : []),
    ...(puedeConfirmar() ? [['conf', 'Confirmaciones' + (pend ? ` (${pend})` : '')]] : []),
    ...(puedeCrear() ? [['camb', 'Respuestas de Soporte' + (nCamb ? ` (${nCamb})` : '')]] : []),
    ...(puedeAprobar() ? [['aprob', 'Por aprobar' + (porAprobar ? ` (${porAprobar})` : '')]] : []),
    ['lista', 'Solicitudes'], ['docsol', 'Solicitud de servicio (documento)']];
  // El administrador ve el menú en dos secciones: Servicios complementarios y Soporte Operativo
  if (admin) { items.unshift(['#', 'Servicios complementarios']); items.push(['usuarios', 'Usuarios'], ['accesos', 'Ingresos'], ['#', 'Soporte Operativo'], ...itemsCoord, ...itemsOps); }
  if (u.rol !== 'sop_campo') items.unshift(['inicio', 'Inicio']);
  if (!items.some(i => i[0] === vista)) vista = items.find(i => i[0] !== '#')[0];
  $('#root').innerHTML = `<div class="layout">
    <aside class="side">${esSop() ? '<div class="logo-box sos-logo"><img src="logo-sos.jpg" alt="Soporte Operativo"></div><div class="ttl">Soporte Operativo</div>' : '<div class="logo-box"><span class="lw"><img src="logo-integra.png" alt="Integra"><i class="hat"></i><i class="hat b"></i></span></div><div class="ttl">Servicios complementarios</div>'}
      <nav class="navs">${items.map(([k, l]) => k === '#' ? `<div class="navh">${l}</div>` : `<button class="nav ${vista === k ? 'on' : ''}" data-v="${k}">${etiqueta(l)}</button>`).join('')}</nav>
      <div class="who"><b>${esc(u.nombre)}</b><br><span class="muted" style="color:inherit;opacity:.7">${esc(u.correo)} · ${ROLES[u.rol]}</span>
        <button class="btn sec" id="mi-clave" style="color:inherit;border-color:rgba(255,255,255,.25)">Cambiar mi clave</button>
        <button class="btn sec" id="salir" style="color:inherit;border-color:rgba(255,255,255,.25)">Cerrar sesión</button></div></aside>
    <main class="main" id="main"></main></div>`;
  document.querySelectorAll('.nav').forEach(b => b.onclick = () => irA(b.dataset.v));
  $('#mi-clave').onclick = ventanaClave;
  $('#salir').onclick = async () => { await cerrarSesion(); boot(); };
  ({ nueva: vNueva, masiva: vMasiva, conf: vConf, sop: vSop, asig: vAsig, seg: vSeg, pers: vPers, mis: vMis, camb: vCamb, aprob: vAprob, lista: vLista, docsol: vDocSol, usuarios: vUsuarios, accesos: vAccesos, ext: vExt, inicio: vInicio, ordenes: vOrdenes, empresas: vEmpresas, cuentas: vCuentas, indica: vIndica, docs: vDocumentos })[vista]();
}

// ---------- Cambiar mi clave ----------
function ventanaClave() {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<form class="card" style="width:100%;max-width:400px;margin:auto"><h1>Cambiar mi clave</h1>
    <label>Clave actual</label><input id="k-actual" type="password" autocomplete="current-password" required>
    <label>Clave nueva (mínimo 6 caracteres)</label><input id="k-nueva" type="password" autocomplete="new-password" minlength="6" required>
    <label>Repite la clave nueva</label><input id="k-repite" type="password" autocomplete="new-password" minlength="6" required>
    <div class="err" id="k-err"></div>
    <button class="btn full" id="k-ok">Guardar clave nueva</button>
    <button type="button" class="btn sec full" id="k-cancelar">Cancelar</button></form>`;
  document.body.appendChild(m);
  const q = s => m.querySelector(s);
  q('#k-cancelar').onclick = () => m.remove();
  q('form').onsubmit = async e => {
    e.preventDefault();
    const nueva = q('#k-nueva').value;
    if (nueva.length < 6) return q('#k-err').textContent = 'La clave debe tener mínimo 6 caracteres.';
    if (nueva !== q('#k-repite').value) return q('#k-err').textContent = 'Las dos claves nuevas no coinciden.';
    q('#k-ok').disabled = true;
    const err = await cambiarMiClave(q('#k-actual').value, nueva);
    if (err) { q('#k-ok').disabled = false; return q('#k-err').textContent = err; }
    m.remove(); toast('Clave actualizada. Úsala la próxima vez que ingreses.');
  };
  q('#k-actual').focus();
}

// ---------- Nueva solicitud ----------
function vNueva() {
  $('#main').innerHTML = `<div class="card" style="max-width:760px"><div class="deco" aria-hidden="true"><span class="t">🎄</span><span class="m">⛄</span></div><h1>Nueva solicitud de servicio</h1>
    <p class="muted">Completa los campos obligatorios. El tipo de servicio depende del proveedor y la ciudad.</p>
    <div class="grid">
      <div><label>1. Compañía</label><select id="f-compania">${opts(COMPANIAS, form.compania, 'Selecciona la compañía…')}</select></div>
      <div><label>2. Ciudad / regional</label><select id="f-ciudad">${opts(CIUDADES, form.ciudad, 'Selecciona la ciudad…')}</select></div>
      <div><label>3. Cliente</label><select id="f-cliente">${opts(clientesTodos(), form.cliente, 'Selecciona el cliente…')}</select></div>
      <div><label>4. Proveedor</label><select id="f-prov">${opts(PROVEEDORES, form.proveedor, 'Selecciona el proveedor…')}</select></div>
      <div><label>5. Tipo de servicio</label><select id="f-serv"></select></div>
      <div class="full" id="box-otro" ${form.servicio === 'OTRO' ? '' : 'hidden'}><label>Describe el servicio *</label><input id="f-otro" maxlength="160" value="${esc(form.servicioOtro)}" placeholder="Escribe el servicio que necesitas"></div>
      <div class="full" id="aviso"></div><div class="full" id="resumen"></div>
      <div><label>6. Número de auxiliares solicitados</label><input id="f-num" type="number" min="1" max="999" step="1" inputmode="numeric" value="${esc(form.numAux)}"></div>
      <div><label>7. Fecha del servicio</label><input id="f-fecha" type="date" value="${esc(form.fecha)}"></div>
      <div><label>8. Hora del servicio</label><input id="f-hora" type="time" value="${esc(form.hora)}"></div>
      <div><label>9. Tipo</label><select id="f-tipo">${opts(['PLACA', 'BODEGA'], form.tipoRef, 'Selecciona placa o bodega…')}</select></div>
      <div id="box-veh" ${form.tipoRef === 'PLACA' ? '' : 'hidden'}><label>Tipo de vehículo</label><select id="f-veh">${opts(VEHICULOS, form.vehiculo, 'Selecciona el vehículo…')}</select></div>
      <div class="full"><label id="l-ref">10. Placa o bodega</label><input id="f-ref" maxlength="40" value="${esc(form.referencia)}" disabled placeholder="Primero elige el tipo"></div>
      <div class="full"><label>11. Lugar de actividad</label><input id="f-lugar" maxlength="120" value="${esc(form.lugar)}" placeholder="Dirección o sitio donde se hará la actividad"></div>
      <div class="full"><label>12. N.º de manifiesto <span class="muted">(opcional)</span></label><input id="f-man" maxlength="40" value="${esc(form.manifiesto)}" placeholder="Ej. 123456"></div>
      <div class="full"><label>13. Observaciones <span class="muted">(opcional)</span></label><textarea id="f-obs" rows="3" maxlength="500">${esc(form.observaciones)}</textarea></div>
    </div>
    <button class="btn full" id="guardar" disabled>Guardar solicitud</button></div>`;
  const leerExtra = () => {
    form.numAux = $('#f-num').value; form.fecha = $('#f-fecha').value; form.hora = $('#f-hora').value;
    form.tipoRef = $('#f-tipo').value; $('#box-veh').hidden = form.tipoRef !== 'PLACA'; form.vehiculo = form.tipoRef === 'PLACA' ? $('#f-veh').value : ''; form.referencia = $('#f-ref').value.trim(); form.lugar = $('#f-lugar').value.trim(); form.manifiesto = $('#f-man').value.trim(); form.observaciones = $('#f-obs').value.trim();
    const r = $('#f-ref'), t = form.tipoRef;
    r.disabled = !t; r.placeholder = t === 'PLACA' ? 'Ej. ABC123' : t === 'BODEGA' ? 'Nombre de la bodega' : 'Primero elige el tipo';
    $('#l-ref').textContent = t === 'PLACA' ? '10. Placa del vehículo' : t === 'BODEGA' ? '10. Nombre de la bodega' : '10. Placa o bodega';
  };
  const leer = () => { form.compania = $('#f-compania').value; form.ciudad = $('#f-ciudad').value; form.cliente = $('#f-cliente').value; form.proveedor = $('#f-prov').value; };
  const refrescar = () => {
    leer();
    const grupos = gruposClientes(form.proveedor, form.compania);
    if (form.cliente && !grupos.some(g => g[1].includes(form.cliente))) form.cliente = '';
    const op = v => `<option ${v === form.cliente ? 'selected' : ''}>${esc(v)}</option>`;
    $('#f-cliente').innerHTML = '<option value="">Selecciona el cliente…</option>' + grupos.map(([t, lista]) => t ? `<optgroup label="${t}">${lista.map(op).join('')}</optgroup>` : lista.map(op).join('')).join('');
    const ciudades = ciudadesPara(form.proveedor, form.compania, form.cliente);
    if (form.ciudad && !ciudades.includes(form.ciudad)) form.ciudad = '';
    $('#f-ciudad').innerHTML = opts(ciudades, form.ciudad, 'Selecciona la ciudad…');
    const lista = serviciosPara(form.proveedor, form.ciudad, form.compania, form.cliente);
    const nombres = lista.map(s => s.servicio);
    if (!nombres.includes(form.servicio)) form.servicio = nombres.length === 1 ? nombres[0] : '';
    const listo = form.compania && form.ciudad && form.cliente && form.proveedor;
    const sel = $('#f-serv');
    sel.disabled = !listo || !nombres.length;
    sel.innerHTML = opts(nombres, form.servicio, !listo ? 'Primero elige compañía, ciudad, cliente y proveedor' : (nombres.length ? 'Selecciona el servicio…' : 'Sin servicios disponibles'));
    [...sel.options].forEach(o => { if (lista.find(x => x.servicio === o.value)?.porCotizar) { o.value = o.textContent; o.textContent += ' · por cotizar'; } });
    sel.value = form.servicio;
    $('#aviso').innerHTML = listo && !nombres.length
      ? `<div class="warn">${esc(form.proveedor)} no tiene tarifa en <b>${esc(form.ciudad)}</b>. Prueba con otro proveedor.</div>` : '';
    const s = lista.find(x => x.servicio === form.servicio);
    const cant = Number($('#f-num').value);
    const cantOk = Number.isInteger(cant) && cant >= 1;
    $('#resumen').innerHTML = s?.porCotizar ? '<div class="info">Este servicio no tiene tarifa: el <b style="font-size:14px">Gerente de Soporte</b> la pondrá y te llegará a «Respuestas de Soporte» para que la apruebes.</div>' : s && verValores() ? `<div class="info tarifas">
      <div><span class="muted">Tarifa unitaria 2026 (sin IVA)</span><br><b>${cop(s.tarifa)}</b></div>
      <div><span class="muted">Total${cantOk ? ` (${cant} × ${cop(s.tarifa)})` : ' (escribe el número de auxiliares)'}</span><br><b>${cantOk ? cop(s.tarifa * cant) : '—'}</b></div></div>` : '';
    leerExtra();
    $('#box-otro').hidden = form.servicio !== 'OTRO'; form.servicioOtro = $('#f-otro').value.trim();
    const n = Number(form.numAux);
    $('#guardar').disabled = !(listo && s && (form.servicio !== 'OTRO' || form.servicioOtro) && Number.isInteger(n) && n >= 1 && form.fecha && form.hora && form.tipoRef && (form.tipoRef !== 'PLACA' || form.vehiculo) && form.referencia && form.lugar);
  };
  ['#f-compania', '#f-ciudad', '#f-cliente', '#f-prov'].forEach(id => $(id).onchange = refrescar);
  $('#f-otro').oninput = refrescar;
  ['#f-num', '#f-fecha', '#f-hora', '#f-tipo', '#f-veh', '#f-ref', '#f-lugar', '#f-man', '#f-obs'].forEach(id => { $(id).oninput = refrescar; $(id).onchange = refrescar; });
  $('#f-ref').oninput = () => { if (form.tipoRef === 'PLACA') $('#f-ref').value = $('#f-ref').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); refrescar(); };
  $('#f-serv').onchange = () => { form.servicio = $('#f-serv').value; refrescar(); };
  $('#guardar').onclick = async () => {
    $('#guardar').disabled = true;
    let r;
    try { r = await crearSolicitud(form); } catch (e) { $('#guardar').disabled = false; return toast(mensajeError(e)); }
    form = formVacio();
    toast('Solicitud ' + r.id + ' guardada. Queda pendiente de confirmar.');
    vNueva();
  };
  refrescar();
}

// ---------- Listado / reporte ----------
function solicitudesVisibles() {
  return esSop() ? db.solicitudes : db.solicitudes.filter(s => !s.externo);   // los de otros clientes van en «Otros clientes»
}
function aplicarFiltro(lista) {
  return lista.filter(s => (!filtro.desde || fechaISO(s.creado) >= filtro.desde) && (!filtro.hasta || fechaISO(s.creado) <= filtro.hasta)
    && (!filtro.usuario || s.usuarioCorreo === filtro.usuario) && (!filtro.proveedor || s.proveedor === filtro.proveedor)
    && (!filtro.compania || s.compania === filtro.compania) && (!filtro.cliente || s.cliente === filtro.cliente) && (!filtro.ciudad || s.ciudad === filtro.ciudad));
}
function vLista() {
  const admin = sesionActual().rol === 'admin';
  const base = solicitudesVisibles();
  const lista = aplicarFiltro(base);
  const total = lista.filter(activa).reduce((a, s) => a + (s.tarifa || 0) * (s.numAux || 0), 0);
  const usuarios = [...new Set(base.map(s => s.usuarioCorreo))];
  $('#main').innerHTML = `<div class="card"><div class="bar"><div><h1>${admin || esSop() ? 'Solicitudes' : 'Mis solicitudes'}</h1>
    <p class="muted">${lista.length} registro(s)${V(' · total ' + cop(total))}</p></div>
    <button class="btn" id="xls" ${lista.length ? '' : 'disabled'}>Descargar Excel</button></div>
    <div class="filters">
      <div><label>Desde</label><input type="date" id="x-desde" value="${filtro.desde}"></div>
      <div><label>Hasta</label><input type="date" id="x-hasta" value="${filtro.hasta}"></div>
      ${admin ? `<div><label>Usuario</label><select id="x-usuario">${opts(usuarios, filtro.usuario, 'Todos')}</select></div>` : ''}
      <div><label>Compañía</label><select id="x-compania">${opts(COMPANIAS, filtro.compania, 'Todas')}</select></div>
      <div><label>Proveedor</label><select id="x-proveedor">${opts(PROVEEDORES, filtro.proveedor, 'Todos')}</select></div>
      <div><label>Cliente</label><select id="x-cliente">${opts(clientesTodos(), filtro.cliente, 'Todos')}</select></div>
      <div><label>Ciudad</label><select id="x-ciudad">${opts([...new Set([...CIUDADES, ...base.map(s => s.ciudad)])], filtro.ciudad, 'Todos')}</select></div>
    </div>
    <div class="tw"><table><thead><tr><th>N.º</th><th>Estado</th><th>Creada</th><th>Creada por</th><th>Compañía</th><th>Ciudad</th><th>Cliente</th><th>Proveedor</th><th>Tipo de servicio</th><th class="num">Aux.</th><th>Servicio para</th><th>Placa / bodega</th><th>Lugar de actividad</th><th>N.º manifiesto</th><th>Observaciones</th>${V('<th class="num">Tarifa unitaria</th><th class="num">Total pedido</th>')}<th class="num">Llegaron</th>${V('<th class="num">Total confirmado</th>')}<th>Confirmación</th><th>Acciones</th></tr></thead><tbody>
    ${lista.map(s => `<tr class="${s.anulacion ? 'anul' : ''}"><td><b>${s.id}</b></td><td>${estadoCelda(s)}</td><td>${fechaHora(s.creado)}</td><td>${esc(s.usuarioNombre)}<br><span class="muted">${esc(s.usuarioCorreo)}</span></td><td>${esc(s.compania || '—')}</td><td>${esc(s.ciudad)}</td><td>${esc(s.cliente)}</td><td>${esc(s.proveedor)}</td><td>${esc(s.servicio)}</td><td class="num">${s.numAux ?? '—'}</td><td>${s.fechaServicio ? esc(s.fechaServicio) + ' ' + esc(s.horaServicio) : '—'}</td><td>${s.tipoRef ? esc(s.tipoRef) + ': ' + esc(placaCompleta(s)) : '—'}</td><td>${esc(s.lugar || '—')}</td><td>${esc(s.manifiesto || '—')}</td><td>${esc(s.observaciones)}</td>${V(`<td class="num">${cop(s.tarifa)}</td><td class="num"><b>${cop(s.tarifa != null && s.numAux ? s.tarifa * s.numAux : null)}</b></td>`)}${celdasConf(s)}<td>${accionesCelda(s)}</td></tr>`).join('')
      || '<tr><td colspan="19" class="muted">Sin solicitudes para estos filtros.</td></tr>'}</tbody></table></div></div>`;
  [['desde', 'x-desde'], ['hasta', 'x-hasta'], ['usuario', 'x-usuario'], ['proveedor', 'x-proveedor'], ['compania', 'x-compania'], ['cliente', 'x-cliente'], ['ciudad', 'x-ciudad']]
    .forEach(([k, id]) => { const el = document.getElementById(id); if (el) el.onchange = () => { filtro[k] = el.value; vLista(); }; });
  document.querySelectorAll('[data-conf]').forEach(b => b.onclick = () => { confId = b.dataset.conf; vista = 'conf'; pintarApp(); });
  document.querySelectorAll('[data-sop]').forEach(b => b.onclick = () => verSoporte(b.dataset.sop));
  document.querySelectorAll('[data-anular]').forEach(b => b.onclick = () => accionAnular(b.dataset.anular, vLista));
  document.querySelectorAll('[data-aprobar]').forEach(b => b.onclick = () => accionAprobar(b.dataset.aprobar));
  document.querySelectorAll('[data-borrar]').forEach(b => b.onclick = () => accionBorrar(b.dataset.borrar, vLista));
  $('#xls').onclick = () => descargarSinValores('Solicitudes', ['N.º', 'Fecha', 'Hora', 'Creada por (correo)', 'Nombre', 'Compañía', 'Ciudad', 'Cliente', 'Proveedor', 'Tipo de servicio', 'N.º auxiliares', 'Fecha del servicio', 'Hora del servicio', 'Tipo', 'Placa / bodega', 'Tipo de vehículo', 'Lugar de actividad', 'N.º manifiesto', 'Observaciones', 'Tarifa unitaria', 'Total pedido', 'Estado', 'Cantidad que llegó', 'Total confirmado', 'Confirmada por', 'Fecha confirmación', 'Observaciones confirmación', 'Soporte', 'Descuento', 'Valor del descuento', 'Motivo anulación', 'Anulada por', 'Fecha anulación', 'Aprobada por', 'Fecha aprobación', 'Observaciones aprobación'],
    lista.map(s => { const d = new Date(s.creado); return [s.id, fechaISO(s.creado), d.toLocaleTimeString('es-CO'), s.usuarioCorreo, s.usuarioNombre, s.compania || '', s.ciudad, s.cliente, s.proveedor, s.servicio, s.numAux, s.fechaServicio, s.horaServicio, s.tipoRef, s.referencia, s.vehiculo || '', s.lugar || '', s.manifiesto || '', s.observaciones, s.tarifa, s.tarifa != null && s.numAux ? s.tarifa * s.numAux : null, estadoDe(s), s.confirmacion?.llegaron, s.confirmacion?.totalConfirmado, s.confirmacion?.usuarioCorreo, s.confirmacion ? fechaHora(s.confirmacion.at) : '', s.confirmacion?.observaciones, s.confirmacion?.soporte?.nombre, s.confirmacion?.descuento ? (s.confirmacion.descuento.tipo === 'TARDE' ? `Llegada tarde (10 % a ${s.confirmacion.descuento.cantidad} de ${s.confirmacion.llegaron})` : 'Cancelación') : '', s.confirmacion?.descuento ? s.confirmacion.descuento.base - s.confirmacion.totalConfirmado : null, s.anulacion?.motivo, s.anulacion?.usuarioCorreo, s.anulacion ? fechaHora(s.anulacion.at) : '', s.aprobacion?.usuarioCorreo, s.aprobacion ? fechaHora(s.aprobacion.at) : '', s.aprobacion?.observaciones]; }));
}
const estadoCelda = s => pillEstado(s) + pasos(s);
const pillEstado = s => s.anulacion ? `<span class="pill off">${s.anulacion.porSoporte ? 'Rechazada' : 'Anulada'}</span>` : s.aprobacion ? '<span class="pill ok">Aprobada</span>' : s.confirmacion ? `<span class="pill">${s.externo ? 'Cerrada' : 'Confirmada'}</span>`
  : s.soporte?.estado === 'PENDIENTE' ? '<span class="pill pend">En Soporte</span>' : s.soporte?.estado === 'CAMBIOS' ? '<span class="pill pend">Cambios de Soporte</span>' : '<span class="pill pend">Pendiente</span>';
function celdasConf(s) {
  const c = s.confirmacion;
  if (s.anulacion) return `<td class="num">—</td>${V('<td class="num">—</td>')}<td>${s.anulacion.porSoporte ? 'Rechazada' : 'Anulada'} ${fechaHora(s.anulacion.at)}<br><span class="muted">por ${esc(s.anulacion.usuarioNombre)}</span><br>${esc(s.anulacion.motivo)}</td>`;
  if (!c) return `<td class="num">—</td>${V('<td class="num">—</td>')}<td>${!habilitada(s) ? `<span class="muted">${s.soporte.estado === 'PENDIENTE' ? 'Esperando a Soporte Operativo' : 'Esperando tu respuesta a Soporte'}</span>` : !porConfirmar(s) ? '<span class="muted">Esperando la aprobación de Soporte</span>' : puedeConfirmar() ? `<button class="btn sec" data-conf="${s.id}">Confirmar</button>` : '<span class="muted">Pendiente</span>'}</td>`;
  const dif = c.llegaron !== s.numAux;
  return `<td class="num ${dif ? 'dif' : ''}">${c.llegaron} de ${s.numAux}</td>${V(`<td class="num">${cop(c.totalConfirmado)}${c.descuento ? `<br><span class="muted">${c.descuento.tipo === 'TARDE' ? `Llegada tarde −10 % (a ${c.descuento.cantidad} de ${c.llegaron})` : 'Cancelación'}<br>antes ${cop(c.descuento.base)}</span>` : ''}</td>`)}
    <td>${fechaHora(c.at)}<br><span class="muted">${esc(c.usuarioNombre)}</span>${c.observaciones ? `<br>${esc(c.observaciones)}` : ''}${c.soporte ? `<br><button class="btn sec" data-sop="${s.id}">Ver soporte</button>` : ""}${s.aprobacion ? `<br><b>Aprobada</b> ${fechaHora(s.aprobacion.at)}<br><span class="muted">por ${esc(s.aprobacion.usuarioNombre)}</span>${s.aprobacion.observaciones ? `<br>${esc(s.aprobacion.observaciones)}` : ''}` : ''}</td>`;
}
function accionesCelda(s) {
  return (puedeAprobar() && activa(s) && s.confirmacion && !s.aprobacion ? `<button class="btn" data-aprobar="${s.id}">Aprobar</button> ` : '')
    + (puedeAnular() && activa(s) && !s.aprobacion ? `<button class="btn sec" data-anular="${s.id}">Anular</button> ` : '')
    + (puedeBorrar(s) ? `<button class="btn sec danger" data-borrar="${s.id}">Borrar</button>` : '');
}
async function accionAnular(id, volver) {
  const motivo = prompt('Anular la solicitud ' + id + '. Escribe el motivo (obligatorio):');
  if (motivo === null) return;
  const err = await anularSolicitud(id, motivo.trim());
  if (err) return toast(err);
  confId = null; toast('Solicitud ' + id + ' anulada'); pintarApp();
}
async function accionAprobar(id) {
  const s = db.solicitudes.find(x => x.id === id);
  if (!s) return;
  const obs = prompt(`Aprobar la solicitud ${id}` + (s.confirmacion ? ` (llegaron ${s.confirmacion.llegaron} de ${s.numAux}, total ${cop(s.confirmacion.totalConfirmado)})` : '') + '.\nObservaciones (opcional) — Aceptar para aprobar:');
  if (obs === null) return;
  const err = await aprobarSolicitud(id, obs.trim());
  if (err) return toast(err);
  toast('Solicitud ' + id + ' aprobada'); pintarApp();
}
async function accionBorrar(id, volver) {
  if (!confirm('¿Borrar definitivamente la solicitud ' + id + '? Se elimina con su soporte y no se puede recuperar.')) return;
  const err = await borrarSolicitud(id);
  if (err) return toast(err);
  toast('Solicitud ' + id + ' borrada'); pintarApp();
}
// Vista previa de soportes: imagen, PDF en visor; Word/Excel solo con descarga
function previaHTML(url, nombre, tipo) {
  const t = (tipo || '').toLowerCase(), n = (nombre || '').toLowerCase();
  if (t.startsWith('image/')) return `<img class="prev-img" src="${url}" alt="${esc(nombre)}">`;
  if (t === 'application/pdf' || n.endsWith('.pdf')) return `<iframe class="prev-pdf" src="${url}" title="${esc(nombre)}"></iframe>`;
  return `<div class="prev-otro">📄 <b>${esc(nombre)}</b><br><span class="muted">Este tipo de archivo no tiene vista previa. Descárgalo para revisarlo.</span></div>`;
}
async function verSoporte(id) {
  let blob;
  try { blob = await leerArchivo(id); } catch (e) { return toast(mensajeError(e)); }
  const s = db.solicitudes.find(x => x.id === id), sop = s?.confirmacion?.soporte;
  if (!blob) return toast('No se encontró el soporte.');
  const url = URL.createObjectURL(blob), nombre = sop?.nombre || 'soporte';
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="modal-card"><div class="bar"><div><b>Soporte de ${esc(id)}</b><br><span class="muted">${esc(nombre)}</span></div>
    <div><a class="btn sec" href="${url}" download="${esc(nombre)}">Descargar</a> <button class="btn" id="m-cerrar">Cerrar</button></div></div>
    <div class="prev-box">${previaHTML(url, nombre, blob.type || sop?.tipo)}</div></div>`;
  const cerrar = () => { m.remove(); URL.revokeObjectURL(url); document.removeEventListener('keydown', esc27); };
  const esc27 = e => { if (e.key === 'Escape') cerrar(); };
  m.onclick = e => { if (e.target === m) cerrar(); };
  document.addEventListener('keydown', esc27);
  document.body.appendChild(m);
  m.querySelector('#m-cerrar').onclick = cerrar;
}

// ---------- Aprobaciones ----------
let urlsAprob = [];
function vAprob() {
  if (!puedeAprobar()) { vista = primeraVista(); return pintarApp(); }
  urlsAprob.forEach(u => URL.revokeObjectURL(u)); urlsAprob = [];
  const lista = solicitudesVisibles().filter(s => s.confirmacion && !s.aprobacion && activa(s)).slice().reverse();
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Solicitudes por aprobar</h1>
    <p class="muted" style="margin:0 0 14px">Ya fueron confirmadas. Revisa la cantidad que llegó, los descuentos y el soporte, y aprueba.</p>
    ${lista.map(s => { const c = s.confirmacion; return `<div class="card apr-card">
      <div class="apr-info">
        <div class="bar"><b style="font-size:16px">${s.id}</b><span class="pill pend">Confirmada</span></div>
        <p style="margin:6px 0 10px"><b>${esc(s.servicio)}</b><br><span class="muted">${s.compania ? esc(s.compania) + ' · ' : ''}${esc(s.proveedor)} · ${esc(s.cliente)} · ${esc(s.ciudad)}</span></p>
        <table class="kv"><tr><td>Servicio para</td><td>${esc(s.fechaServicio || '')} ${esc(s.horaServicio || '')}</td></tr>
          <tr><td>${esc(s.tipoRef || 'Placa / bodega')}</td><td>${esc(placaCompleta(s) || '—')}</td></tr>
          ${s.lugar ? `<tr><td>Lugar de actividad</td><td>${esc(s.lugar)}</td></tr>` : ''}
          ${s.manifiesto ? `<tr><td>N.º de manifiesto</td><td>${esc(s.manifiesto)}</td></tr>` : ''}
          <tr><td>Auxiliares</td><td class="${c.llegaron !== s.numAux ? 'dif' : ''}">Llegaron <b>${c.llegaron}</b> de <b>${s.numAux}</b> solicitados</td></tr>
          <tr><td>Total pedido</td><td>${cop(s.tarifa != null ? s.tarifa * s.numAux : null)}</td></tr>
          <tr><td>Total confirmado</td><td><b>${cop(c.totalConfirmado)}</b>${c.descuento ? `<br><span class="muted">${c.descuento.tipo === 'TARDE' ? `Llegada tarde −10 % (a ${c.descuento.cantidad} de ${c.llegaron})` : 'Cancelación'} · antes ${cop(c.descuento.base)}</span>` : ''}</td></tr>
          <tr><td>Confirmó</td><td>${esc(c.usuarioNombre)}<br><span class="muted">${fechaHora(c.at)}</span></td></tr>
          ${s.observaciones ? `<tr><td>Obs. solicitud</td><td>${esc(s.observaciones)}</td></tr>` : ''}
          ${c.observaciones ? `<tr><td>Obs. confirmación</td><td>${esc(c.observaciones)}</td></tr>` : ''}</table>
        <button class="btn full" data-aprobar="${s.id}">Aprobar ${s.id}</button>
      </div>
      <div class="apr-prev"><div class="muted" style="margin-bottom:6px">Soporte${c.soporte ? ': ' + esc(c.soporte.nombre) : ''}</div>
        <div class="prev-box" data-prev="${s.id}">${c.soporte ? '<span class="muted">Cargando soporte…</span>' : '<div class="prev-otro muted">Esta solicitud no tiene soporte adjunto.</div>'}</div></div>
    </div>`; }).join('') || '<div class="card muted">No hay solicitudes pendientes de aprobación.</div>'}`;
  document.querySelectorAll('[data-aprobar]').forEach(b => b.onclick = () => accionAprobar(b.dataset.aprobar));
  lista.filter(s => s.confirmacion.soporte).forEach(async s => {
    const box = document.querySelector(`[data-prev="${s.id}"]`);
    try {
      const blob = await leerArchivo(s.id);
      if (!box.isConnected) return;
      if (!blob) return box.innerHTML = '<div class="prev-otro muted">No se encontró el soporte.</div>';
      const url = URL.createObjectURL(blob); urlsAprob.push(url);
      box.innerHTML = previaHTML(url, s.confirmacion.soporte.nombre, blob.type || s.confirmacion.soporte.tipo)
        + `<a class="btn sec" style="margin:8px" href="${url}" download="${esc(s.confirmacion.soporte.nombre)}">Descargar</a>`;
    } catch (e) { box.innerHTML = '<div class="prev-otro muted">No se pudo leer el soporte.</div>'; }
  });
}

// ---------- Soporte Operativo ----------
// Las solicitudes con proveedor SOPORTE OPERATIVO pasan primero por Soporte: acepta, propone cambios (cantidad) o rechaza.
// Si propone cambios, el solicitante los acepta o los rechaza. Solo aceptada sigue el flujo normal (confirmar → aprobar).
const TEXTO_SOP = { PENDIENTE: 'Pendiente de Soporte', CAMBIOS: 'Cambios propuestos, esperando al solicitante', ACEPTADA: 'Aceptada por Soporte', CAMBIOS_ACEPTADOS: 'Cambios aceptados por el solicitante', RECHAZADA: 'Rechazada por Soporte', CAMBIOS_RECHAZADOS: 'Cambios rechazados por el solicitante' };
const datosSol = s => `${pasos(s)}<table class="kv"><tr><td>Solicitó</td><td>${esc(s.usuarioNombre)} <span class="muted">${esc(s.usuarioCorreo)} · ${fechaHora(s.creado)}</span></td></tr>
  ${s.contacto ? `<tr><td>Contacto</td><td>${esc(s.compania)} · ${esc(s.contacto.nombre)} · <a href="tel:${esc(s.contacto.celular)}">${esc(s.contacto.celular)}</a></td></tr>` : ''}
  <tr><td>Servicio</td><td><b>${esc(s.servicio)}</b> <span class="muted">${s.compania ? esc(s.compania) + ' · ' : ''}${esc(s.cliente)} · ${esc(s.ciudad)}</span></td></tr>
  <tr><td>Para cuándo</td><td>${esc(s.fechaServicio || '')} ${esc(s.horaServicio || '')}</td></tr>
  <tr><td>${esc(s.tipoRef || 'Placa / bodega')}</td><td>${esc(placaCompleta(s) || '—')}</td></tr>
  ${s.lugar ? `<tr><td>Lugar de actividad</td><td>${esc(s.lugar)}</td></tr>` : ''}
  ${s.manifiesto ? `<tr><td>N.º de manifiesto</td><td>${esc(s.manifiesto)}</td></tr>` : ''}
  ${s.observaciones ? `<tr><td>Observaciones</td><td>${esc(s.observaciones)}</td></tr>` : ''}</table>`;
const auxTexto = s => s.soporte?.numAuxOriginal != null && s.soporte.numAuxOriginal !== s.numAux ? `${s.numAux} <span class="muted">(pedidos ${s.soporte.numAuxOriginal})</span>` : String(s.numAux ?? '—');
const reabrible = s => activa(s) && !s.confirmacion && ['ACEPTADA', 'CAMBIOS'].includes(s.soporte?.estado) && !(s.personal || []).some(p => p.selfie);
function vSop() {
  if (!esCoordSop()) { vista = 'nueva'; return vNueva(); }
  const pend = db.solicitudes.filter(enSoporte).slice().reverse();
  const hist = db.solicitudes.filter(s => s.soporte && (!s.externo || s.publico) && !enSoporte(s)).slice(0, 150);
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Solicitudes de Soporte Operativo</h1>
    <p class="muted" style="margin:0 0 14px">Acepta la solicitud, propón un cambio en la cantidad de auxiliares o recházala. Si propones cambios, el solicitante decide si los acepta.</p>
    ${pend.map(s => `<div class="card" style="margin-bottom:14px"><div class="bar"><b style="font-size:16px">${s.id}</b><span class="pill pend">Pendiente de Soporte</span></div>
      ${datosSol(s)}${s.soporte.cambioRechazado ? `<div class="warn"><b>No se aceptó el cambio.</b> Se propusieron ${s.soporte.cambioRechazado.numAux} auxiliares y ${esc(s.soporte.cambioRechazado.usuarioNombre)} no lo aceptó (${fechaHora(s.soporte.cambioRechazado.at)}). Acepta lo que se pidió o recházalo.</div>` : ''}
      <div class="grid" style="margin-top:8px">
        ${s.porCotizar ? (['admin', 'sop_coord'].includes(sesionActual().rol) ? `<div class="full"><div class="warn">Servicio sin tarifa. Pon la tarifa y el costo por auxiliar; quien lo pidió debe aprobar la tarifa. El costo no lo ve.</div></div>
        <div><label>Tarifa por auxiliar $ *</label><input id="sp-t-${s.id}" type="number" min="1" step="100" inputmode="numeric"></div><div><label>Costo por auxiliar (pago al personal) $ *</label><input id="sp-c-${s.id}" type="number" min="0" step="100" inputmode="numeric"></div>`
          : '<div class="full"><div class="warn">Servicio sin tarifa: el Gerente de Soporte debe ponerla.</div></div>') : ''}
        <div><label>Auxiliares solicitados</label><input value="${s.numAux ?? ''}" disabled></div>
        <div ${s.soporte.cambioRechazado && !s.porCotizar ? 'hidden' : ''}><label>Cantidad que puede dar (solo si propones cambios)</label><input id="sp-n-${s.id}" type="number" min="1" max="999" step="1" inputmode="numeric" value="${s.numAux ?? ''}"></div>
        <div class="full"><label>Observación (obligatoria para ${s.soporte.cambioRechazado ? 'rechazar' : 'proponer cambios o rechazar'})</label><textarea id="sp-o-${s.id}" rows="2" maxlength="500"></textarea></div>
      </div>
      <div class="bar" style="justify-content:flex-start;margin-top:10px">${s.porCotizar ? (['admin', 'sop_coord'].includes(sesionActual().rol) ? `<button class="btn" data-cot="${s.id}">Enviar tarifa para aprobación</button>` : '') : `<button class="btn" data-sp="ACEPTAR" data-id="${s.id}">Aceptar</button>`}
        ${s.porCotizar || s.soporte.cambioRechazado ? '' : `<button class="btn sec" data-sp="CAMBIOS" data-id="${s.id}">Proponer cambios</button>`}
        <button class="btn sec danger" data-sp="RECHAZAR" data-id="${s.id}">Rechazar</button></div></div>`).join('')
      || '<div class="card"><p class="muted" style="margin:0">No hay solicitudes pendientes de Soporte.</p></div>'}
    <div class="card"><h2 style="margin:0 0 8px;font-size:16px">Historial de Soporte</h2>
    <div class="tw"><table><thead><tr><th>N.º</th><th>Estado</th><th>Solicitó</th><th>Cliente</th><th>Ciudad</th><th>Servicio</th><th>Para cuándo</th><th class="num">Auxiliares</th><th>Respuesta de Soporte</th></tr></thead><tbody>
    ${hist.map(s => { const so = s.soporte; return `<tr class="${s.anulacion ? 'anul' : ''}"><td><b>${s.id}</b></td><td>${esc(TEXTO_SOP[so.estado] || so.estado)}</td><td>${esc(s.usuarioNombre)}</td><td>${esc(s.cliente)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}</td><td>${esc(s.fechaServicio || '')} ${esc(s.horaServicio || '')}</td><td class="num">${auxTexto(s)}</td>
      <td>${so.at ? `${fechaHora(so.at)}<br><span class="muted">${esc(so.usuarioNombre)}</span>` : '—'}${so.propuesta ? `<br>Propuso ${so.propuesta.numAux} auxiliares` : ''}${so.observacion ? `<br>${esc(so.observacion)}` : ''}${reabrible(s) ? `<br><button class="btn sec" data-reabrir="${s.id}" style="margin-top:6px">Corregir respuesta</button>` : ''}</td></tr>`; }).join('')
      || '<tr><td colspan="9" class="muted">Aún no hay solicitudes respondidas.</td></tr>'}</tbody></table></div></div>`;
  document.querySelectorAll('[data-cot]').forEach(b => b.onclick = async () => {
    const id = b.dataset.cot, t = Number($(`#sp-t-${id}`).value), c = $(`#sp-c-${id}`).value, n = Number($(`#sp-n-${id}`).value);
    if (!(t > 0)) return toast('Escribe la tarifa por auxiliar.');
    if (c === '' || Number(c) < 0 || Number(c) > t) return toast('Escribe el costo (no puede ser mayor que la tarifa).');
    b.disabled = true;
    const err = await intentar(async () => {
      const r = await sb.rpc('soporte_cotizar', { p_id: id, p_tarifa: t, p_costo: Number(c), p_num: n || null, p_obs: $(`#sp-o-${id}`).value.trim() });
      if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 23 (servicios generales).';
      revisar(r); await sincronizar().catch(() => {});
    });
    if (err) { b.disabled = false; return toast(err); }
    toast('Tarifa enviada para aprobación'); pintarApp();
  });
  document.querySelectorAll('[data-sp]').forEach(b => b.onclick = async () => {
    const id = b.dataset.id, a = b.dataset.sp, s = db.solicitudes.find(x => x.id === id);
    const n = Number($(`#sp-n-${id}`).value), o = $(`#sp-o-${id}`).value.trim();
    if (!s) return;
    if (a === 'ACEPTAR') {
      if (n !== s.numAux) return toast(`Cambiaste la cantidad a ${n || '(vacío)'}. «Aceptar» no aplica cambios: usa «Proponer cambios».`);
      if (!confirm(`¿Aceptar la solicitud ${id} tal como está, por ${s.numAux} auxiliares?\n\nSi quieres cambiar la cantidad, pulsa Cancelar y usa «Proponer cambios».`)) return;
    }
    if (a === 'CAMBIOS') {
      if (!Number.isInteger(n) || n < 1 || n > 999) return toast('Escribe la cantidad propuesta (entero de 1 a 999).');
      if (n === s.numAux) return toast('La cantidad es la misma que la solicitada. Si estás de acuerdo, acepta la solicitud.');
      if (!o) return toast('Escribe la observación que explica el cambio.');
    }
    if (a === 'RECHAZAR') {
      if (!o) return toast('Escribe el motivo del rechazo.');
      if (!confirm(`¿Rechazar la solicitud ${id}? Se devuelve al solicitante, que decide si la tramita con otro proveedor.`)) return;
    }
    document.querySelectorAll('[data-sp]').forEach(x => x.disabled = true);
    const err = await soporteResponder(id, a, a === 'CAMBIOS' ? n : null, o);
    if (err) { document.querySelectorAll('[data-sp]').forEach(x => x.disabled = false); return toast(err); }
    toast(a === 'ACEPTAR' ? 'Solicitud ' + id + ' aceptada' : a === 'CAMBIOS' ? 'Cambios enviados al solicitante' : 'Solicitud ' + id + ' rechazada y devuelta al solicitante');
    pintarApp();
  });
  document.querySelectorAll('[data-reabrir]').forEach(b => b.onclick = async () => {
    const id = b.dataset.reabrir, s = db.solicitudes.find(x => x.id === id);
    if (!s) return;
    if (!confirm(`¿Corregir la respuesta de la solicitud ${id}? Vuelve a «Pendiente de Soporte» para responderla de nuevo.${s.personal?.length ? '\n\nSe quitará el personal que ya tiene asignado.' : ''}`)) return;
    b.disabled = true;
    const err = await soporteReabrir(id);
    if (err) { b.disabled = false; return toast(err); }
    toast('Solicitud ' + id + ' devuelta a pendiente');
    pintarApp();
  });
}
function vCamb() {
  if (!puedeCrear()) { vista = 'nueva'; return vNueva(); }
  const cambios = cambiosMios().slice().reverse();
  const rech = db.solicitudes.filter(s => s.anulacion?.porSoporte && !s.externo && esMia(s)).slice(0, 100);
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Respuestas de Soporte Operativo</h1>
    <p class="muted" style="margin:0 0 14px">Soporte propuso cambios a tus solicitudes: acéptalos o recházalos. Si los rechazas, la solicitud vuelve a Soporte, que decide si atiende lo que pediste.</p>
    ${tarjetasCambioServicio()}
    ${cambios.map(s => `<div class="card" style="margin-bottom:14px"><div class="bar"><b style="font-size:16px">${s.id}</b><span class="pill pend">Cambios de Soporte</span></div>
      ${datosSol(s)}
      ${s.soporte.cotizacion ? `<div class="info"><span class="muted">Tarifa propuesta por auxiliar</span> <b>${cop(s.soporte.cotizacion.tarifa)}</b><br><span class="muted">Total por ${s.soporte.propuesta.numAux} auxiliar(es):</span> <b>${cop(s.soporte.cotizacion.tarifa * s.soporte.propuesta.numAux)}</b> <span class="muted">sin IVA</span><br><span class="muted">${esc(s.soporte.usuarioNombre)} · ${fechaHora(s.soporte.at)}</span><br>${esc(s.soporte.observacion)}</div>` : `<div class="info"><span class="muted">Solicitaste</span> <b>${s.numAux}</b> <span class="muted">auxiliares · Soporte propone</span> <b>${s.soporte.propuesta.numAux}</b>
        <br><span class="muted">${esc(s.soporte.usuarioNombre)} · ${fechaHora(s.soporte.at)}</span><br>${esc(s.soporte.observacion)}
        ${s.tarifa != null && verValores() ? `<br><span class="muted">Total con el cambio:</span> <b>${cop(s.tarifa * s.soporte.propuesta.numAux)}</b>` : ''}</div>`}
      <div class="bar" style="justify-content:flex-start;margin-top:10px"><button class="btn" data-cb="ACEPTAR" data-id="${s.id}">${s.soporte.cotizacion ? 'Aprobar tarifa' : 'Aceptar cambios'}</button>
        <button class="btn sec danger" data-cb="RECHAZAR" data-id="${s.id}">${s.soporte.cotizacion ? 'No aprobar' : 'Rechazar cambios'}</button></div></div>`).join('')
      || (cambiosServicioMios().length ? '' : '<div class="card"><p class="muted" style="margin:0">No tienes cambios de Soporte por responder.</p></div>')}
    <div class="card"><h2 style="margin:0 0 4px;font-size:16px">Solicitudes rechazadas</h2>
    <p class="muted" style="margin:0 0 8px">Quedaron cerradas. Si aún necesitas el servicio, crea una solicitud nueva con otro proveedor desde «Nueva solicitud».</p>
    <div class="tw"><table><thead><tr><th>N.º</th><th>Cliente</th><th>Ciudad</th><th>Servicio</th><th>Para cuándo</th><th class="num">Aux.</th><th>Motivo</th></tr></thead><tbody>
    ${rech.map(s => `<tr><td><b>${s.id}</b></td><td>${esc(s.cliente)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}</td><td>${esc(s.fechaServicio || '')} ${esc(s.horaServicio || '')}</td><td class="num">${s.soporte?.numAuxOriginal ?? s.numAux}</td>
      <td>${esc(s.anulacion.motivo)}${s.soporte?.observacion && s.soporte.estado !== 'RECHAZADA' ? `<br><span class="muted">Soporte: ${esc(s.soporte.observacion)}</span>` : ''}<br><span class="muted">${fechaHora(s.anulacion.at)}</span></td></tr>`).join('')
      || '<tr><td colspan="7" class="muted">No tienes solicitudes rechazadas.</td></tr>'}</tbody></table></div></div>`;
  enlazarRespuestaServicio();
  document.querySelectorAll('[data-cb]').forEach(b => b.onclick = async () => {
    const id = b.dataset.id, a = b.dataset.cb;
    if (a === 'RECHAZAR' && !confirm(`¿Rechazar los cambios de Soporte? La solicitud ${id} vuelve a Soporte tal como la pediste, para que la acepte o la rechace.`)) return;
    document.querySelectorAll('[data-cb]').forEach(x => x.disabled = true);
    const err = await solicitanteResponder(id, a);
    if (err) { document.querySelectorAll('[data-cb]').forEach(x => x.disabled = false); return toast(err); }
    toast(a === 'ACEPTAR' ? 'Cambios aceptados: la solicitud ' + id + ' sigue su curso' : 'Cambios rechazados: la solicitud ' + id + ' volvió a Soporte');
    pintarApp();
  });
}

// ---------- Soporte: asignar personal, seguimiento y selfies ----------
const fechaServ = s => s.fechaServicio && s.horaServicio ? new Date(s.fechaServicio + 'T' + s.horaServicio + ':00') : null;
const aceptadaSop = s => s.soporte && habilitada(s) && activa(s);
const cerradaExt = s => !!(s.externo && s.confirmacion);
const faltaAsignar = s => aceptadaSop(s) && !s.confirmacion && !personalCompleto(s);
const nombreSelfie = (p, s) => `${p.nombre} (${p.cedula})`;
function faltaTexto(min) {
  const m = Math.abs(Math.round(min)), h = Math.floor(m / 60), r = m % 60;
  return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : h ? `${h} h ${r} min` : `${r} min`;
}
// Fase de una orden respecto a la hora del servicio: OK (faltan más de 2 h) · DOS_HORAS (faltan ≤ 2 h) · HORA (ya es la hora) · PASADA (más de 12 h después)
function faseSeg(s, ahora = Date.now()) {
  const t = fechaServ(s); if (!t) return { fase: 'OK', texto: 'Sin fecha' };
  const min = (t.getTime() - ahora) / 60000;
  if (min > 120) return { fase: 'OK', min, texto: 'Faltan ' + faltaTexto(min) };
  if (min > 0) return { fase: 'DOS_HORAS', min, texto: 'Faltan ' + faltaTexto(min) };
  if (min > -720) return { fase: 'HORA', min, texto: 'Pasó la hora hace ' + faltaTexto(min) };
  return { fase: 'PASADA', min, texto: 'Hace ' + faltaTexto(min) };
}
// Seguimientos de una orden (los nuevos y los que se registraron con los dos botones anteriores)
const seguimientosDe = s => [...Object.values(s.seguimiento || {}), ...(s.seguimientos || [])].sort((a, b) => a.at - b.at);
const faltaSeguimiento = s => !!s.soporte && !seguimientosDe(s).length;
const AVISO_SEG = 'Soporte Operativo aún no ha registrado ningún seguimiento: es obligatorio al menos uno antes de cerrar el servicio.';
// Alerta: desde 2 h antes del servicio, mientras la orden no tenga ningún seguimiento
function alertasSop(ahora = Date.now()) {
  return db.solicitudes.filter(s => aceptadaSop(s) && !s.confirmacion && faltaSeguimiento(s))
    .map(s => ({ s, tipo: faseSeg(s, ahora).fase })).filter(a => a.tipo !== 'OK');
}
let alertasVistas = new Set();
function pitido() {
  try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = .15; o.start(); o.stop(a.currentTime + .25); } catch (e) { /* sin sonido */ }
}
// Cada 30 s revisa si apareció una alerta nueva (por el paso del tiempo) y avisa en pantalla
function vigilarAlertas() {
  if (!$('.layout') || !sesionActual() || !esOpsSop()) return;
  const act = alertasSop(), claves = new Set(act.map(a => a.s.id + ':' + a.tipo));
  const nuevas = act.filter(a => !alertasVistas.has(a.s.id + ':' + a.tipo));
  alertasVistas = claves;
  pintarContadores();
  if (nuevas.length) {
    pitido(); toast('⏰ ' + nuevas.map(a => a.s.id + (a.tipo === 'DOS_HORAS' ? ' (faltan 2 h)' : ' (sin seguimiento)')).join(' · '));
    if (vista === 'seg' && !document.querySelector('.modal') && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) pintarApp();
  }
}
setInterval(vigilarAlertas, 30000);

function enlaceWA(p, s) {
  const tel = p.celular.length === 10 ? '57' + p.celular : p.celular;
  const msg = `Hola ${p.nombre}. Tienes un servicio de Soporte Operativo (${s.id}) para ${s.fechaServicio} a las ${s.horaServicio}, en ${s.lugar}. El día del servicio, abre este enlace desde tu celular y tómate una selfie: ${enlaceAuxiliar(p.token)}`;
  return `https://wa.me/${tel}?text=${encodeURIComponent(msg)}`;
}
async function verImagen(ruta, titulo) {
  let blob; try { blob = await leerSelfie(ruta); } catch (e) { return toast(mensajeError(e)); }
  const url = URL.createObjectURL(blob);
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="modal-card"><div class="bar"><b>${esc(titulo)}</b><button class="btn" id="m-cerrar">Cerrar</button></div><div class="prev-box"><img class="prev-img" src="${url}" alt="${esc(titulo)}"></div></div>`;
  const cerrar = () => { m.remove(); URL.revokeObjectURL(url); document.removeEventListener('keydown', esc27); };
  const esc27 = e => { if (e.key === 'Escape') cerrar(); };
  m.onclick = e => { if (e.target === m) cerrar(); };
  document.addEventListener('keydown', esc27);
  document.body.appendChild(m); m.querySelector('#m-cerrar').onclick = cerrar;
}
function enlazarImagenes() {
  document.querySelectorAll('[data-selfie]').forEach(b => b.onclick = () => verImagen(b.dataset.selfie, b.dataset.t));
  document.querySelectorAll('[data-copiar]').forEach(b => b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.dataset.copiar); toast('Enlace copiado'); } catch (e) { prompt('Copia el enlace:', b.dataset.copiar); }
  });
}

// Asignar personal: se eligen N personas entre los usuarios del personal operativo (los crea Operaciones en «Personal operativo»).
// Las órdenes asignadas con el sistema anterior (nombre/cédula/celular y enlace) se muestran tal cual, sin cambios.
function vAsig() {
  if (!esOpsSop()) { vista = 'nueva'; return vNueva(); }
  const orden = (a, b) => (fechaServ(a)?.getTime() || 0) - (fechaServ(b)?.getTime() || 0);
  const lista = db.solicitudes.filter(s => aceptadaSop(s) && !s.confirmacion).sort(orden);
  const faltan = lista.filter(s => !personalCompleto(s)), listos = lista.filter(personalCompleto);
  const gente = personalOperativo().filter(u => u.activo);
  const legado = s => (s.personal || []).some(p => !p.uid);
  const estadoFoto = p => `<span class="muted">${textoFoto(p)}${p.selfie ? ' · ' + fechaHora(p.selfie.at) : ''}</span>
    ${p.selfie ? `<button class="btn sec" data-selfie="${esc(p.selfie.ruta)}" data-t="${esc(p.nombre)}">Ver foto</button>` : ''}`;
  const tarjeta = s => { const n = Number(s.numAux), ps = s.personal || [];
    const cab = `<div class="bar"><b style="font-size:16px">${s.id}</b><span class="pill ${personalCompleto(s) ? 'ok' : 'pend'}">Personal ${ps.length} de ${n}</span></div>${datosSol(s)}`;
    if (legado(s)) return `<div class="card" style="margin-bottom:14px">${cab}
      <h2 style="margin:12px 0 0;font-size:14px">Personal asignado <span class="muted">(con el sistema anterior: enlace personal)</span></h2>
      ${ps.map((p, i) => `<div class="enl" style="margin:6px 0"><b>${i + 1}. ${esc(p.nombre)}</b> <span class="muted">${esc(p.cedula)} · ${esc(p.celular)}</span><br>
        ${p.token ? `<button class="btn sec" data-copiar="${esc(enlaceAuxiliar(p.token))}">Copiar enlace</button>
        <a class="btn sec" href="${esc(enlaceWA(p, s))}" target="_blank" rel="noopener">Enviar por WhatsApp</a>` : ''} ${estadoFoto(p)}</div>`).join('')}</div>`;
    return `<div class="card" style="margin-bottom:14px">${cab}
      <h2 style="margin:12px 0 0;font-size:14px">Personal asignado (${n} ${n === 1 ? 'persona' : 'personas'})</h2>
      ${Array.from({ length: n }, (_, i) => { const p = ps[i] || {};
        const opc = gente.slice().sort((x, y) => (sinAcento(y.ciudad) === sinAcento(s.ciudad)) - (sinAcento(x.ciudad) === sinAcento(s.ciudad))); if (p.uid && !opc.some(u => u.id === p.uid)) opc.push({ id: p.uid, nombre: p.nombre, cedula: p.cedula });
        return `<div class="grid fila-per" style="grid-template-columns:2fr 1fr;gap:0 10px;align-items:end"><div><label>${i + 1}. Persona</label>
          <select id="as-${s.id}-${i}"><option value="">Elige a la persona…</option>${opc.map(u => `<option value="${u.id}" ${u.id === p.uid ? 'selected' : ''}>${esc(u.nombre)} · ${esc(u.cedula || '')}${u.ciudad ? ' · ' + esc(u.ciudad) : ''}</option>`).join('')}</select></div>
          <div class="enl">${p.uid ? estadoFoto(p) : ''}</div>
          ${p.uid ? `<div class="pago">Pago por el servicio $ <input type="number" min="0" step="100" inputmode="numeric" id="pg-${s.id}-${p.uid}" value="${pagoDe(s.id, p.uid) ?? ''}" placeholder="Sin costo en el tarifario" ${s.aprobacionSoporte ? 'disabled' : ''}>${s.aprobacionSoporte ? '' : `<button type="button" class="btn sec" data-pg="${s.id}" data-uid="${p.uid}">Guardar pago</button>`}</div>` : ''}</div>`; }).join('')}
      <div class="err" id="as-err-${s.id}"></div>
      <button class="btn" data-guardar="${s.id}">${personalCompleto(s) ? 'Actualizar personal' : 'Guardar personal'}</button></div>`; };
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Asignar personal</h1>
    <p class="muted" style="margin:0 0 14px">Para cada solicitud aceptada elige a las personas que prestarán el servicio. Deben estar creadas antes en <b>Personal operativo</b>; cada una verá su orden al entrar y subirá su foto al llegar.</p>
    ${gente.length ? '' : '<div class="warn" style="margin:0 0 14px">Aún no hay personal operativo creado. Créalo primero en «Personal operativo».</div>'}
    <h2 style="font-size:16px;margin:0 0 8px">Falta asignar (${faltan.length})</h2>
    ${faltan.map(tarjeta).join('') || '<div class="card"><p class="muted" style="margin:0">No hay órdenes pendientes de asignar.</p></div>'}
    <h2 style="font-size:16px;margin:18px 0 8px">Con personal asignado (${listos.length})</h2>
    ${listos.map(tarjeta).join('') || '<div class="card"><p class="muted" style="margin:0">Aún no hay órdenes con personal asignado.</p></div>'}`;
  enlazarImagenes();
  document.querySelectorAll('[data-pg]').forEach(b => b.onclick = async () => {
    const v = $(`#pg-${b.dataset.pg}-${b.dataset.uid}`).value;
    if (v === '' || Number(v) < 0) return toast('Escribe el valor a pagar.');
    const err = await intentar(async () => {
      const r = await sb.rpc('pago_cambiar', { p_id: b.dataset.pg, p_uid: b.dataset.uid, p_valor: Number(v) });
      if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 22 (tarifario y pagos).';
      revisar(r); await sincronizar().catch(() => {});
    });
    toast(err || 'Pago guardado');
  });
  document.querySelectorAll('[data-guardar]').forEach(b => b.onclick = async () => {
    const id = b.dataset.guardar, s = db.solicitudes.find(x => x.id === id), n = Number(s.numAux), err = $('#as-err-' + id);
    const ids = Array.from({ length: n }, (_, i) => $(`#as-${id}-${i}`).value);
    const mal = ids.findIndex(v => !v);
    if (mal >= 0) return err.textContent = `Elige a la persona ${mal + 1}. Se necesitan las ${n}.`;
    if (new Set(ids).size !== ids.length) return err.textContent = 'Una persona está repetida en la orden.';
    b.disabled = true; err.textContent = '';
    const e = await soporteAsignar(id, ids);
    if (e) { b.disabled = false; return err.textContent = e; }
    toast('Personal de ' + id + ' guardado.'); pintarApp();
  });
}

// Personal operativo: Operaciones crea los usuarios (entran con la cédula), los activa o desactiva y les restablece la clave
function vPers() {
  if (!esOpsSop()) { vista = 'nueva'; return vNueva(); }
  const gente = personalOperativo();
  $('#main').innerHTML = `<div class="card"><h1>Personal operativo</h1>
    <p class="muted">Cada persona entra con su <b>cédula</b> como usuario y la clave inicial que le des aquí. Luego la asignas a las órdenes en «Asignar personal».</p>
    <form id="f-pers" class="grid" autocomplete="off">
      <div><label>Nombre completo</label><input id="pe-nombre" maxlength="120" required></div>
      <div><label>Cédula (será su usuario)</label><input id="pe-ced" inputmode="numeric" maxlength="15" required></div>
      <div><label>Celular</label><input id="pe-cel" inputmode="tel" maxlength="15" required></div>
      <div><label>Ciudad</label><input id="pe-ciudad" maxlength="60" list="ciudades-personal" required placeholder="Escribe la ciudad"><datalist id="ciudades-personal">${[...new Set([...CIUDADES, ...gente.map(g => g.ciudad).filter(Boolean)])].sort().map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist></div>
      <div><label>Clave inicial (mín. 6)</label><input id="pe-clave" type="text" minlength="6" required></div>
      <div class="full"><button class="btn">Crear persona</button><div class="err" id="err"></div></div></form>
    <h2 style="margin:18px 0 6px;font-size:15px">Carga masiva de personal</h2>
    <div class="bar" style="justify-content:flex-start"><button class="btn sec" id="p-plantilla">1. Descargar plantilla</button>
      <label style="margin:0">2. Subirla llena</label><input id="p-file" type="file" accept=".xlsx,.xls,.csv" style="max-width:340px"></div>
    <div id="p-res" style="margin-top:10px"></div>
    <div class="tw" style="margin-top:12px"><table><thead><tr><th>Nombre</th><th>Cédula (usuario)</th><th>Celular</th><th>Ciudad</th><th>Creado</th><th>Estado</th><th></th></tr></thead><tbody>
    ${gente.map(u => `<tr><td>${esc(u.nombre)}</td><td>${esc(u.cedula || '')}</td><td>${esc(u.celular || '')}</td><td>${['admin', 'sop_coord'].includes(sesionActual().rol) ? `<input data-ciu="${u.id}" list="ciudades-personal" maxlength="60" value="${esc(u.ciudad || '')}" placeholder="Sin ciudad" style="min-width:170px">` : esc(u.ciudad || 'Sin ciudad')}</td><td>${fechaHora(u.creado)}</td>
      <td><span class="pill ${u.activo ? '' : 'off'}">${u.activo ? 'Activo' : 'Desactivado'}</span></td>
      <td><button class="btn sec" data-pt="${u.id}">${u.activo ? 'Desactivar' : 'Activar'}</button> <button class="btn sec" data-pr="${u.id}">Restablecer clave</button></td></tr>`).join('')
      || '<tr><td colspan="7" class="muted">Aún no hay personal operativo.</td></tr>'}</tbody></table></div></div>`;
  enlazarCargaPersonal();
  document.querySelectorAll('[data-ciu]').forEach(sel => sel.onchange = async () => {
    const p = db.usuarios.find(x => x.id === sel.dataset.ciu);
    if (!sel.value.trim()) { sel.value = p.ciudad || ''; return; }
    const err = await ciudadPersonal(p.id, sel.value.trim());
    toast(err || 'Ciudad de ' + p.nombre + ' actualizada'); vPers();
  });
  $('#f-pers').onsubmit = async e => {
    e.preventDefault();
    const err = await crearPersonal({ nombre: $('#pe-nombre').value, cedula: $('#pe-ced').value, celular: $('#pe-cel').value, clave: $('#pe-clave').value, ciudad: $('#pe-ciudad').value });
    if (err) $('#err').textContent = err; else { toast('Persona creada'); vPers(); }
  };
  document.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { const u = db.usuarios.find(x => x.id === b.dataset.pt);
    if (u.activo && !confirm('¿Desactivar a ' + u.nombre + '? No podrá ingresar ni se podrá asignar a nuevas órdenes.')) return;
    activarPersonal(u.id, !u.activo).then(err => { if (err) return toast(err); toast(u.activo ? 'Persona desactivada' : 'Persona activada'); vPers(); }); });
  document.querySelectorAll('[data-pr]').forEach(b => b.onclick = async () => {
    const u = db.usuarios.find(x => x.id === b.dataset.pr);
    const c = prompt('Nueva clave para ' + u.nombre + ' (mínimo 6 caracteres):');
    if (!c) return;
    if (c.length < 6) return toast('La clave debe tener mínimo 6 caracteres');
    toast(await clavePersonal(u.id, c) || 'Clave actualizada');
  });
}

// Personal operativo: ve sus órdenes y sube su foto al llegar al servicio (pensado para el celular)
function vMis() {
  if (sesionActual().rol !== 'sop_campo') { vista = primeraVista(); return pintarApp(); }
  const ords = db.mias || [];
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Mis servicios</h1>
    <p class="muted" style="margin:0 0 14px">Cuando llegues al servicio, toma tu foto y envíala. Si hace falta, puedes enviar otra.</p>
    ${ords.map(o => `<div class="card" style="margin-bottom:14px"><div class="bar"><b style="font-size:16px">${esc(o.id)}</b>
        <span class="pill ${o.fotoEstado === 'RECHAZADA' ? 'off' : o.selfieAt ? 'ok' : 'pend'}">${o.fotoEstado === 'APROBADA' ? 'Foto aprobada' : o.fotoEstado === 'RECHAZADA' ? 'Foto rechazada' : o.selfieAt ? 'Foto por aprobar' : 'Falta tu foto'}</span></div>
      <table class="kv"><tr><td>Servicio</td><td><b>${esc(o.servicio)}</b></td></tr><tr><td>Cliente</td><td>${esc(o.cliente)} · ${esc(o.ciudad)}</td></tr>
        <tr><td>Cuándo</td><td><b>${esc(o.fecha || '')} ${esc(o.hora || '')}</b></td></tr><tr><td>Te pagan</td><td>${o.pago != null ? `<b>${cop(o.pago)}</b>` : '<span class="muted">Por definir</span>'}</td></tr>${o.lugar ? `<tr><td>Lugar</td><td>${esc(o.lugar)}</td></tr>` : ''}</table>
      ${barraPasos([['Asignado', true], ['Foto enviada', !!o.selfieAt && o.fotoEstado !== 'RECHAZADA'], ['Aprobada', o.fotoEstado === 'APROBADA']])}
      ${o.fotoEstado === 'RECHAZADA' ? `<div class="warn"><b>Tu foto fue rechazada:</b> ${esc(o.fotoMotivo)}<br>Toma una nueva y envíala.</div>` : o.selfieAt ? `<div class="info">✅ Tu foto fue ${o.fotoEstado === 'APROBADA' ? 'aprobada' : 'enviada'} (${fechaHora(o.selfieAt)}).</div>` : ''}
      <input type="file" id="mf-${o.id}" accept="image/*" capture="user" hidden>
      <div id="mp-${o.id}"></div><div class="err" id="me-${o.id}"></div>
      <button class="btn full grande" data-tomar="${o.id}">📷 ${o.selfieAt ? 'Enviar otra foto' : 'Tomar foto'}</button>
      <button class="btn full" data-enviar="${o.id}" hidden>Enviar esta foto</button></div>`).join('')
      || '<div class="card"><p class="muted" style="margin:0">No tienes servicios asignados por ahora.</p></div>'}`;
  const archivos = {};
  document.querySelectorAll('[data-tomar]').forEach(b => { const id = b.dataset.tomar, inp = $('#mf-' + id);
    const lista = async original => { if (!original) return; let f;
      try { f = await marcarFoto(original, (db.mias || []).find(o => String(o.id) === id)?.cliente); } catch (e) { return $('#me-' + id).textContent = 'No se pudo leer la foto. Tómala de nuevo.'; }
      archivos[id] = f; $('#me-' + id).textContent = '';
      $('#mp-' + id).innerHTML = `<img class="prev-img" style="margin-top:12px;border-radius:12px;max-height:340px" src="${URL.createObjectURL(f)}" alt="Tu foto">`;
      document.querySelector(`[data-enviar="${id}"]`).hidden = false; };
    b.onclick = () => abrirCamara(inp, lista);
    inp.onchange = () => lista(inp.files[0]); });
  document.querySelectorAll('[data-enviar]').forEach(b => b.onclick = async () => {
    const id = b.dataset.enviar; if (!archivos[id]) return;
    b.disabled = true; b.textContent = 'Enviando…';
    try { await campoEnviarSelfie(id, archivos[id]); toast('Foto enviada'); pintarApp(); }
    catch (e) { b.disabled = false; b.textContent = 'Enviar esta foto'; $('#me-' + id).textContent = mensajeError(e); }
  });
}

// Seguimiento: alertas 2 horas antes y a la hora del servicio, personal y selfies de cada orden
function vSeg() {
  if (!esOpsSop()) { vista = 'nueva'; return vNueva(); }
  const ahora = Date.now(), act = alertasSop(ahora);
  // Las órdenes sin seguimiento o con fotos por aprobar no desaparecen aunque ya haya pasado la hora
  const lista = db.solicitudes.filter(s => conFotoPendiente(s) || (aceptadaSop(s) && !s.aprobacionSoporte))
    .sort((a, b) => (fechaServ(a)?.getTime() || 0) - (fechaServ(b)?.getTime() || 0));
  const col = { OK: 'ok', DOS_HORAS: 'aviso', HORA: 'alerta', PASADA: 'alerta' }, txt = { OK: 'En tiempo', DOS_HORAS: 'Faltan menos de 2 h', HORA: 'Hora del servicio', PASADA: 'Ya pasó' };
  $('#main').innerHTML = `<h1 style="margin:0 0 4px">Seguimiento de órdenes</h1>
    <p class="muted" style="margin:0 0 10px">Agrega todos los seguimientos que necesites. <b>Mínimo uno es obligatorio</b> para poder cerrar el servicio; desde 2 horas antes se avisa si falta.</p>
    ${act.length ? `<div class="warn" style="margin:0 0 14px"><b>⏰ ${act.length} orden(es) sin seguimiento:</b> ${act.map(a => a.s.id).join(' · ')}</div>` : ''}
    ${lista.map(s => { const f = faseSeg(s, ahora), n = Number(s.numAux), ps = s.personal || [], conSelfie = ps.filter(p => p.selfie).length, segs = seguimientosDe(s);
      return `<div class="card seg ${col[f.fase]}" style="margin-bottom:12px"><div class="bar"><div><b style="font-size:16px">${s.id}</b> <span class="pill ${f.fase === 'OK' ? '' : f.fase === 'DOS_HORAS' ? 'aviso' : 'alerta'}">${txt[f.fase]}</span>
        <span class="muted"> ${esc(f.texto)}</span></div><div><b>${esc(s.fechaServicio)} ${esc(s.horaServicio)}</b></div></div>
        <div class="seg-cuerpo"><div class="seg-izq">${pasos(s)}${cajaCambioServicio(s)}<p style="margin:6px 0"><b>${esc(s.servicio)}</b> <span class="muted">${esc(s.cliente)} · ${esc(s.ciudad)} · ${esc(s.lugar || '')}</span></p>
          <p style="margin:4px 0">Personal: <b>${ps.length} de ${n}</b>${personalCompleto(s) ? '' : ' <span class="pill alerta">Falta asignar</span>'} · Selfies: <b>${conSelfie} de ${n}</b></p>
          ${ps.length ? `<div class="pers">${ps.map(p => personaSeg(s, p)).join('')}</div>` : ''}</div>
          <div class="seg-der"><div class="bar"><b>Seguimientos (${segs.length})</b>${segs.length ? '' : '<span class="pill alerta">Obligatorio al menos uno</span>'}</div>
            <ol class="segs">${segs.map(g => `<li><span class="muted">${fechaHora(g.at)} · ${esc(g.usuarioNombre)}</span><br>${esc(g.nota || 'Seguimiento registrado')}</li>`).join('')}</ol>
            <textarea id="sg-${s.id}" data-borr="${s.id}" rows="2" maxlength="300" placeholder="Escribe el seguimiento…">${esc(borradoresSeg[s.id] || '')}</textarea>
            <button class="btn" data-seg="${s.id}" style="margin-top:8px">＋ Agregar seguimiento</button>${cajaAprobarSop(s)}</div></div></div>`; }).join('')
      || '<div class="card"><p class="muted" style="margin:0">No hay órdenes pendientes por seguir ni aprobar.</p></div>'}`;
  enlazarImagenes(); enlazarFotos(); enlazarAprobarSop(); enlazarCambioServicio();
  document.querySelectorAll('[data-borr]').forEach(t => t.oninput = () => { borradoresSeg[t.dataset.borr] = t.value; });
  document.querySelectorAll('[data-seg]').forEach(b => b.onclick = async () => {
    const id = b.dataset.seg, nota = $('#sg-' + id).value.trim();
    if (!nota) return toast('Escribe el seguimiento antes de agregarlo.');
    b.disabled = true;
    const err = await soporteAnotar(id, nota);
    if (err) { b.disabled = false; return toast(err); }
    delete borradoresSeg[id]; toast('Seguimiento agregado'); pintarApp();
  });
}
const borradoresSeg = {};   // lo escrito sin agregar sobrevive a la actualización automática

// ---------- Auxiliar: enlace personal para la selfie (sin sesión, pensado para el celular) ----------
async function pintarAuxiliar(token) {
  document.body.classList.add('sos');
  const caja = cuerpo => { $('#root').innerHTML = `<div class="login-wrap"><div class="card login aux"><div class="logo-box sos-logo"><img src="logo-sos.jpg" alt="Soporte Operativo"></div>${cuerpo}</div></div>`; };
  caja('<p class="muted">Cargando…</p>');
  let info;
  try { info = await auxiliarInfo(token); } catch (e) { return caja(`<h1>No se pudo cargar</h1><p class="muted">${esc(mensajeError(e))}</p><button class="btn full" onclick="location.reload()">Reintentar</button>`); }
  if (!info || info.anulada) return caja(`<h1>Enlace no válido</h1><p class="muted">${info?.anulada ? 'Esta orden fue anulada.' : 'Este enlace no existe o ya no está vigente.'} Comunícate con Soporte Operativo.</p>`);
  const pintar = (extra = '') => {
    caja(`<h1>Hola, ${esc(info.nombre)}</h1>
      <table class="kv" style="margin:6px 0 10px"><tr><td>Orden</td><td><b>${esc(info.id)}</b></td></tr><tr><td>Servicio</td><td>${esc(info.servicio)}</td></tr>
        <tr><td>Cliente</td><td>${esc(info.cliente)} · ${esc(info.ciudad)}</td></tr><tr><td>Cuándo</td><td><b>${esc(info.fecha)} ${esc(info.hora)}</b></td></tr>
        ${info.lugar ? `<tr><td>Lugar</td><td>${esc(info.lugar)}</td></tr>` : ''}</table>
      ${info.selfieAt ? `<div class="info">✅ Tu selfie ya fue enviada (${fechaHora(info.selfieAt)}). Si hace falta, puedes enviar otra.</div>` : '<p class="muted">Cuando llegues al servicio, tómate una selfie y envíala.</p>'}
      ${extra}
      <input type="file" id="a-foto" accept="image/*" capture="user" hidden>
      <div id="a-prev"></div><div class="err" id="a-err"></div>
      <button class="btn full grande" id="a-tomar">📷 Tomar selfie</button>
      <button class="btn full" id="a-enviar" hidden>Enviar esta foto</button>`);
    let archivo = null;
    const lista = async original => {
      if (!original) return;
      try { archivo = await marcarFoto(original, info.cliente); } catch (e) { return $('#a-err').textContent = 'No se pudo leer la foto. Tómala de nuevo.'; }
      $('#a-err').textContent = '';
      $('#a-prev').innerHTML = `<img class="prev-img" style="margin-top:12px;border-radius:12px;max-height:340px" src="${URL.createObjectURL(archivo)}" alt="Tu selfie">`;
      $('#a-enviar').hidden = false; $('#a-tomar').textContent = '📷 Tomar otra';
    };
    $('#a-tomar').onclick = () => abrirCamara($('#a-foto'), lista);
    $('#a-foto').onchange = e => lista(e.target.files[0]);
    $('#a-enviar').onclick = async () => {
      if (!archivo) return;
      $('#a-enviar').disabled = true; $('#a-tomar').disabled = true; $('#a-enviar').textContent = 'Enviando…';
      try { await auxiliarEnviarSelfie(token, info.id, archivo); info.selfieAt = Date.now(); pintar('<div class="info">✅ ¡Listo! Tu selfie fue enviada.</div>'); }
      catch (e) { $('#a-enviar').disabled = false; $('#a-tomar').disabled = false; $('#a-enviar').textContent = 'Enviar esta foto'; $('#a-err').textContent = mensajeError(e); }
    };
  };
  pintar();
}

// ---------- Confirmaciones ----------
function vConf() {
  if (!puedeConfirmar()) { vista = 'nueva'; return vNueva(); }
  if (confId) return vConfirmar(confId);
  const lista = solicitudesVisibles().filter(s => !s.confirmacion && activa(s) && porConfirmar(s)).slice().reverse();
  $('#main').innerHTML = `<div class="card"><h1>Confirmaciones pendientes</h1>
    <p class="muted">Cuando el servicio se preste, confirma cuántos auxiliares llegaron y sube el soporte (foto o documento).</p>
    <div class="tw"><table><thead><tr><th>N.º</th><th>Servicio para</th><th>Compañía</th><th>Ciudad</th><th>Cliente</th><th>Proveedor</th><th>Tipo de servicio</th><th class="num">Pedidos</th><th>Placa / bodega</th><th>Lugar de actividad</th><th>N.º manifiesto</th><th></th></tr></thead><tbody>
    ${lista.map(s => `<tr><td><b>${s.id}</b></td><td>${esc(s.fechaServicio || '')} ${esc(s.horaServicio || '')}</td><td>${esc(s.compania || '—')}</td><td>${esc(s.ciudad)}</td><td>${esc(s.cliente)}</td><td>${esc(s.proveedor)}</td><td>${esc(s.servicio)}</td><td class="num">${s.numAux ?? '—'}</td><td>${s.tipoRef ? esc(s.tipoRef) + ': ' + esc(placaCompleta(s)) : '—'}</td><td>${esc(s.lugar || '—')}</td><td>${esc(s.manifiesto || '—')}</td><td><button class="btn" data-conf="${s.id}">Confirmar</button></td></tr>`).join('')
      || '<tr><td colspan="9" class="muted">No hay solicitudes pendientes de confirmar.</td></tr>'}</tbody></table></div></div>`;
  document.querySelectorAll('[data-conf]').forEach(b => b.onclick = () => { confId = b.dataset.conf; vConf(); });
}
function vConfirmar(id) {
  const s = db.solicitudes.find(x => x.id === id);
  if (!s || s.confirmacion || s.anulacion || !porConfirmar(s)) { confId = null; return vConf(); }
  $('#main').innerHTML = `${faltaSeguimiento(s) ? `<div class="warn" style="max-width:760px;margin:0 0 10px">⚠️ ${AVISO_SEG}</div>` : ''}<div class="card" style="max-width:760px"><div class="bar"><button class="btn sec" id="volver">← Volver</button>${puedeAnular() ? '<button class="btn sec danger" id="c-anular">Anular solicitud</button>' : ''}</div>
    <h1 style="margin-top:14px">Confirmar servicio ${s.id}</h1>
    <div class="info" style="margin-top:8px"><b style="font-size:14px">${esc(s.servicio)}</b><br><span class="muted">${esc(s.proveedor)} · ${esc(s.cliente)} · ${esc(s.ciudad)}<br>
      ${esc(s.fechaServicio || '')} ${esc(s.horaServicio || '')} · ${s.tipoRef ? esc(s.tipoRef) + ': ' + esc(placaCompleta(s)) : ''}</span></div>
    <div class="grid">
      <div><label>Auxiliares solicitados</label><input value="${s.numAux ?? ''}" disabled></div>
      <div><label>Auxiliares que llegaron *</label><input id="c-llegaron" type="number" min="0" max="${s.numAux}" step="1" inputmode="numeric"></div>
      <div class="full" id="c-aviso"></div>
      <div class="full"><button type="button" class="btn sec" id="c-desc-btn">Generar descuento</button>
        <div id="c-desc" class="info" hidden>
          <label style="display:flex;gap:8px;align-items:flex-start;font-weight:600;margin:0 0 8px"><input type="radio" name="c-dt" value="TARDE" style="width:auto;margin-top:3px"> 1. Llegada tarde (descuenta el 10 % del valor)</label>
          ${V('<label style="display:flex;gap:8px;align-items:flex-start;font-weight:600;margin:0 0 8px"><input type="radio" name="c-dt" value="CANC" style="width:auto;margin-top:3px"> 2. Cancelación (el total de la solicitud cambia al valor que anotes)</label>')}
          <div id="c-tarde-box" hidden><label>¿A cuántos auxiliares se aplica el 10 %? <span class="muted">(vacío = a todos los que llegaron)</span></label><input id="c-tarde-n" type="number" min="1" step="1" inputmode="numeric" placeholder="Todos"></div>
          <div id="c-canc-box" hidden><label>Nuevo total de la solicitud ($) *</label><input id="c-canc" type="number" min="0" step="1" inputmode="numeric" placeholder="Ej. 150000"></div>
          <div id="c-desc-res" style="margin-top:8px"></div>
          <button type="button" class="btn sec" id="c-desc-quitar" style="margin-top:8px">Quitar descuento</button>
        </div></div>
      <div class="full"><label>Soporte (foto o documento) <span id="c-sop-obl">*</span></label><input id="c-archivo" type="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"><p class="muted">Foto, PDF, Word o Excel. Máximo 5 MB; las fotos se reducen solas.</p><div id="c-prev"></div></div>
      <div class="full"><label>Observaciones <span id="c-obl" class="muted">(opcional)</span></label><textarea id="c-obs" rows="3" maxlength="500"></textarea></div>
    </div>
    <button class="btn full" id="c-ok" disabled>Confirmar servicio</button><div class="err" id="err"></div></div>`;
  let dt = '';
  const pedido = s.tarifa != null ? s.tarifa * s.numAux : null;
  const val = () => {
    const n = $('#c-llegaron').value, ll = Number(n), dif = n !== '' && ll !== s.numAux;
    $('#c-canc-box').hidden = dt !== 'CANC'; $('#c-tarde-box').hidden = dt !== 'TARDE';
    const base = s.tarifa != null && n !== '' ? s.tarifa * ll : null;
    const vc = $('#c-canc').value, vcn = Number(vc);
    let descOk = true, res = '';
    if (dt === 'TARDE') {
      const tn = $('#c-tarde-n').value, nT = tn === '' ? ll : Number(tn);
      descOk = base != null && Number.isInteger(nT) && nT >= 1 && nT <= ll;
      const dsc = descOk ? Math.round(s.tarifa * nT * .1) : 0;
      res = base == null ? '<span class="muted">Escribe primero cuántos auxiliares llegaron.</span>'
        : !descOk ? `<span style="color:var(--danger)">Escribe un número de auxiliares entre 1 y ${ll}.</span>`
        : verValores() ? `Valor ${cop(base)} − 10 % de ${nT} de ${ll} auxiliar(es) (${cop(dsc)}) = <b>${cop(base - dsc)}</b>` : `Se descuenta el 10 % a ${nT} de ${ll} auxiliar(es).`;
    } else if (dt === 'CANC') {
      descOk = vc !== '' && Number.isInteger(vcn) && vcn >= 0;
      res = descOk ? `El total pasa de ${cop(pedido)} a <b>${cop(vcn)}</b>` : '<span class="muted">Anota el nuevo total (entero, 0 o más).</span>';
    }
    $('#c-desc-res').innerHTML = res;
    $('#c-sop-obl').textContent = dt === 'CANC' ? '(opcional en cancelación)' : '*';
    $('#c-desc-btn').textContent = dt ? 'Descuento: ' + (dt === 'TARDE' ? 'llegada tarde' : 'cancelación') : 'Generar descuento';
    const ok = n !== '' && Number.isInteger(ll) && ll >= 0 && ll <= s.numAux && descOk && (dt === 'CANC' || $('#c-archivo').files.length) && (!dif || $('#c-obs').value.trim());
    $('#c-aviso').innerHTML = n === '' ? '' : (ll > s.numAux || ll < 0 || !Number.isInteger(ll)) ? `<div class="warn">${ll > s.numAux ? `El número de auxiliares que llegaron no puede ser mayor al solicitado (<b>${s.numAux}</b>).` : 'Escribe un número entero de 0 en adelante.'}</div>` : dif
      ? `<div class="warn">Llegaron <b>${ll}</b> de <b>${s.numAux}</b> solicitados (faltan ${s.numAux - ll}). Explica el motivo en observaciones.</div>`
      : '<div class="info" style="margin:0">Llegó la cantidad completa.</div>';
    $('#c-obl').textContent = dif ? '(obligatorio: la cantidad no coincide)' : '(opcional)';
    $('#c-ok').disabled = !ok;
  };
  ['#c-llegaron', '#c-archivo', '#c-obs', '#c-canc', '#c-tarde-n'].forEach(i => { $(i).oninput = val; $(i).onchange = val; });
  $('#c-desc-btn').onclick = () => { $('#c-desc').hidden = !$('#c-desc').hidden; };
  document.querySelectorAll('[name=c-dt]').forEach(r => r.onchange = () => { dt = r.value; val(); });
  $('#c-desc-quitar').onclick = () => { dt = ''; document.querySelectorAll('[name=c-dt]').forEach(r => r.checked = false); $('#c-canc').value = ''; $('#c-tarde-n').value = ''; $('#c-desc').hidden = true; val(); };
  let prevUrl = null;
  $('#c-archivo').addEventListener('change', () => {
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    const f = $('#c-archivo').files[0];
    if (!f) { prevUrl = null; return $('#c-prev').innerHTML = ''; }
    prevUrl = URL.createObjectURL(f);
    $('#c-prev').innerHTML = `<div class="prev-box" style="margin-top:8px">${previaHTML(prevUrl, f.name, f.type)}</div><p class="muted">Vista previa de «${esc(f.name)}» (${(f.size / 1024).toFixed(0)} KB). Revísalo antes de confirmar.</p>`;
  });
  $('#volver').onclick = () => { confId = null; vConf(); };
  if ($('#c-anular')) $('#c-anular').onclick = () => accionAnular(id);
  $('#c-ok').onclick = async () => {
    $('#c-ok').disabled = true;
    const err = await confirmarSolicitud(id, { llegaron: $('#c-llegaron').value, observaciones: $('#c-obs').value.trim(), descuento: dt ? { tipo: dt, valor: $('#c-canc').value, cantidad: $('#c-tarde-n').value } : null, archivo: $('#c-archivo').files[0] || null });
    if (err) { $('#err').textContent = err; return val(); }
    confId = null; toast('Servicio ' + id + ' confirmado'); pintarApp();
  };
}
// ---------- Documento «Solicitud de servicio» (para enviar al cliente) ----------
let ds = { cliente: '', desde: '', hasta: '', tarifas: true };
function dsLista() {
  return solicitudesVisibles().filter(s => s.cliente === ds.cliente && s.fechaServicio
    && (!ds.desde || s.fechaServicio >= ds.desde) && (!ds.hasta || s.fechaServicio <= ds.hasta))
    .sort((x, y) => (x.fechaServicio + x.horaServicio).localeCompare(y.fechaServicio + y.horaServicio));
}
function vDocSol() {
  const lista = ds.cliente ? dsLista() : [];
  const clientes = [...new Set(solicitudesVisibles().map(s => s.cliente))].sort((a, b) => a.localeCompare(b, 'es'));
  $('#main').innerHTML = `<div class="card"><h1>Solicitud de servicio</h1>
    <p class="muted">Genera el documento para enviar al cliente: qué servicios se solicitan, para cuándo y en qué cantidad. Se filtra por la <b>fecha del servicio</b>.</p>
    <div class="filters" style="max-width:900px">
      <div style="grid-column:span 2"><label>Cliente *</label><select id="d-cli">${opts(clientes, ds.cliente, clientes.length ? 'Selecciona el cliente…' : 'Aún no hay solicitudes')}</select></div>
      <div><label>Servicio desde</label><input type="date" id="d-desde" value="${ds.desde}"></div>
      <div><label>Servicio hasta</label><input type="date" id="d-hasta" value="${ds.hasta}"></div>
    </div>
    ${V(`<label style="display:flex;gap:8px;align-items:center;font-weight:600;margin:0 0 14px"><input type="checkbox" id="d-tar" style="width:auto" ${ds.tarifas ? 'checked' : ''}> Incluir tarifas y totales en el documento</label>`)}
    ${ds.cliente ? `<p class="muted">${lista.length} servicio(s) para ${esc(ds.cliente)}${ds.desde || ds.hasta ? ' en el rango elegido' : ''}.</p>` : ''}
    ${lista.length ? `<div class="tw"><table><thead><tr><th>N.º</th><th>Para cuándo</th><th>Ciudad</th><th>Proveedor</th><th>Servicio</th><th class="num">Cant.</th><th>Placa / bodega</th><th>Lugar de actividad</th><th>N.º manifiesto</th></tr></thead><tbody>
      ${lista.map(s => `<tr><td>${s.id}${s.anulacion ? ' <span class="pill off">Anulada</span>' : ''}</td><td>${esc(s.fechaServicio)} ${esc(s.horaServicio)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.proveedor)}</td><td>${esc(s.servicio)}</td><td class="num">${s.numAux}</td><td>${esc(s.tipoRef)}: ${esc(placaCompleta(s))}</td><td>${esc(s.lugar || '—')}</td><td>${esc(s.manifiesto || '—')}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <button class="btn full" id="d-gen" ${lista.length ? '' : 'disabled'}>Ver documento (descargar PDF o imprimir)</button></div>`;
  $('#d-cli').onchange = e => { ds.cliente = e.target.value; vDocSol(); };
  $('#d-desde').onchange = e => { ds.desde = e.target.value; vDocSol(); };
  $('#d-hasta').onchange = e => { ds.hasta = e.target.value; vDocSol(); };
  if ($('#d-tar')) $('#d-tar').onchange = e => { ds.tarifas = e.target.checked; };
  $('#d-gen').onclick = () => abrirDocSol(lista);
}
// Valor vigente de una solicitud: si ya fue confirmada, el total confirmado (con llegada tarde o cancelación); si no, tarifa × solicitados
const valorSol = s => s.confirmacion && s.confirmacion.totalConfirmado != null ? s.confirmacion.totalConfirmado : (s.tarifa || 0) * s.numAux;
const notaConf = s => {
  const c = s.confirmacion; if (!c) return '';
  const d = c.descuento;
  if (d?.tipo === 'CANC') return 'Cancelación: valor ajustado';
  const p = [];
  if (c.llegaron !== s.numAux) p.push(`Llegaron ${c.llegaron} de ${s.numAux}`);
  if (d?.tipo === 'TARDE') p.push(`Llegada tarde: 10 % de descuento a ${d.cantidad}`);
  return p.join(' · ');
};
// f: cliente y fechas elegidos · sop: documento de Soporte Operativo (logo y colores SOS, aprobación de Soporte)
function abrirDocSol(lista, f = ds, sop = false) {
  const t = f.tarifas && verValores();
  const fmt = f => f ? f.split('-').reverse().join('/') : '';
  const periodo = f.desde || f.hasta ? `${fmt(f.desde) || '…'} al ${fmt(f.hasta) || '…'}` : `${fmt(lista[0].fechaServicio)} al ${fmt(lista[lista.length - 1].fechaServicio)}`;
  const vigentes = lista.filter(activa), hayAnul = lista.some(s => s.anulacion);
  const totalAux = vigentes.reduce((x, s) => x + s.numAux, 0);
  const totalVal = vigentes.reduce((x, s) => x + valorSol(s), 0);
  // El documento muestra quién aprobó (no quién lo genera). Si todo tiene la misma aprobación va en el encabezado; si no, en cada servicio.
  const apr = s => sop ? s.aprobacionSoporte : s.aprobacion;
  const sello = s => apr(s) ? `${apr(s).usuarioNombre} el ${fechaHora(apr(s).at)}` : '';
  const unica = vigentes.length && vigentes.every(s => apr(s) && sello(s) === sello(vigentes[0])) ? apr(vigentes[0]) : null;
  const encAprob = unica ? `<div><b>Aprobado por:</b> ${esc(unica.usuarioNombre)}</div><div></div><div><b>Fecha y hora de aprobación:</b> ${esc(fechaHora(unica.at))}</div>`
    : `<div><b>Aprobado por:</b> ${vigentes.some(apr) ? 'ver en cada servicio' : vigentes.length ? 'pendiente de aprobación' : '—'}</div>`;
  const notaAprob = s => unica || s.anulacion ? '' : `<br><span class="apb">${apr(s) ? 'Aprobado por ' + esc(sello(s)) : 'Pendiente de aprobación'}</span>`;
  const logo = new URL(sop ? 'logo-sos.jpg' : 'logo-integra.png', location.href).href;
  const titulo = sop ? 'Orden de servicio' : 'Solicitud de servicio';
  const css = `body{font-family:Arial,Helvetica,sans-serif;color:#1b1b1b;margin:28px;font-size:12px}
    .top{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #2f6b1f;padding-bottom:10px}
    .top img{height:54px}.top h1{margin:0;font-size:20px;color:#2f6b1f;text-align:right}.top p{margin:2px 0 0;text-align:right;color:#555}
    .datos{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin:14px 0}.datos b{color:#2f6b1f}
    table{width:100%;border-collapse:collapse;margin-top:8px}th{background:#2f6b1f;color:#fff;font-size:11px;text-align:left}
    th,td{border:1px solid #cfd8c4;padding:6px 7px;vertical-align:top}.n{text-align:right;white-space:nowrap}tr.tot td{font-weight:bold;background:#eef7e0}
      .txt{margin:14px 0}.pie{margin-top:22px;font-size:10px;color:#666}
    tr.anu td{color:#888}tr.anu td:not(:nth-child(4)){text-decoration:line-through}.apb{color:#2f6b1f;font-size:11px;font-weight:bold}.nc{color:#8a5a00;font-size:11px;font-weight:bold}.anm{margin-top:4px;color:#b42318;font-size:11px;text-decoration:none}
    tbody tr:not(.tot) td:first-child{white-space:nowrap}
    ${sop ? `.top{border-bottom:5px solid #f3ad11}.top img{height:84px;border-radius:12px}.top h1,.datos b,.apb{color:#0b3d78}th{background:#0b3d78}th,td{border-color:#cdd8ee}tr.tot td{background:#fdf0cf}
    body .barra button{border-color:#0b3d78;background:#0b3d78}body .barra button.sec{background:#fff;color:#0b3d78}` : ''}
    .barra{display:flex;gap:10px;justify-content:flex-end;align-items:center;flex-wrap:wrap;margin-bottom:18px}
    .barra button{font:bold 14px Arial,sans-serif;padding:10px 18px;border-radius:8px;border:2px solid #2f6b1f;background:#2f6b1f;color:#fff;cursor:pointer}
    .barra button.sec{background:#fff;color:#2f6b1f}.barra button:disabled{opacity:.6}
    @media print{body{margin:14mm}.barra{display:none}}`;
  const nombrePdf = `${titulo} - ${f.cliente} ${fechaISO(Date.now())}.pdf`.replace(/[\\/:*?"<>|]/g, '-');
  const filas = lista.map(s => { const an = s.anulacion; return `<tr class="${an ? 'anu' : ''}"><td>${esc(s.id)}</td><td>${esc(fmt(s.fechaServicio))}<br>${esc(s.horaServicio)}</td>${sop ? `<td>${esc(s.cliente)}</td>` : ''}<td>${esc(s.ciudad)}</td><td>${esc(s.servicio)}${s.observaciones ? `<br><i>${esc(s.observaciones)}</i>` : ''}${!an && notaConf(s) ? `<br><span class="nc">${esc(notaConf(s))}</span>` : ''}${notaAprob(s)}${an ? `<div class="anm"><b>ANULADA</b> el ${esc(fechaHora(an.at))} por ${esc(an.usuarioNombre)}.<br>Motivo: ${esc(an.motivo)}</div>` : ''}</td><td class="n">${s.numAux}</td><td>${esc(s.tipoRef)}: ${esc(placaCompleta(s))}</td><td>${esc(s.lugar || '—')}</td><td>${esc(s.manifiesto || '—')}</td>${t ? `<td class="n">${cop(s.tarifa)}</td><td class="n">${an ? '—' : cop(valorSol(s))}</td>` : ''}</tr>`; }).join('');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${titulo} - ${esc(f.cliente)}</title><style>${css}</style></head><body>
    <div class="barra"><span id="b-aviso"></span><button id="b-pdf">Descargar PDF</button><button id="b-imp" class="sec">Imprimir</button></div>
    <div id="hoja">
    <div class="top"><img src="${logo}" alt="${sop ? 'Soporte Operativo' : 'Integra'}"><div><h1>${titulo.toUpperCase()}</h1><p>${sop ? 'Soporte Operativo' : 'Servicios complementarios'}</p></div></div>
    <div class="datos"><div><b>Cliente:</b> ${esc(f.cliente)}</div><div><b>Fecha de emisión:</b> ${esc(fmt(fechaISO(Date.now())))}</div>
      <div><b>Servicios para el período:</b> ${esc(periodo)}</div>${encAprob}</div>
    <p class="txt">${sop ? 'Soporte Operativo relaciona a continuación los servicios aprobados, con sus fechas, horas y cantidades.' : 'Por medio del presente se solicita la prestación de los servicios complementarios relacionados a continuación, para las fechas, horas y cantidades indicadas.'}</p>
    <table><thead><tr><th>N.º</th><th>Para cuándo</th>${sop ? '<th>Subcliente</th>' : ''}<th>Ciudad</th><th>Servicio</th><th class="n">Cantidad (auxiliares)</th><th>Placa / bodega</th><th>Lugar de actividad</th><th>N.º manifiesto</th>${t ? '<th class="n">Tarifa unitaria (sin IVA)</th><th class="n">Total (sin IVA)</th>' : ''}</tr></thead>
      <tbody>${filas}<tr class="tot"><td colspan="${sop ? 5 : 4}">TOTAL${hayAnul ? ' (sin solicitudes anuladas)' : ''}</td><td class="n">${totalAux}</td><td></td><td></td><td></td>${t ? `<td></td><td class="n">${cop(totalVal)}</td>` : ''}</tr></tbody></table>
    <p class="pie">Documento generado el ${esc(fechaHora(Date.now()).replace(/\.$/, ''))}.${t ? ' Valores sin IVA.' : ''}${hayAnul ? ' Las solicitudes anuladas se muestran como referencia y no suman al total.' : ''}</p></div><script src="https://cdn.jsdelivr.net/npm/html2pdf.js@0.14.0/dist/html2pdf.bundle.min.js"><\/script></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return toast('El navegador bloqueó la ventana. Permite ventanas emergentes para este sitio.');
  w.document.open(); w.document.write(html); w.document.close();
  // No imprime solo: el documento queda a la vista con los botones Descargar PDF e Imprimir
  const bPdf = w.document.getElementById('b-pdf'), aviso = w.document.getElementById('b-aviso');
  w.document.getElementById('b-imp').onclick = () => { w.focus(); w.print(); };
  bPdf.onclick = async () => {
    if (!w.html2pdf) return aviso.textContent = 'Aún se está cargando la descarga. Espera unos segundos e intenta de nuevo.';
    bPdf.disabled = true; aviso.textContent = 'Generando PDF…';
    try {
      await w.html2pdf().set({
        margin: 8, filename: nombrePdf, image: { type: 'jpeg', quality: .95 }, html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' }
      }).from(w.document.getElementById('hoja')).save();
      aviso.textContent = 'PDF descargado.';
    } catch (e) { aviso.textContent = 'No se pudo generar el PDF. Usa Imprimir y elige «Guardar como PDF».'; }
    bPdf.disabled = false;
  };
}

// ---------- Carga masiva ----------
const sinAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
function buscar(lista, v) { const k = sinAcento(v); return lista.find(x => sinAcento(x) === k) || null; }
function aFecha(v) {
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((Math.floor(v) - 25569) * 864e5)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); }
  const t = String(v).trim(); let m;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) var [y, mo, d] = [m[1], m[2], m[3]];
  else if ((m = t.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/))) var [d, mo, y] = [m[1], m[2], m[3]];
  else return null;
  const f = new Date(+y, +mo - 1, +d);
  if (f.getFullYear() !== +y || f.getMonth() !== +mo - 1 || f.getDate() !== +d) return null;
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
function aHora(v) {
  if (typeof v === 'number' && v >= 0 && v < 1) { const mi = Math.round(v * 1440) % 1440; return String(Math.floor(mi / 60)).padStart(2, '0') + ':' + String(mi % 60).padStart(2, '0'); }
  const m = String(v).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return m[1].padStart(2, '0') + ':' + m[2];
}
function validarFila(f) {
  const e = [];
  const proveedor = buscar(PROVEEDORES, f[2]), compania = buscar(COMPANIAS, f[12]);
  const ciudad = buscar(ciudadesPara(proveedor, compania), f[0]); if (!ciudad) e.push('Ciudad o regional no válida');
  const nombre = buscar(clientesTodos(), f[1]), cliente = nombre && proveedor === 'SOPORTE OPERATIVO' ? aliasTarifa(compania, nombre) : nombre; if (!cliente) e.push('Cliente no está en la lista');
  if (!proveedor) e.push('Proveedor debe ser MK o SOPORTE OPERATIVO');
  let servicio = null;
  if (ciudad && proveedor) {
    servicio = buscar(serviciosPara(proveedor, ciudad, compania, cliente).map(s => s.servicio).filter(n => n !== 'OTRO'), f[3]);
    if (!servicio) e.push(`«${String(f[3]).trim() || 'vacío'}» no existe para ${proveedor} en ${ciudad}`);
  }
  const n = Number(f[4]); if (!(Number.isInteger(n) && n >= 1)) e.push('N° de auxiliares debe ser un entero ≥ 1');
  const fecha = aFecha(f[5]); if (!fecha) e.push('Fecha inválida (AAAA-MM-DD)');
  const hora = aHora(f[6]); if (!hora) e.push('Hora inválida (HH:MM)');
  const tipoRef = buscar(['PLACA', 'BODEGA'], f[7]); if (!tipoRef) e.push('Tipo debe ser PLACA o BODEGA');
  let ref = String(f[8] ?? '').trim();
  if (tipoRef === 'PLACA') ref = ref.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!ref) e.push('Falta la placa o bodega');
  const lugar = String(f[11] ?? '').trim().slice(0, 120); if (!lugar) e.push('Falta el lugar de actividad (columna L)');
  if (!compania) e.push('Compañía debe ser INTEGRA u ORION (columna M)');
  const vehiculo = tipoRef === 'PLACA' ? buscar(VEHICULOS, f[13]) : '';
  if (tipoRef === 'PLACA' && !vehiculo) e.push('Falta el tipo de vehículo en la columna N (' + VEHICULOS.join(', ') + '). Si tu plantilla no la tiene, descárgala de nuevo');
  return { e, v: { compania, ciudad, cliente, proveedor, servicio, numAux: n, fecha, hora, tipoRef, vehiculo: vehiculo || '', referencia: ref, lugar, manifiesto: String(f[10] ?? '').trim().slice(0, 40), observaciones: String(f[9] ?? '').trim().slice(0, 500) } };
}
let masiva = null;
// Con tarifario cargado la plantilla se arma al momento, con los servicios vigentes en una segunda hoja
function plantillaMasiva() {
  const cab = ['CIUDAD', 'CLIENTE', 'PROVEEDOR', 'TIPO DE SERVICIO', 'N° AUXILIARES', 'FECHA DEL SERVICIO (AAAA-MM-DD)', 'HORA DEL SERVICIO (HH:MM)', 'TIPO (PLACA o BODEGA)', 'PLACA O BODEGA', 'OBSERVACIONES', 'N° DE MANIFIESTO (opcional)', 'LUGAR DE ACTIVIDAD (obligatorio)', 'COMPAÑÍA (INTEGRA u ORION)', 'TIPO DE VEHÍCULO (si es PLACA)'];
  const ws = XLSX.utils.aoa_to_sheet([cab]); ws['!cols'] = cab.map(c => ({ wch: Math.max(18, c.length + 2) }));
  const lista = [['PROVEEDOR', 'COMPAÑÍA', 'CLIENTE DE LA TARIFA', 'CIUDAD', 'TIPO DE SERVICIO'],
    ...TARIFARIO.filter(t => /^(INTEGRA|ORION)/.test(llave(t.compania))).map(t => ['SOPORTE OPERATIVO', t.compania, t.cliente, t.regional, t.servicio]),
    ...CATALOGO.filter(s => s.prov === 'MK').map(s => ['MK', 'TODAS', 'TODOS', 'TODAS', s.servicio])];
  const ws2 = XLSX.utils.aoa_to_sheet(lista); ws2['!cols'] = [{ wch: 22 }, { wch: 16 }, { wch: 28 }, { wch: 18 }, { wch: 60 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'SOLICITUDES'); XLSX.utils.book_append_sheet(wb, ws2, 'SERVICIOS DISPONIBLES');
  XLSX.writeFile(wb, 'PLANTILLA CARGA MASIVA SOLICITUDES.xlsx');
}
function vMasiva() {
  const m = masiva;
  $('#main').innerHTML = `<div class="card"><h1>Carga masiva de solicitudes</h1>
    <p class="muted">1) Descarga la plantilla y llénala (una fila por solicitud, máx. 500). 2) Súbela aquí y revisa la vista previa. 3) Si todo está correcto, carga.</p>
    <div class="bar" style="justify-content:flex-start;margin-top:12px"><a class="btn sec" href="plantilla-carga-masiva.xlsx" download="PLANTILLA CARGA MASIVA SOLICITUDES.xlsx">Descargar plantilla</a>
    <input id="m-file" type="file" accept=".xlsx,.xls,.csv" style="max-width:340px"></div>
    <div id="m-res" style="margin-top:16px"></div></div>`;
  document.querySelector('a[download^="PLANTILLA CARGA"]').onclick = ev => { if (TARIFARIO.length) { ev.preventDefault(); plantillaMasiva(); } };
  $('#m-file').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const ws = wb.Sheets['SOLICITUDES'] || wb.Sheets[wb.SheetNames.find(n => n !== 'INSTRUCCIONES') || wb.SheetNames[0]];
      const filas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }).slice(1)
        .map((f, i) => ({ n: i + 2, f })).filter(x => x.f.slice(0, 14).some(c => String(c).trim() !== ''));
      if (!filas.length) { masiva = null; return pintarMasiva('<div class="warn">El archivo no tiene filas para cargar.</div>'); }
      if (filas.length > 500) { masiva = null; return pintarMasiva('<div class="warn">Máximo 500 filas por carga.</div>'); }
      masiva = filas.map(x => ({ n: x.n, ...validarFila(x.f) }));
      pintarMasiva();
    } catch (err) { masiva = null; pintarMasiva('<div class="warn">No se pudo leer el archivo. Usa la plantilla en formato .xlsx.</div>'); }
  };
  if (m) pintarMasiva();
}
function pintarMasiva(aviso) {
  const r = $('#m-res');
  if (aviso) return r.innerHTML = aviso;
  const malas = masiva.filter(x => x.e.length), buenas = masiva.length - malas.length;
  r.innerHTML = `${malas.length ? `<div class="warn"><b>${malas.length}</b> fila(s) con error. Corrige el archivo y vuelve a subirlo: no se carga nada hasta que todas estén correctas.</div>`
      : `<div class="info" style="margin:0">Las <b>${buenas}</b> filas están correctas y listas para cargar.</div>`}
    <div class="tw" style="margin-top:12px"><table><thead><tr><th>Fila</th><th>Estado</th><th>Compañía</th><th>Ciudad</th><th>Cliente</th><th>Proveedor</th><th>Tipo de servicio</th><th class="num">Aux.</th><th>Fecha / hora</th><th>Placa / bodega</th><th>Lugar</th><th>Manifiesto</th></tr></thead><tbody>
    ${masiva.map(x => `<tr><td>${x.n}</td><td>${x.e.length ? `<span class="pill off">Error</span><br><span class="muted" style="color:var(--danger)">${x.e.map(esc).join('<br>')}</span>` : '<span class="pill">OK</span>'}</td>
      <td>${esc(x.v.compania)}</td><td>${esc(x.v.ciudad)}</td><td>${esc(x.v.cliente)}</td><td>${esc(x.v.proveedor)}</td><td>${esc(x.v.servicio)}</td><td class="num">${x.v.numAux || ''}</td><td>${esc(x.v.fecha)} ${esc(x.v.hora)}</td><td>${esc(x.v.tipoRef)} ${esc(placaCompleta(x.v))}</td><td>${esc(x.v.lugar)}</td><td>${esc(x.v.manifiesto || '—')}</td></tr>`).join('')}</tbody></table></div>
    <button class="btn full" id="m-ok" ${malas.length ? 'disabled' : ''}>Cargar ${masiva.length} solicitudes</button>`;
  $('#m-ok').onclick = async () => {
    const cant = masiva.length;
    $('#m-ok').disabled = true;
    try { await crearSolicitudes(masiva.map(x => x.v)); } catch (e) { $('#m-ok').disabled = false; return toast(mensajeError(e)); }
    masiva = null; vista = 'lista'; toast(cant + ' solicitudes cargadas. Quedan pendientes de confirmar.'); pintarApp();
  };
}
function descargar(hoja, cab, filas) {
  const ws = XLSX.utils.aoa_to_sheet([cab, ...filas]);
  ws['!cols'] = cab.map(() => ({ wch: 24 }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, hoja);
  XLSX.writeFile(wb, `Servicios complementarios - ${hoja} ${fechaISO(Date.now())}.xlsx`);
}

// Excel sin las columnas de dinero para quien no aprueba
const COL_VALOR = ['Tarifa unitaria', 'Total pedido', 'Total confirmado', 'Valor del descuento'];
function descargarSinValores(hoja, cab, filas) {
  if (verValores()) return descargar(hoja, cab, filas);
  const keep = cab.map((h, i) => COL_VALOR.includes(h) ? -1 : i).filter(i => i >= 0);
  descargar(hoja, keep.map(i => cab[i]), filas.map(f => keep.map(i => f[i])));
}

// ---------- Usuarios (admin) ----------
function vUsuarios() {
  $('#main').innerHTML = `<div class="card"><h1>Usuarios</h1><p class="muted">Quien se registra aquí puede ingresar con su correo y clave.</p>
    <form id="f-user" class="grid" autocomplete="off">
      <div><label>Nombre</label><input id="u-nombre" required></div>
      <div><label>Correo</label><input id="u-correo" type="email" required></div>
      <div><label>Clave inicial (mín. 6)</label><input id="u-clave" type="text" minlength="6" required></div>
      <div><label>Rol</label><select id="u-rol"><option value="crea_confirma">Crea y confirma (crea, confirma y anula)</option><option value="aprobador">Aprueba (crea, confirma, anula y aprueba)</option><option value="sop_coord">Soporte · Gerente (acepta, propone cambios o rechaza)</option><option value="sop_ops">Soporte · Operaciones (responde solicitudes, crea personal, asigna y hace seguimiento)</option><option value="admin">Administrador (todo: usuarios, reportes, borrar)</option></select></div>
      <div class="full"><button class="btn">Crear usuario</button><div class="err" id="err"></div></div></form>
    <div class="tw" style="margin-top:12px"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Creado</th><th>Estado</th><th></th></tr></thead><tbody>
    ${db.usuarios.map(u => `<tr><td>${esc(u.nombre)}</td><td>${esc(u.correo)}</td><td>${u.id === sesionActual().id ? ROLES[u.rol] : `<select data-rol="${u.id}" aria-label="Rol de ${esc(u.correo)}" style="min-width:170px">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${k === u.rol ? 'selected' : ''}>${l}</option>`).join('')}</select>`}</td><td>${fechaHora(u.creado)}<br><span class="muted">por ${esc(u.creadoPor)}</span></td>
      <td><span class="pill ${u.activo ? '' : 'off'}">${u.activo ? 'Activo' : 'Desactivado'}</span></td>
      <td>${u.id === sesionActual().id ? '<span class="muted">Tu usuario</span> ' : `<button class="btn sec" data-t="${u.id}">${u.activo ? 'Desactivar' : 'Activar'}</button> `}<button class="btn sec" data-r="${u.id}">Restablecer clave</button></td></tr>`).join('')}</tbody></table></div></div>`;
  $('#f-user').onsubmit = async e => {
    e.preventDefault();
    const err = await crearUsuario({ nombre: $('#u-nombre').value, correo: $('#u-correo').value, clave: $('#u-clave').value, rol: $('#u-rol').value });
    if (err) $('#err').textContent = err; else { toast('Usuario creado'); vUsuarios(); }
  };
  document.querySelectorAll('[data-rol]').forEach(sel => sel.onchange = async () => {
    const u = db.usuarios.find(x => x.id === sel.dataset.rol), rol = sel.value;
    if (!confirm(`¿Cambiar el rol de ${u.correo} de «${ROLES[u.rol]}» a «${ROLES[rol]}»?`)) return sel.value = u.rol;
    sel.disabled = true;
    const err = await cambiarRol(u.id, rol);
    if (err) { sel.disabled = false; sel.value = u.rol; return toast(err); }
    toast('Rol actualizado'); vUsuarios();
  });
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const u = db.usuarios.find(x => x.id === b.dataset.t);
    if (u.activo && u.rol === 'admin' && db.usuarios.filter(x => x.activo && x.rol === 'admin').length < 2) return toast('Debe quedar al menos un administrador activo');
    if (u.activo && !confirm('¿Desactivar a ' + u.correo + '? No podrá ingresar hasta que lo actives de nuevo.')) return;
    activarUsuario(u.id, !u.activo).then(err => { if (err) return toast(err); toast(u.activo ? 'Usuario desactivado' : 'Usuario activado'); vUsuarios(); }); });
  document.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    const u = db.usuarios.find(x => x.id === b.dataset.r);
    const c = prompt('Nueva clave para ' + u.correo + ' (mínimo 6 caracteres):');
    if (!c) return;
    if (c.length < 6) return toast('La clave debe tener mínimo 6 caracteres');
    toast(await cambiarClave(u.id, c) || 'Clave actualizada');
  });
}

// ---------- Ingresos (admin) ----------
function vAccesos() {
  $('#main').innerHTML = `<div class="card"><div class="bar"><div><h1>Ingresos al sistema</h1><p class="muted">Últimos ${db.accesos.length} intentos de ingreso.</p></div>
    <button class="btn" id="xls" ${db.accesos.length ? '' : 'disabled'}>Descargar Excel</button></div>
    <div class="tw"><table><thead><tr><th>Fecha y hora</th><th>Correo</th><th>Resultado</th></tr></thead><tbody>
    ${db.accesos.slice(0, 300).map(a => `<tr><td>${fechaHora(a.at)}</td><td>${esc(a.correo)}</td><td><span class="pill ${a.resultado === 'OK' ? '' : 'off'}">${a.resultado}</span></td></tr>`).join('')}</tbody></table></div></div>`;
  $('#xls').onclick = () => descargar('Ingresos', ['Fecha', 'Hora', 'Correo', 'Resultado'],
    db.accesos.map(a => [fechaISO(a.at), new Date(a.at).toLocaleTimeString('es-CO'), a.correo, a.resultado]));
}

boot();
