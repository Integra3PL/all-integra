// Acceso a datos. Dos modos con las mismas funciones:
//  · nube: Supabase (los permisos los aplica el servidor, ver supabase/esquema.sql)
//  · prueba: localStorage de este navegador, imitando esas mismas reglas
const PRUEBA = !SUPA_URL;
const sb = PRUEBA ? null : window.supabase.createClient(SUPA_URL, SUPA_KEY, { auth: { storage: window.sessionStorage } });

const Nube = {
  async rpc(nombre, args) {
    const r = await sb.rpc(nombre, args);
    if (r.error) throw new Error(/fetch|network/i.test(r.error.message) ? 'No hay conexión con el servidor. Intenta de nuevo.' : r.error.message);
    return r.data;
  },
  async haySesion() { return !!(await sb.auth.getSession()).data.session; },
  async entrar(correo, clave) {
    const r = await sb.auth.signInWithPassword({ email: correo, password: clave });
    if (r.error) throw new Error(/invalid login/i.test(r.error.message) ? 'Usuario o clave incorrectos.' : r.error.message);
    await sb.rpc('registrar_acceso');   // si falla, no impide entrar
  },
  async salir() { await sb.auth.signOut({ scope: 'local' }); }
};

const Local = (() => {
  const LLAVE = 'inventarios-prueba';
  const cargar = () => JSON.parse(localStorage.getItem(LLAVE) || '{"usuarios":[],"skus":[],"conteos":[]}');
  const fallar = m => { throw new Error(m); };
  const ahora = () => new Date().toISOString();
  let d;
  const yo = () => d.usuarios.find(u => u.id === sessionStorage.getItem(LLAVE) && u.activo) || fallar('Tu sesión no está activa. Vuelve a entrar.');
  const exigir = (roles, msg) => { const p = yo(); if (!roles.includes(p.rol)) fallar(msg); return p; };
  const conteo = (id, p) => { const c = d.conteos.find(x => x.id === id); if (!c || (p.cedi && p.cedi !== c.cedi)) fallar('Ese conteo no existe o es de otro CEDI.'); return c; };
  const hay = v => v !== null && v !== undefined && v !== '';
  function recalcular(c) {
    c.estado = !hay(c.c1) ? 'pendiente' : !hay(c.saldo) ? 'sin_saldo'
      : !hay(c.c2) ? (c.c1 === c.saldo ? 'cerrado' : 'reconteo')
      : c.c2 === c.saldo || c.aprobado_at ? 'cerrado'
      : !c.causa || !c.plan ? 'analisis' : c.afecta_lote && !c.calidad_at ? 'calidad' : 'aprobacion';
  }
  function crear(nombre, correo, clave, rol, cedi) {
    correo = correo.trim().toLowerCase();
    if (!nombre.trim()) fallar('Escribe el nombre.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) fallar('El correo no es válido.');
    if (clave.length < 6) fallar('La clave debe tener mínimo 6 caracteres.');
    if (rol === 'contador' && !cedi) fallar('Este rol necesita un CEDI.');
    if (d.usuarios.some(u => u.correo === correo)) fallar('Ya existe un usuario con ese correo.');
    d.usuarios.push({ id: crypto.randomUUID(), nombre: nombre.trim(), correo, clave, rol, cedi: cedi || null, activo: true });
  }
  const sinClave = ({ clave, ...u }) => u;

  const funciones = {
    hay_usuarios: () => d.usuarios.length > 0,
    primer_admin: a => { if (d.usuarios.length) fallar('Ya existe un Gerente.'); crear(a.p_nombre, a.p_correo, a.p_clave, 'gerente'); },
    crear_usuario: a => { exigir(['gerente'], 'Solo el Gerente crea usuarios.'); crear(a.p_nombre, a.p_correo, a.p_clave, a.p_rol, a.p_cedi); },
    activar_usuario: a => { const p = exigir(['gerente'], 'Solo el Gerente activa o desactiva usuarios.'); if (a.p_id === p.id) fallar('No puedes desactivarte a ti mismo.'); d.usuarios.find(u => u.id === a.p_id).activo = a.p_activo; },
    cambiar_clave: a => { const p = yo(); if (p.rol !== 'gerente' && (a.p_id !== p.id || p.rol === 'coordinador')) fallar('Solo puedes cambiar tu propia clave.'); if (a.p_clave.length < 6) fallar('La clave debe tener mínimo 6 caracteres.'); d.usuarios.find(u => u.id === a.p_id).clave = a.p_clave; },
    leer: () => {
      const p = yo(), ve = ['gerente', 'coordinador', 'calidad'].includes(p.rol);
      let filas = d.conteos.filter(c => !p.cedi || c.cedi === p.cedi);
      if (ve) filas = filas.map(({ c1_uid, c2_uid, ...c }) => c);
      else filas = filas.map(c => ({
        id: c.id, fecha: c.fecha, cedi: c.cedi, codigo: c.codigo,
        estado: !hay(c.c1) ? 'pendiente' : c.estado === 'reconteo' && c.c1_uid !== p.id ? 'reconteo' : 'contado',
        mio: c.c1_uid === p.id ? c.c1 : c.c2_uid === p.id ? c.c2 : null,
        lotes: c.lotes?.map(({ cantidad, ...l }) => l)
      }));
      const suyos = new Set(d.conteos.filter(c => !p.cedi || c.cedi === p.cedi).map(c => c.id));
      const alertas = (d.alertas || []).filter(a => suyos.has(a.conteo_id) && (ve || a.uid === p.id)).map(({ uid, ...a }) => a).reverse();
      return { alertas, accesos: p.rol === 'gerente' ? d.accesos || [] : [], yo: sinClave(p), meses: ve ? (d.meses || []).filter(m => !p.cedi || m.cedi === p.cedi) : [], conteos: filas, skus: d.skus.map(({ costo, ...k }) => ve ? { ...k, costo } : k), usuarios: p.rol === 'gerente' ? d.usuarios.map(sinClave) : [] };
    },
    leer_seguimientos: () => {
      const p = exigir(['gerente', 'coordinador', 'calidad'], 'No puedes ver el seguimiento.');
      return (d.seguimientos || []).filter(s => !p.cedi || s.cedi === p.cedi).slice().reverse();
    },
    seguir_accion: a => {
      const p = exigir(['gerente'], 'Solo el Gerente registra avances.');
      if (!a.p_nota.trim()) fallar('Escribe qué se avanzó.');
      const x = a.p_conteo ? conteo(a.p_conteo, p) : (d.meses || []).find(m => m.cedi === a.p_cedi && m.mes === a.p_mes);
      if (!x?.plan) fallar('Esa acción ya no existe. Actualiza la pantalla.');
      if (p.cedi && p.cedi !== x.cedi) fallar('Solo puedes registrar avances de tu CEDI.');
      Object.assign(x, { responsable: a.p_responsable, compromiso: a.p_compromiso }, a.p_conteo && { estado_accion: a.p_estado });
      d.seguimientos = d.seguimientos || [];
      d.seguimientos.push({ conteo_id: a.p_conteo, cedi: x.cedi, mes: a.p_mes, estado: a.p_estado, nota: a.p_nota.trim(), por: p.nombre, at: ahora() });
    },
    importar_cronograma: a => {
      exigir(['gerente'], 'Solo el Gerente carga el cronograma.');
      const skus = new Map(d.skus.map(k => [k.codigo, k]));
      a.p_skus.forEach(k => skus.set(k.codigo, { ...k, costo: k.costo ?? skus.get(k.codigo)?.costo ?? null }));
      d.skus = [...skus.values()].sort((x, y) => x.codigo.localeCompare(y.codigo));
      const llave = c => `${c.fecha}|${c.cedi}|${c.codigo}`, ya = new Set(d.conteos.map(llave));
      let id = d.conteos.reduce((m, c) => Math.max(m, c.id), 0), n = 0;
      a.p_conteos.forEach(c => { if (!ya.has(llave(c))) { ya.add(llave(c)); d.conteos.push({ ...c, id: ++id, estado: 'pendiente' }); n++; } });
      d.conteos.sort((x, y) => llave(x).localeCompare(llave(y)));
      return n;
    },
    cargar_saldos: a => {
      const p = exigir(['gerente'], 'No puedes cargar saldos.');
      if (p.cedi && p.cedi !== a.p_cedi) fallar('Solo puedes cargar saldos de tu CEDI.');
      const s = new Map(a.p_saldos.map(x => [x.codigo, x.saldo])), l = new Map(a.p_saldos.map(x => [x.codigo, x.lotes]));
      let n = 0;
      d.conteos.filter(c => c.cedi === a.p_cedi && c.fecha === a.p_fecha && s.get(c.codigo) >= 0 && !c.aprobado_at && !hay(c.c2))
        .forEach(c => { c.saldo = s.get(c.codigo); c.lotes = l.get(c.codigo); recalcular(c); n++; });
      return n;
    },
    contar: a => {
      const p = yo(), c = conteo(a.p_id, p);
      if (!a.p_lineas.length) fallar('Agrega al menos una línea.');
      if (a.p_lineas.some(l => !(l.cantidad >= 0))) fallar('Cada línea necesita una cantidad de cero o más.');
      const total = a.p_lineas.reduce((s, l) => s + l.cantidad, 0);
      const datos = n => ({ [n]: total, [n + '_lineas']: a.p_lineas, [n + '_nota']: a.p_nota, [n + '_uid']: p.id, [n + '_por']: p.nombre, [n + '_at']: ahora() });
      if (!['contador', 'gerente'].includes(p.rol)) fallar('Tu rol no registra conteos.');
      if (a.p_vuelta === 1) { if (hay(c.c1)) fallar('Este producto ya fue contado. Actualiza la pantalla.'); Object.assign(c, datos('c1')); }
      else if (a.p_vuelta === 2) {
        if (c.estado !== 'reconteo') fallar('Este producto no está pendiente de segundo conteo.');
        if (c.c1_uid === p.id) fallar('El segundo conteo debe hacerlo otra persona.');
        Object.assign(c, datos('c2'));
      } else fallar('Conteo no válido.');
      recalcular(c);
    },
    guardar_analisis: a => {
      const p = exigir(['gerente'], 'No puedes registrar el análisis.'), c = conteo(a.p_id, p);
      if (!hay(c.c2) || !['analisis', 'calidad', 'aprobacion', 'cerrado'].includes(c.estado)) fallar('Este producto no tiene una diferencia confirmada.');
      if (c.aprobado_at && (!a.p_causa || !a.p_plan)) fallar('Un ajuste aprobado no puede quedar sin causa ni plan.');
      Object.assign(c, { causa: a.p_causa, analisis: a.p_analisis, plan: a.p_plan, responsable: a.p_responsable, compromiso: a.p_compromiso, estado_accion: a.p_estado_accion, afecta_lote: c.aprobado_at ? c.afecta_lote : a.p_afecta_lote });
      recalcular(c);
    },
    revisar_calidad: a => {
      const p = exigir(['calidad'], 'Solo Calidad puede dar este concepto.'), c = conteo(a.p_id, p);
      if (c.estado !== 'calidad') fallar('Este producto no está pendiente de Calidad.');
      if (!a.p_nota.trim()) fallar('Escribe el concepto de Calidad.');
      Object.assign(c, { calidad_nota: a.p_nota, calidad_por: p.nombre, calidad_at: ahora() });
      recalcular(c);
    },
    aprobar_ajuste: a => {
      const p = exigir(['gerente'], 'Solo el Gerente aprueba ajustes.'), c = conteo(a.p_id, p);
      if (c.estado !== 'aprobacion') fallar('Este ajuste no está listo para aprobar.');
      Object.assign(c, { aprobado_por: p.nombre, aprobado_at: ahora() });
      recalcular(c);
    },
    guardar_mes: a => {
      const p = exigir(['gerente'], 'No puedes registrar el análisis.');
      if (p.cedi && p.cedi !== a.p_cedi) fallar('Solo puedes registrar el análisis de tu CEDI.');
      d.meses = (d.meses || []).filter(m => !(m.cedi === a.p_cedi && m.mes === a.p_mes));
      d.meses.push({ cedi: a.p_cedi, mes: a.p_mes, analisis: a.p_analisis, plan: a.p_plan, responsable: a.p_responsable, compromiso: a.p_compromiso, por: p.nombre });
    },
    crear_alerta: a => {
      const p = yo(), c = conteo(a.p_id, p);
      if (p.rol === 'coordinador') fallar('Tu usuario es de solo consulta.');
      if (!a.p_nota.trim()) fallar('Describe lo que no concuerda.');
      d.alertas = d.alertas || [];
      d.alertas.push({ id: d.alertas.length + 1, conteo_id: c.id, tipo: a.p_tipo, nota: a.p_nota.trim(), uid: p.id, por: p.nombre, at: ahora() });
    },
    resolver_alerta: a => {
      const p = exigir(['gerente', 'calidad'], 'No puedes cerrar alertas.'), x = d.alertas.find(y => y.id === a.p_alerta);
      conteo(x.conteo_id, p);
      if (!a.p_respuesta.trim()) fallar('Escribe qué se hizo.');
      if (!x.resuelta_at) Object.assign(x, { respuesta: a.p_respuesta.trim(), resuelta_por: p.nombre, resuelta_at: ahora() });
    },
    reabrir: a => {
      const p = exigir(['gerente'], 'Solo el Gerente puede reabrir un conteo.'), c = conteo(a.p_id, p);
      const i = d.conteos.indexOf(c);
      d.conteos[i] = { id: c.id, fecha: c.fecha, cedi: c.cedi, codigo: c.codigo, saldo: c.saldo, lotes: c.lotes, estado: 'pendiente' };
    }
  };

  // Deja la prueba lista: cronograma del Excel, usuarios y un saldo inventado para el primer día
  function sembrar() {
    d = cargar();
    if (typeof DATOS_PRUEBA === 'undefined') return;
    if (!d.conteos.length) cargarEjemplo();
    if (d.ejemplo !== 2) { inventarCantidades(); d.ejemplo = 2; }
    if (!d.lotesEjemplo) {   // lotes y ubicaciones inventados para el primer día
      const primera = d.conteos.reduce((m, c) => c.fecha < m ? c.fecha : m, '9999');
      d.conteos.filter(c => c.fecha === primera && hay(c.saldo) && !c.lotes).forEach((c, i) => c.lotes = [{ lote: 'L' + (2400 + i), ubicacion: `R${1 + i % 4}-0${1 + i % 6}`, vence: '2028-06-30', cantidad: c.saldo }]);
      d.lotesEjemplo = true;
    }
    d.usuarios = d.usuarios.filter(u => !['conteo1@prueba.com', 'conteo2@prueba.com'].includes(u.correo));   // reemplazados por los de cada CEDI
    d.usuarios.filter(u => u.correo === 'coordinador@prueba.com').forEach(u => Object.assign(u, { nombre: 'Coordinador', cedi: null }));
    // Los usuarios de prueba se agregan aunque ya se hubiera cargado el cronograma
    [['Gerente de prueba', 'gerente', 'gerente'], ['Coordinador', 'coordinador', 'coordinador'],
      ['Calidad de prueba', 'calidad', 'calidad'],
      // Dos usuarios de conteo por CEDI
      ...Object.entries({ CO04: 'barranquilla', CO05: 'cali', CO06: 'bucaramanga', CO07: 'funza', CO09: 'medellin' })
        .flatMap(([cedi, c]) => [1, 2].map(n => [`Conteo ${n} ${c[0].toUpperCase() + c.slice(1)}`, c + n, 'contador', cedi]))]
      .forEach(([nombre, u, rol, cedi]) => { if (!d.usuarios.some(x => x.correo === u + '@prueba.com')) crear(nombre, u + '@prueba.com', '123456', rol, cedi); });
    localStorage.setItem(LLAVE, JSON.stringify(d));
  }
  function cargarEjemplo() {
    d.skus = DATOS_PRUEBA.skus;
    d.conteos = DATOS_PRUEBA.conteos.map(([fecha, cedi, codigo]) => ({ fecha, cedi, codigo }))
      .sort((a, b) => `${a.fecha}|${a.cedi}|${a.codigo}`.localeCompare(`${b.fecha}|${b.cedi}|${b.codigo}`))
      .map((c, i) => ({ ...c, id: i + 1, estado: 'pendiente' }));
  }
  // Cantidades inventadas: saldo en todo el año y enero ya contado (menos el primer día).
  // No toca lo que ya se haya contado a mano.
  function inventarCantidades() {
    let semilla = 2027;
    const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
    const primera = d.conteos.reduce((m, c) => c.fecha < m ? c.fecha : m, '9999');
    const linea = n => [{ lote: 'L' + (1000 + Math.floor(azar() * 9000)), vence: '2028-06-30', condicion: 'Disponible', cantidad: n }];
    d.conteos.forEach(c => {
      const saldo = 10 + Math.floor(azar() * 490), r = azar();
      const otro = saldo + (azar() < .7 ? -1 : 1) * (1 + Math.floor(azar() * 8));
      if (hay(c.c1)) return;
      c.saldo = saldo;
      if (c.fecha === primera || c.fecha.slice(0, 7) !== primera.slice(0, 7)) return recalcular(c);
      const dato = (n, v) => Object.assign(c, { [n]: v, [n + '_lineas']: linea(v), [n + '_uid']: 'ejemplo', [n + '_por']: 'Dato de ejemplo', [n + '_at']: ahora() });
      dato('c1', r < .84 ? saldo : otro);
      if (r >= .84 && r < .96) {
        dato('c2', otro);
        if (r < .92) Object.assign(c, { causa: 'Error de picking', plan: 'Revisar la ubicación (ejemplo)', estado_accion: 'Abierta' });
        if (r < .89) Object.assign(c, { aprobado_por: 'Dato de ejemplo', aprobado_at: ahora() });
      }
      recalcular(c);
    });
  }
  if (PRUEBA) sembrar();

  return {
    async rpc(nombre, args = {}) {
      d = cargar();
      const r = funciones[nombre](structuredClone(args));
      if (!['leer', 'hay_usuarios', 'leer_seguimientos'].includes(nombre)) {
        try { localStorage.setItem(LLAVE, JSON.stringify(d)); }
        catch { fallar('El navegador no tiene espacio para guardar los datos de prueba.'); }
      }
      return r;
    },
    async haySesion() { d = cargar(); return d.usuarios.some(u => u.id === sessionStorage.getItem(LLAVE) && u.activo); },
    async entrar(correo, clave) {
      const u = cargar().usuarios.find(x => x.correo === correo && x.clave === clave);
      if (!u) fallar('Usuario o clave incorrectos.');
      if (!u.activo) fallar('Este usuario está desactivado.');
      sessionStorage.setItem(LLAVE, u.id);
      const todo = cargar();
      todo.accesos = [{ at: new Date().toISOString(), nombre: u.nombre, correo: u.correo, rol: u.rol, cedi: u.cedi }, ...(todo.accesos || [])].slice(0, 2000);
      localStorage.setItem(LLAVE, JSON.stringify(todo));
    },
    async salir() { sessionStorage.removeItem(LLAVE); }
  };
})();

const Datos = PRUEBA ? Local : Nube;
