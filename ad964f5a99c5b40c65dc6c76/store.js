// Datos y sesión en Supabase (compartidos entre todos los equipos).
// Los permisos por rol los aplica el servidor (supabase/*.sql); aquí solo se guarda una copia en memoria.
const SUPA_URL = 'https://tebwqemuhbqanoxxlwde.supabase.co';
const SUPA_KEY = 'sb_publishable_-G2vUAuLBAug_MqsDhMIsQ_B4PxzZl8';   // clave pública, hecha para ir en la app
// La sesión dura lo que dure la pestaña
const sb = window.supabase.createClient(SUPA_URL, SUPA_KEY, { auth: { storage: window.sessionStorage } });

let db = { usuarios: [], solicitudes: [], accesos: [], mias: [] };
let yo = null;

const normCorreo = c => String(c || '').trim().toLowerCase();
const mensajeError = e => /fetch|network/i.test(e?.message || '') ? 'No hay conexión con el servidor. Intenta de nuevo.' : (e?.message || 'No se pudo completar la operación.');
function revisar(r) { if (r.error) throw new Error(mensajeError(r.error)); return r.data; }
async function intentar(fn) { try { return await fn() || null; } catch (e) { return mensajeError(e); } }

async function todas(tabla, orden) {   // el servidor entrega máximo 1000 filas por consulta
  const out = [];
  for (let i = 0; ; i += 1000) {
    const d = revisar(await sb.from(tabla).select('*').order(orden, { ascending: false }).order('id').range(i, i + 999));
    out.push(...d);
    if (d.length < 1000) return out;
  }
}
const aUsuario = p => ({ id: p.id, nombre: p.nombre, correo: p.correo, rol: p.rol, activo: p.activo, creado: p.creado, creadoPor: p.creado_por, cedula: p.cedula, celular: p.celular, ciudad: p.ciudad });

// Trae los datos vigentes del servidor. Si no hay sesión o el usuario fue desactivado, deja yo = null.
async function sincronizar() {
  const { session } = revisar(await sb.auth.getSession());
  const perfil = session ? revisar(await sb.from('perfiles').select('*').eq('id', session.user.id).maybeSingle()) : null;
  if (!perfil || !perfil.activo) {
    if (session) await sb.auth.signOut({ scope: 'local' });
    yo = null; db = { usuarios: [], solicitudes: [], accesos: [], mias: [] };
    return;
  }
  yo = aUsuario(perfil);
  const admin = yo.rol === 'admin', campo = yo.rol === 'sop_campo';
  const [sols, usus, accs, mias] = await Promise.all([
    campo ? [] : todas('solicitudes', 'creado'),
    admin || yo.rol === 'sop_ops' || yo.rol === 'sop_coord' ? todas('perfiles', 'creado') : [],   // Gerente y Operaciones ven al personal operativo
    admin ? sb.from('accesos').select('*').order('at', { ascending: false }).limit(1000).then(revisar) : [],
    campo ? sb.rpc('mis_ordenes').then(revisar) : []
  ]);
  db = { solicitudes: sols.map(r => r.datos), usuarios: usus.map(aUsuario).reverse(), accesos: accs, mias: mias || [] };
  await cargarTarifas();
}
// Tarifario y pagos al personal. Si aún no se ha ejecutado la actualización 22 quedan vacíos.
async function cargarTarifas() {
  const campo = yo?.rol === 'sop_campo', soporte = ['admin', 'sop_coord', 'sop_ops'].includes(yo?.rol);
  const t = yo && !campo ? await sb.rpc('tarifario_leer') : null;
  TARIFARIO = Array.isArray(t?.data) ? t.data : [];
  const gen = yo && !campo ? await sb.rpc('generales_leer') : null;
  GENERALES = Array.isArray(gen?.data) ? gen.data.filter(x => typeof x === 'string') : [];
  const pagos = [];
  for (let i = 0; soporte; i += 1000) {
    const g = await sb.from('pagos').select('*').order('solicitud_id', { ascending: false }).order('uid').range(i, i + 999);
    if (!Array.isArray(g?.data)) break;
    pagos.push(...g.data);
    if (g.data.length < 1000) break;
  }
  db.pagos = pagos;
}
const pagoDe = (id, uid) => (db.pagos || []).find(g => g.solicitud_id === id && g.uid === uid)?.valor;
async function hayUsuarios() { return revisar(await sb.rpc('hay_usuarios')); }
const sesionActual = () => yo;

function crearUsuario({ nombre, correo, clave, rol }) {
  return intentar(async () => {
    const base = { p_nombre: nombre.trim(), p_correo: normCorreo(correo), p_clave: clave };
    revisar(yo ? await sb.rpc('crear_usuario', { ...base, p_rol: rol || 'crea_confirma' }) : await sb.rpc('primer_admin', base));
    if (yo) await sincronizar();
  });
}
async function rpcCiudad(nombre, args) {
  const r = await sb.rpc(nombre, args);
  if (r.error && /could not find the function/i.test(r.error.message)) throw new Error('Falta ejecutar en Supabase la actualización 18 (ciudad del personal).');
  return revisar(r);
}
// Personal operativo: lo crea Operaciones; entra con la cédula como usuario
const personalOperativo = () => db.usuarios.filter(u => u.rol === 'sop_campo');
function crearPersonal({ nombre, cedula, celular, clave, ciudad }) {
  return intentar(async () => { await rpcCiudad('crear_personal', { p_nombre: nombre.trim(), p_cedula: cedula, p_celular: celular, p_clave: clave, p_ciudad: ciudad }); await sincronizar(); });
}
// La ciudad de una persona solo la cambia el Gerente (o el administrador)
function ciudadPersonal(id, ciudad) {
  return intentar(async () => { await rpcCiudad('personal_ciudad', { p_id: id, p_ciudad: ciudad }); await sincronizar(); });
}
function activarPersonal(id, activo) {
  return intentar(async () => { await rpcSop('personal_activar', { p_id: id, p_activo: activo }); await sincronizar(); });
}
function clavePersonal(id, clave) {
  return intentar(async () => { await rpcSop('personal_clave', { p_id: id, p_clave: clave }); });
}
// El personal operativo sube su foto al llegar al servicio (ya tiene sesión)
async function campoEnviarSelfie(id, archivo) {
  const p = await prepararSoporte(archivo, 800, .65);
  if (p.blob.size > 3 * 1024 * 1024) throw new Error('La foto pesa más de 3 MB. Intenta de nuevo.');
  const ruta = `${id}/${yo.id}-${Date.now()}.jpg`;
  revisar(await sb.storage.from(BUCKET_SELFIES).upload(ruta, p.blob, { contentType: p.tipo }));
  await rpcSop('campo_selfie', { p_id: id, p_ruta: ruta });
  await sincronizar().catch(() => {});
}
function activarUsuario(id, activo) {
  return intentar(async () => { revisar(await sb.rpc('activar_usuario', { p_id: id, p_activo: activo })); await sincronizar(); });
}
function cambiarRol(id, rol) {
  return intentar(async () => {
    const r = await sb.rpc('cambiar_rol', { p_id: id, p_rol: rol });
    if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización para cambiar roles.';
    revisar(r);
    await sincronizar().catch(() => {});
  });
}
function cambiarClave(id, clave) {
  return intentar(async () => { revisar(await sb.rpc('cambiar_clave', { p_id: id, p_clave: clave })); });
}

// Cada usuario cambia su propia clave; primero se comprueba la actual
function cambiarMiClave(actual, nueva) {
  return intentar(async () => {
    const r = await sb.auth.signInWithPassword({ email: yo.correo, password: actual });
    if (r.error) {
      if (/invalid login/i.test(r.error.message)) return 'La clave actual no es correcta.';
      throw r.error;
    }
    const c = await sb.auth.updateUser({ password: nueva });
    if (c.error) {
      if (/different from the old/i.test(c.error.message)) return 'La clave nueva debe ser distinta de la actual.';
      throw c.error;
    }
  });
}

const registrarAcceso = (correo, resultado) => sb.from('accesos').insert({ correo, resultado });   // si falla, no impide entrar
// El personal operativo entra con la cédula: internamente es cedula@campo.sc.local
const EMAIL_CAMPO = '@campo.sc.local';
function iniciarSesion(entrada, clave) {
  entrada = normCorreo(entrada);
  const correo = entrada.includes('@') ? entrada : entrada.replace(/[^0-9a-z]/g, '') + EMAIL_CAMPO;
  return intentar(async () => {
    const r = await sb.auth.signInWithPassword({ email: correo, password: clave });
    if (r.error) {
      if (!/invalid login/i.test(r.error.message)) throw r.error;
      await registrarAcceso(correo, 'FALLIDO');
      return 'Usuario o clave incorrectos.';
    }
    const p = revisar(await sb.from('perfiles').select('activo').eq('id', r.data.user.id).maybeSingle());
    await registrarAcceso(correo, p?.activo ? 'OK' : 'DESACTIVADO');
    await sincronizar();
    if (!yo) return 'Este usuario está desactivado. Contacta al administrador.';
  });
}
async function cerrarSesion() { await sb.auth.signOut({ scope: 'local' }); yo = null; db = { usuarios: [], solicitudes: [], accesos: [], mias: [] }; }

function datosSolicitud({ servicioOtro, compania, ciudad, cliente, proveedor, servicio, numAux, fecha, hora, tipoRef, vehiculo, referencia, lugar, manifiesto, observaciones }) {
  const s = serviciosPara(proveedor, ciudad, compania, cliente).find(x => x.servicio === servicio);
  return {
    compania, ciudad, cliente, proveedor, servicio: servicio === 'OTRO' ? String(servicioOtro || '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 160) : servicio,
    numAux: Number(numAux), fechaServicio: fecha, horaServicio: hora, tipoRef, vehiculo: tipoRef === 'PLACA' ? vehiculo || '' : '', referencia, lugar: (lugar || '').trim(), manifiesto: manifiesto || '', observaciones,
    clienteTarifa: s?.clienteTarifa || '',
    tarifa: s ? s.tarifa : null,
    total: s && s.tarifa != null ? s.tarifa * Number(numAux) : null,
    porCotizar: !!s?.porCotizar
  };
}
// El número, la fecha y el creador los asigna el servidor
async function crearSolicitud(form) {
  const id = revisar(await sb.rpc('crear_solicitud', { p: datosSolicitud(form) }));
  await sincronizar().catch(() => {});   // ya quedó guardada: no mostrar error si solo falla el refresco
  return { id };
}
// Carga masiva: se guardan todas o ninguna
async function crearSolicitudes(lista) {
  revisar(await sb.rpc('crear_solicitudes', { p: lista.map(datosSolicitud) }));
  await sincronizar().catch(() => {});
}

// ---------- Otros clientes de Soporte Operativo (no Integra ni Orion) ----------
const RPC_EXT = 'Falta ejecutar en Supabase la actualización 11 (otros clientes de Soporte).';
async function rpcExt(nombre, args) {
  const r = await sb.rpc(nombre, args);
  if (r.error && /could not find the function/i.test(r.error.message)) throw new Error(RPC_EXT);
  return revisar(r);
}
function cargarExternos(lista) {
  return intentar(async () => { await rpcExt('soporte_cargar_externos', { p: lista }); await sincronizar().catch(() => {}); });
}
async function cerrarExterno(id, { llegaron, observaciones, archivo }) {
  const orden = db.solicitudes.find(x => x.id === id);
  if (orden && faltaSeguimiento(orden)) return AVISO_SEG;
  let p = null;
  if (archivo) {
    p = await prepararSoporte(archivo);
    if (p.blob.size > 5 * 1024 * 1024) return 'El soporte pesa más de 5 MB. Sube un archivo más liviano.';
  }
  return intentar(async () => {
    let soporte = null;
    if (p) {
      const ruta = `${id}/${Date.now()}`;
      revisar(await sb.storage.from(BUCKET).upload(ruta, p.blob, { contentType: p.tipo }));
      soporte = { nombre: p.nombre, tipo: p.tipo, bytes: p.blob.size, ruta };
    }
    await rpcExt('soporte_cerrar', { p_id: id, p_llegaron: Number(llegaron), p_obs: observaciones, p_soporte: soporte });
    await sincronizar().catch(() => {});
  });
}

function cargarPersonal(lista) {
  return intentar(async () => { await rpcExt('crear_personal_masivo', { p: lista }); await sincronizar().catch(() => {}); });
}

// ---------- Soportes (fotos/documentos) en almacenamiento privado ----------
const BUCKET = 'soportes';
async function leerArchivo(id) {
  const ruta = db.solicitudes.find(x => x.id === id)?.confirmacion?.soporte?.ruta;
  return ruta ? revisar(await sb.storage.from(BUCKET).download(ruta)) : null;
}
// Agrega confirmación, aprobación o anulación; el servidor valida el rol y el estado
async function marcar(s, campo, valor) {
  const d = revisar(await sb.from('solicitudes').update({ datos: { ...s, [campo]: valor } }).eq('id', s.id).select('id'));
  if (!d.length) throw new Error('No se encontró la solicitud.');
  await sincronizar().catch(() => {});
}
// Las fotos se reducen (máx. 1600 px, JPG) para que no llenen el almacenamiento
async function prepararSoporte(file, maxLado = 1400, calidad = .7) {
  if (file.type.startsWith('image/')) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', calidad));
      return { blob, tipo: 'image/jpeg', nombre: file.name.replace(/\.[^.]+$/, '') + '.jpg' };
    } catch (e) { /* si no se puede reducir, se guarda tal cual */ }
  }
  return { blob: file, tipo: file.type || 'application/octet-stream', nombre: file.name };
}

// Flujo de Soporte Operativo: las solicitudes de ese proveedor llevan s.soporte = { estado: PENDIENTE | CAMBIOS | ACEPTADA | CAMBIOS_ACEPTADOS | RECHAZADA | CAMBIOS_RECHAZADOS }.
// Las solicitudes anteriores a este flujo no tienen s.soporte y siguen como siempre.
const habilitada = s => !s.soporte || ['ACEPTADA', 'CAMBIOS_ACEPTADOS'].includes(s.soporte.estado);   // ya puede confirmarse
const estadoDe = s => s.anulacion ? (s.anulacion.porSoporte ? 'RECHAZADA' : 'ANULADA') : s.aprobacion ? 'APROBADA' : s.confirmacion ? 'CONFIRMADA'
  : s.soporte?.estado === 'PENDIENTE' ? 'EN SOPORTE' : s.soporte?.estado === 'CAMBIOS' ? 'CAMBIOS DE SOPORTE' : 'PENDIENTE';
// Integra u Orion confirman una solicitud de Soporte solo después de que Soporte aprueba el servicio
const porConfirmar = s => habilitada(s) && (!s.soporte || !!s.aprobacionSoporte);
// Personal de la orden, seguimiento y selfies (Soporte Operativo)
const BUCKET_SELFIES = 'selfies';
const personalCompleto = s => Array.isArray(s.personal) && s.personal.length === Number(s.numAux);
const enlaceAuxiliar = token => location.href.split('#')[0].split('?')[0] + '?a=' + token;
const RPC_FALTA = 'Falta ejecutar en Supabase la actualización 7 (roles de Soporte Operativo).';
async function rpcSop(nombre, args) {
  const r = await sb.rpc(nombre, args);
  if (r.error && /could not find the function/i.test(r.error.message)) throw new Error(RPC_FALTA);
  return revisar(r);
}
function soporteAsignar(id, personal) {
  return intentar(async () => { await rpcSop('soporte_asignar', { p_id: id, p_personal: personal }); await sincronizar().catch(() => {}); });
}
function soporteAnotar(id, nota) {
  return intentar(async () => {
    const r = await sb.rpc('soporte_anotar', { p_id: id, p_nota: nota });
    if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 14 (seguimientos).';
    revisar(r); await sincronizar().catch(() => {});
  });
}
async function leerSelfie(ruta) { return revisar(await sb.storage.from(BUCKET_SELFIES).download(ruta)); }
// El auxiliar no tiene sesión: entra con el enlace personal (token) y solo puede ver su orden y subir su selfie
async function auxiliarInfo(token) { return await rpcSop('auxiliar_info', { p_token: token }); }
async function auxiliarEnviarSelfie(token, id, archivo) {
  const p = await prepararSoporte(archivo, 800, .65);
  if (p.blob.size > 3 * 1024 * 1024) throw new Error('La foto pesa más de 3 MB. Intenta de nuevo.');
  const ruta = `${id}/${token}-${Date.now()}.jpg`;
  revisar(await sb.storage.from(BUCKET_SELFIES).upload(ruta, p.blob, { contentType: p.tipo }));
  await rpcSop('auxiliar_selfie', { p_token: token, p_ruta: ruta });
}
// Soporte responde (aceptar / proponer cambios / rechazar) y el solicitante responde a los cambios; las reglas las valida el servidor
function soporteResponder(id, accion, num, obs) {
  return intentar(async () => {
    const r = await sb.rpc('soporte_responder', { p_id: id, p_accion: accion, p_num: num ?? null, p_obs: obs || '' });
    if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 5 (módulo de Soporte).';
    revisar(r); await sincronizar().catch(() => {});
  });
}
function soporteReabrir(id) {
  return intentar(async () => {
    const r = await sb.rpc('soporte_reabrir', { p_id: id });
    if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 10 (corregir respuesta).';
    revisar(r); await sincronizar().catch(() => {});
  });
}
function solicitanteResponder(id, accion) {
  return intentar(async () => {
    const r = await sb.rpc('solicitante_responder', { p_id: id, p_accion: accion });
    if (r.error && /could not find the function/i.test(r.error.message)) return 'Falta ejecutar en Supabase la actualización 5 (módulo de Soporte).';
    revisar(r); await sincronizar().catch(() => {});
  });
}
async function confirmarSolicitud(id, { llegaron, observaciones, archivo, descuento }) {
  const u = sesionActual();
  const s = db.solicitudes.find(x => x.id === id);
  if (!['admin', 'crea_confirma', 'aprobador'].includes(u.rol)) return 'Tu usuario no puede confirmar.';
  if (!s || s.confirmacion || s.anulacion) return 'Esta solicitud ya fue confirmada o anulada.';
  if (!habilitada(s)) return 'Soporte Operativo aún no ha aceptado esta solicitud.';
  if (!porConfirmar(s)) return 'Soporte Operativo aún no ha aprobado el servicio.';
  if (!Number.isInteger(Number(llegaron)) || Number(llegaron) < 0 || Number(llegaron) > s.numAux) return 'El número de auxiliares que llegaron no puede ser mayor al solicitado.';
  const sinSoporte = descuento?.tipo === 'CANC' && !archivo;   // en cancelación el soporte es opcional
  if (!archivo && !sinSoporte) return 'Falta el soporte.';
  let p = null;
  if (archivo) {
    p = await prepararSoporte(archivo);
    if (p.blob.size > 5 * 1024 * 1024) return 'El soporte pesa más de 5 MB. Sube un archivo más liviano.';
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
  return intentar(async () => {
    let ruta = null;
    if (p) {
      ruta = `${id}/${Date.now()}`;
      revisar(await sb.storage.from(BUCKET).upload(ruta, p.blob, { contentType: p.tipo }));
    }
    await marcar(s, 'confirmacion', {
      at: Date.now(), usuarioCorreo: u.correo, usuarioNombre: u.nombre, llegaron: Number(llegaron), observaciones,
      totalConfirmado: total, descuento: desc,
      soporte: p ? { nombre: p.nombre, tipo: p.tipo, bytes: p.blob.size, ruta } : null
    });
  });
}

// Anular: «crea y confirma» o administrador; no si ya fue aprobada. No se puede deshacer.
function anularSolicitud(id, motivo) {
  const u = sesionActual();
  if (!['admin', 'crea_confirma', 'aprobador', 'sop_coord'].includes(u.rol)) return 'Solo quien confirma, el Gerente de Soporte o el administrador puede anular solicitudes.';
  const s = db.solicitudes.find(x => x.id === id);
  if (!s) return 'No se encontró la solicitud.';
  if (s.anulacion) return 'La solicitud ya está anulada.';
  if (s.aprobacion) return 'Una solicitud aprobada no se puede anular.';
  if (!motivo) return 'El motivo de la anulación es obligatorio.';
  return intentar(() => marcar(s, 'anulacion', { at: Date.now(), usuarioCorreo: u.correo, usuarioNombre: u.nombre, motivo, estadoAntes: s.confirmacion ? 'CONFIRMADA' : 'PENDIENTE' }));
}
// Borrar: solo el administrador, cualquier solicitud (también elimina su soporte)
async function borrarSolicitud(id) {
  const sol = db.solicitudes.find(x => x.id === id);
  if (!(sesionActual().rol === 'admin' || (sesionActual().rol === 'sop_coord' && sol?.proveedor === 'SOPORTE OPERATIVO'))) return 'Solo el administrador (o el Gerente de Soporte, en solicitudes de Soporte) puede borrar registros.';
  const ruta = sol?.confirmacion?.soporte?.ruta, selfies = (sol?.personal || []).map(p => p.selfie?.ruta).filter(Boolean);
  return intentar(async () => {
    const d = revisar(await sb.from('solicitudes').delete().eq('id', id).select('id'));
    if (!d.length) return 'No se encontró la solicitud.';
    if (ruta) await sb.storage.from(BUCKET).remove([ruta]);
    if (selfies.length) await sb.storage.from(BUCKET_SELFIES).remove(selfies);
    await sincronizar().catch(() => {});
  });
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
  return intentar(() => marcar(s, 'aprobacion', { at: Date.now(), usuarioCorreo: u.correo, usuarioNombre: u.nombre, observaciones: observaciones || '' }));
}
