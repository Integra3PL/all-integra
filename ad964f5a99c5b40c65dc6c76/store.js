// Almacenamiento y sesión. MODO LOCAL: todo queda en el navegador (localStorage).
// Para compartir datos entre usuarios hay que cambiar esta capa por un servidor/Firebase;
// el resto de la app solo usa las funciones de este archivo.
const DB_KEY = 'serv_compl_db_v1';
const SES_KEY = 'serv_compl_sesion_v1';

let db = null;

function cargarDB() {
  try { db = JSON.parse(localStorage.getItem(DB_KEY)) || null; } catch (e) { db = null; }
  if (!db) db = { usuarios: [], solicitudes: [], accesos: [], seq: 0 };
  // Migración de roles antiguos: «usuario» y «confirmador» pasan a «crea_confirma»
  db.usuarios.forEach(u => { if (u.rol === 'usuario' || u.rol === 'confirmador') u.rol = 'crea_confirma'; });
}
function guardarDB() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { alert('No se pudo guardar en el navegador.'); }
}

async function hashClave(clave, correo) {
  const data = new TextEncoder().encode('sc::' + correo.toLowerCase() + '::' + clave);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const normCorreo = c => String(c || '').trim().toLowerCase();
const correoValido = c => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c);

async function crearUsuario({ nombre, correo, clave, rol }) {
  correo = normCorreo(correo);
  if (!nombre.trim()) return 'Escribe el nombre.';
  if (!correoValido(correo)) return 'El correo no es válido.';
  if (clave.length < 6) return 'La clave debe tener mínimo 6 caracteres.';
  if (db.usuarios.some(u => u.correo === correo)) return 'Ya existe un usuario con ese correo.';
  db.usuarios.push({
    id: 'u' + Date.now().toString(36), nombre: nombre.trim(), correo, rol: rol || 'crea_confirma',
    activo: true, clave: await hashClave(clave, correo), creado: Date.now(), creadoPor: sesionActual()?.correo || 'inicial'
  });
  guardarDB();
  return null;
}

function sesionActual() {
  const id = sessionStorage.getItem(SES_KEY);
  return db.usuarios.find(u => u.id === id && u.activo) || null;
}

async function iniciarSesion(correo, clave) {
  correo = normCorreo(correo);
  const u = db.usuarios.find(x => x.correo === correo);
  const ok = u && u.clave === await hashClave(clave, correo);
  db.accesos.unshift({ at: Date.now(), correo, resultado: !ok ? 'FALLIDO' : (u.activo ? 'OK' : 'DESACTIVADO') });
  db.accesos.length = Math.min(db.accesos.length, 2000);
  guardarDB();
  if (!ok) return 'Correo o clave incorrectos.';
  if (!u.activo) return 'Este usuario está desactivado. Contacta al administrador.';
  sessionStorage.setItem(SES_KEY, u.id);
  return null;
}
function cerrarSesion() { sessionStorage.removeItem(SES_KEY); }

function crearSolicitud({ ciudad, cliente, proveedor, servicio, numAux, fecha, hora, tipoRef, referencia, lugar, manifiesto, observaciones }) {
  const u = sesionActual();
  if (!['admin', 'crea_confirma'].includes(u.rol)) throw new Error('Tu usuario no puede crear solicitudes.');
  if (!String(lugar || '').trim()) throw new Error('El lugar de actividad es obligatorio.');
  const s = serviciosPara(proveedor, ciudad).find(x => x.servicio === servicio);
  db.seq += 1;
  const reg = {
    id: 'SC-' + String(db.seq).padStart(4, '0'),
    creado: Date.now(), usuarioCorreo: u.correo, usuarioNombre: u.nombre,
    ciudad, cliente, proveedor, servicio,
    numAux: Number(numAux), fechaServicio: fecha, horaServicio: hora, tipoRef, referencia, lugar: (lugar || '').trim(), manifiesto: manifiesto || '', observaciones,
    tarifa: s ? s.tarifa : null,
    total: s ? s.tarifa * Number(numAux) : null
  };
  db.solicitudes.unshift(reg);
  guardarDB();
  return reg;
}

// ---------- Soportes (fotos/documentos) en IndexedDB, separados del resto de datos ----------
function abrirArchivos() {
  return new Promise((ok, mal) => {
    const rq = indexedDB.open('serv_compl_archivos', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('a');
    rq.onsuccess = () => ok(rq.result); rq.onerror = () => mal(rq.error);
  });
}
async function guardarArchivo(id, blob) {
  const d = await abrirArchivos();
  return new Promise((ok, mal) => { const t = d.transaction('a', 'readwrite'); t.objectStore('a').put(blob, id); t.oncomplete = ok; t.onerror = () => mal(t.error); });
}
async function leerArchivo(id) {
  const d = await abrirArchivos();
  return new Promise((ok, mal) => { const r = d.transaction('a').objectStore('a').get(id); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
}
// Las fotos se reducen (máx. 1600 px, JPG) para que no llenen el almacenamiento
async function prepararSoporte(file) {
  if (file.type.startsWith('image/')) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .8));
      return { blob, tipo: 'image/jpeg', nombre: file.name.replace(/\.[^.]+$/, '') + '.jpg' };
    } catch (e) { /* si no se puede reducir, se guarda tal cual */ }
  }
  return { blob: file, tipo: file.type || 'application/octet-stream', nombre: file.name };
}

const estadoDe = s => s.anulacion ? 'ANULADA' : s.aprobacion ? 'APROBADA' : s.confirmacion ? 'CONFIRMADA' : 'PENDIENTE';
async function confirmarSolicitud(id, { llegaron, observaciones, archivo, descuento }) {
  const u = sesionActual();
  const s = db.solicitudes.find(x => x.id === id);
  if (!['admin', 'crea_confirma'].includes(u.rol)) return 'Tu usuario no puede confirmar.';
  if (!s || s.confirmacion || s.anulacion) return 'Esta solicitud ya fue confirmada o anulada.';
  if (!Number.isInteger(Number(llegaron)) || Number(llegaron) < 0 || Number(llegaron) > s.numAux) return 'El número de auxiliares que llegaron no puede ser mayor al solicitado.';
  const sinSoporte = descuento?.tipo === 'CANC' && !archivo;   // en cancelación el soporte es opcional
  if (!archivo && !sinSoporte) return 'Falta el soporte.';
  let p = null;
  if (archivo) {
    p = await prepararSoporte(archivo);
    if (p.blob.size > 5 * 1024 * 1024) return 'El soporte pesa más de 5 MB. Sube un archivo más liviano.';
    try { await guardarArchivo(id, p.blob); } catch (e) { return 'No se pudo guardar el soporte en el navegador.'; }
  }
  // Descuento: llegada tarde = 10 % del valor (tarifa × llegaron); cancelación = el total pasa al valor anotado
  let total = s.tarifa != null ? s.tarifa * Number(llegaron) : null, desc = null;
  if (descuento?.tipo === 'TARDE' && total != null) {
    const nT = descuento.cantidad === '' || descuento.cantidad == null ? Number(llegaron) : Number(descuento.cantidad);
    if (!Number.isInteger(nT) || nT < 1 || nT > Number(llegaron)) return 'La cantidad con descuento debe estar entre 1 y los que llegaron.';
    desc = { tipo: 'TARDE', porcentaje: 10, cantidad: nT, base: total }; total = total - Math.round(s.tarifa * nT * 0.10);
  } else if (descuento?.tipo === 'CANC') {
    desc = { tipo: 'CANC', base: s.tarifa != null ? s.tarifa * s.numAux : null }; total = Number(descuento.valor);
  }
  s.confirmacion = {
    at: Date.now(), usuarioCorreo: u.correo, usuarioNombre: u.nombre, llegaron: Number(llegaron), observaciones,
    totalConfirmado: total, descuento: desc,
    soporte: p ? { nombre: p.nombre, tipo: p.tipo, bytes: p.blob.size } : null
  };
  guardarDB();
  return null;
}

// Anular: «crea y confirma» o administrador; no si ya fue aprobada. No se puede deshacer.
function anularSolicitud(id, motivo) {
  const u = sesionActual();
  if (!['admin', 'crea_confirma'].includes(u.rol)) return 'Solo quien confirma o el administrador puede anular solicitudes.';
  const s = db.solicitudes.find(x => x.id === id);
  if (!s) return 'No se encontró la solicitud.';
  if (s.anulacion) return 'La solicitud ya está anulada.';
  if (s.aprobacion) return 'Una solicitud aprobada no se puede anular.';
  if (!motivo) return 'El motivo de la anulación es obligatorio.';
  s.anulacion = { at: Date.now(), usuarioCorreo: u.correo, usuarioNombre: u.nombre, motivo, estadoAntes: s.confirmacion ? 'CONFIRMADA' : 'PENDIENTE' };
  guardarDB();
  return null;
}
// Borrar: solo el administrador, cualquier solicitud (también elimina su soporte)
async function borrarSolicitud(id) {
  if (sesionActual().rol !== 'admin') return 'Solo el administrador puede borrar registros.';
  const i = db.solicitudes.findIndex(x => x.id === id);
  if (i < 0) return 'No se encontró la solicitud.';
  db.solicitudes.splice(i, 1);
  guardarDB();
  try { const d = await abrirArchivos(); d.transaction('a', 'readwrite').objectStore('a').delete(id); } catch (e) { /* sin soporte */ }
  return null;
}

// Aprobar: «aprueba» o administrador, solo después de la confirmación
function aprobarSolicitud(id, observaciones) {
  const u = sesionActual();
  if (!['admin', 'aprobador'].includes(u.rol)) return 'Tu usuario no puede aprobar.';
  const s = db.solicitudes.find(x => x.id === id);
  if (!s) return 'No se encontró la solicitud.';
  if (s.anulacion) return 'La solicitud está anulada.';
  if (!s.confirmacion) return 'Primero debe estar confirmada.';
  if (s.aprobacion) return 'La solicitud ya fue aprobada.';
  s.aprobacion = { at: Date.now(), usuarioCorreo: u.correo, usuarioNombre: u.nombre, observaciones: observaciones || '' };
  guardarDB();
  return null;
}
