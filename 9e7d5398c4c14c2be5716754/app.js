const CEDIS = { CO04: 'Barranquilla', CO05: 'Cali', CO06: 'Bucaramanga', CO07: 'Funza', CO09: 'Medellín' };
const ROLES = { gerente: 'Gerente', coordinador: 'Coordinador', contador: 'Conteo', calidad: 'Calidad' };
const ESTADOS = { pendiente: 'Pendiente', contado: 'Contado', sin_saldo: 'Falta saldo', reconteo: 'Segundo conteo', analisis: 'Falta causa y plan', calidad: 'En Calidad', aprobacion: 'Por aprobar', cerrado: 'Cerrado' };
const CAUSAS = ['Error de picking', 'Error de recepción', 'Ubicación incorrecta', 'Cruce de lote o referencia', 'Unidad de empaque / conversión', 'Transacción no registrada en WMS', 'Avería sin reportar', 'Vencido o cuarentena sin trasladar', 'Error de conteo', 'Pérdida o faltante sin soporte', 'Otra (detallar)'];
const CONDICIONES = ['Disponible', 'Cuarentena', 'Avería', 'Bloqueado'];
const METAS = { A: .998, B: .995, C: .99 };
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hay = v => v !== null && v !== undefined && v !== '';
const num = v => hay(v) ? Number(v).toLocaleString('es-CO', { maximumFractionDigits: 2 }) : '—';
const pct = (a, b) => b ? (100 * a / b).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' %' : '—';
const fecha = f => f ? f.slice(8, 10) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4) : '';
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

let D = null, sku = new Map(), vista = '';
const filtro = { fecha: '', cedi: '', mes: '', estado: '', texto: '', accion: '', buscar: '' };
const ACCIONES = ['Abierta', 'En proceso', 'Cerrada'];

function aviso(msg) { const t = $('#toast'), m = $('#modal'); (m.open ? m : document.body).appendChild(t); t.textContent = msg; t.hidden = false; clearTimeout(aviso.t); aviso.t = setTimeout(() => t.hidden = true, 4500); }
async function accion(fn, ok) {
  try { const r = await fn(); if (ok) aviso(typeof ok === 'function' ? ok(r) : ok); return true; }
  catch (e) { aviso(e.message); return false; }
}
async function recargar() {
  D = await Datos.rpc('leer');
  sku = new Map(D.skus.map(k => [k.codigo, k]));
  // Si la base aún no tiene la actualización de seguimiento, el resto de la app sigue funcionando
  D.seguimientos = D.yo.rol === 'contador' ? [] : await Datos.rpc('leer_seguimientos').catch(() => null);
}
async function hacer(nombre, args, ok) {
  return accion(async () => { const r = await Datos.rpc(nombre, args); await recargar(); pintar(); return r; }, ok);
}

// ---------- Entrada ----------
const botonDemo = (u, texto) => `<button type="button" class="btn sec" data-demo="${u}">${texto}</button>`;
async function inicio() {
  try {
    if (await Datos.haySesion()) { await recargar(); return pintar(); }
    pantallaEntrada(!(await Datos.rpc('hay_usuarios')));
  } catch (e) { await Datos.salir(); aviso(e.message); pantallaEntrada(false); }
}
function pantallaEntrada(primera) {
  D = null; vista = ''; Object.keys(filtro).forEach(k => filtro[k] = '');
  $('#root').innerHTML = `<div class="login-wrap"><form class="card login">
    <h1>Inventarios cíclicos</h1><p class="muted">${primera ? 'Primera vez: crea el usuario del Gerente.' : 'Integra · entra con tu usuario'}</p>
    ${primera ? '<label>Nombre</label><input name="nombre" required>' : ''}
    <label>Correo</label><input name="correo" type="email" required autocomplete="username">
    <label>Clave</label><input name="clave" type="password" required minlength="6" autocomplete="${primera ? 'new-password' : 'current-password'}">
    <button class="btn full">${primera ? 'Crear y entrar' : 'Entrar'}</button>
    ${PRUEBA ? `<div class="warn">Modo de prueba: los datos quedan solo en este navegador.<br>Clave de todos: <b>123456</b></div>
    <div class="acciones">${['gerente', 'coordinador', 'calidad'].map(u => botonDemo(u, u)).join('')}</div>
    <label>Usuarios de conteo</label>${Object.values(CEDIS).map(n => { const u = n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return `<div class="demo"><span>${n}</span>${botonDemo(u + 1, 'Conteo 1')}${botonDemo(u + 2, 'Conteo 2')}</div>`; }).join('')}` : ''}
  </form></div>`;
  $$('[data-demo]').forEach(b => b.onclick = () => { $('[name=correo]').value = b.dataset.demo + '@prueba.com'; $('[name=clave]').value = '123456'; $('form').requestSubmit(); });
  $('form').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), correo = f.correo.trim().toLowerCase();
    await accion(async () => {
      if (primera) await Datos.rpc('primer_admin', { p_nombre: f.nombre, p_correo: correo, p_clave: f.clave });
      await Datos.entrar(correo, f.clave);
      await recargar(); pintar();
    });
  };
}

// ---------- Marco ----------
const MENU = {
  gerente: [['contar', 'Llenar conteos'], ['conteos', 'Conteos'], ['saldos', 'Carga inicial'], ['alertas', 'Alertas'], ['difs', 'Diferencias'], ['analisis', 'Análisis de desviaciones'], ['acciones', 'Seguimiento de acciones'], ['indicadores', 'Indicadores'], ['cronograma', 'Cronograma'], ['usuarios', 'Usuarios'], ['accesos', 'Accesos']],
  coordinador: [['conteos', 'Conteos'], ['alertas', 'Alertas'], ['difs', 'Diferencias'], ['analisis', 'Análisis de desviaciones'], ['acciones', 'Seguimiento de acciones'], ['indicadores', 'Indicadores']],   // solo consulta
  contador: [['contar', 'Llenar conteos']],
  calidad: [['alertas', 'Alertas'], ['difs', 'Diferencias'], ['analisis', 'Análisis de desviaciones'], ['acciones', 'Seguimiento de acciones'], ['conteos', 'Conteos'], ['indicadores', 'Indicadores']]
};
function pintar() {
  const u = D.yo, menu = MENU[u.rol];
  if (!menu.some(m => m[0] === vista)) vista = !D.skus.length && u.rol === 'gerente' ? 'cronograma' : menu[0][0];
  $('#root').innerHTML = `<div class="layout"><aside class="side"><div class="marca">Inventarios<small>Integra</small></div>
    ${menu.map(([k, t]) => `<button class="nav ${k === vista ? 'on' : ''}" data-v="${k}">${t}${k === 'alertas' && abiertas().length ? ` <span class="pill off">${abiertas().length}</span>` : ''}</button>`).join('')}
    <div class="who"><b>${esc(u.nombre)}</b><br>${ROLES[u.rol]} · ${u.cedi ? esc(CEDIS[u.cedi] || u.cedi) : 'Todos los CEDI'}${PRUEBA ? '<br><span class="pill off">Modo de prueba</span>' : ''}
    <button class="btn sec" id="actualizar">Actualizar</button><button class="btn sec" id="salir">Salir</button></div></aside><main class="main" id="main"></main></div>`;
  $$('[data-v]').forEach(b => b.onclick = () => { vista = b.dataset.v; filtro.estado = ''; pintar(); });
  $('#salir').onclick = async () => { await Datos.salir(); pantallaEntrada(false); };
  $('#actualizar').onclick = () => accion(async () => { await recargar(); pintar(); }, 'Datos actualizados.');
  VISTAS[vista]();
}

// ---------- Filtros ----------
const opciones = (lista, actual, todos) => (todos ? `<option value="">${todos}</option>` : '') + lista.map(([v, t]) => `<option value="${esc(v)}" ${v === actual ? 'selected' : ''}>${esc(t)}</option>`).join('');
const misCedis = () => Object.entries(CEDIS).filter(([k]) => !D.yo.cedi || D.yo.cedi === k);
const selCedi = todos => `<div><label>CEDI</label><select data-f="cedi">${opciones(misCedis().map(([k, n]) => [k, `${k} ${n}`]), filtro.cedi, todos)}</select></div>`;
const selMes = () => `<div><label>Mes</label><select data-f="mes">${opciones(MESES.map((m, i) => [String(i + 1).padStart(2, '0'), m]), filtro.mes, 'Todo el año')}</select></div>`;
function escucharFiltros() { $$('[data-f]').forEach(el => el.onchange = () => { filtro[el.dataset.f] = el.value; VISTAS[vista](); }); }
const porCedi = c => !filtro.cedi || c.cedi === filtro.cedi;
const porMes = c => !filtro.mes || c.fecha.slice(5, 7) === filtro.mes;
// El día que se muestra al entrar: hoy, o el próximo con conteos
function fechaPorDefecto(filas) {
  if (filtro.fecha) return filtro.fecha;
  const f = [...new Set(filas.map(c => c.fecha))].sort();
  return f.find(x => x >= hoy()) || f[f.length - 1] || hoy();
}
const desc = c => esc(sku.get(c.codigo)?.descripcion);
const rot = c => sku.get(c.codigo)?.rot || '';
// Una cantidad de cero se lee «Sin stock» (la diferencia en cero sigue siendo 0)
const cant = v => hay(v) && Number(v) === 0 ? 'Sin stock' : num(v);
const marcaCero = '<b class="sinstock" hidden>Sin stock</b>';
const fisico = c => hay(c.c2) ? c.c2 : c.c1;
const conResultado = c => hay(c.saldo) && hay(c.c1) && c.estado !== 'reconteo';
const dif = c => conResultado(c) ? fisico(c) - c.saldo : null;
const pill = e => `<span class="pill ${['reconteo', 'analisis', 'calidad'].includes(e) ? 'off' : e === 'pendiente' || e === 'sin_saldo' ? 'gris' : ''}">${ESTADOS[e]}</span>`;
const abiertas = () => D.alertas.filter(a => !a.resuelta_at);
const TIPOS = ['La cantidad no concuerda', 'La fecha de vencimiento no concuerda', 'El lote no concuerda', 'El producto o el lote no existe', 'La ubicación no concuerda', 'Otra novedad'];
const lotesTexto = c => (c.lotes || []).map(l => [l.ubicacion && `Ubicación ${l.ubicacion}`, l.lote && `Lote ${l.lote}`, l.vence && `vence ${fecha(l.vence)}`, hay(l.cantidad) && `${num(l.cantidad)} und.`].filter(Boolean).join(' · ')).filter(Boolean);
const enSistema = c => lotesTexto(c).map(t => `<div class="sistema">Según sistema: ${esc(t)}</div>`).join('');
const alertaDe = c => D.alertas.find(a => a.conteo_id === c.id && !a.resuelta_at);
const sinCronograma = () => `<div class="card"><p>Aún no se ha cargado el cronograma.${D.yo.rol === 'gerente' ? ' Ve a <b>Cronograma</b> y sube el Excel.' : ''}</p></div>`;

// ---------- Vistas ----------
const VISTAS = {
  // Planilla para llenar: no muestra el saldo a ningún rol
  contar() {
    if (!D.conteos.length) return void ($('#main').innerHTML = sinCronograma());
    const base = D.conteos.filter(porCedi);
    const dia = fechaPorDefecto(base);
    // Los segundos conteos pendientes salen siempre, sin importar la fecha elegida
    const segundos = base.filter(c => c.estado === 'reconteo');
    const delDia = base.filter(c => c.fecha === dia && c.estado !== 'reconteo');
    const fila = c => {
      const abierto = c.estado === 'pendiente' || c.estado === 'reconteo';
      const lotes = c.lotes || [];
      const renglones = lotes.map((l, i) => `<div class="lote"><span>${l.lote ? `Lote <b>${esc(l.lote)}</b>` : 'Sin lote'}</span><span>${l.vence ? `vence ${fecha(l.vence)}` : 'sin vencimiento'}</span>
          <input name="cantidad" data-i="${i}" type="number" min="0" step="any" inputmode="decimal" placeholder="Cantidad" aria-label="Cantidad del lote ${esc(l.lote)}">${marcaCero}${campoMotivo}</div>`).join('');
      const campos = !abierto ? '<span class="pill">Contado</span>'
        : `${lotes.length ? '' : `<label class="campo">Lote<input name="lote"></label><label class="campo">Vence el lote<input name="vence" type="date"></label>
          <label class="campo">Cantidad contada<input name="cantidad" type="number" min="0" step="any" inputmode="decimal">${marcaCero}</label>`}
          <button type="button" class="btn sec" data-contar="${c.id}" title="Agregar un lote que no está en la lista, o anotar condición y observación">+ Nuevo lote</button>`;
      // Con muchos lotes la lista empieza cerrada
      const lista = !abierto || !lotes.length ? '' : `<details class="lotes"${lotes.length > 8 ? '' : ' open'}><summary>${lotes.length} lote(s) en el sistema</summary>${renglones}</details>`;
      return `<div class="item llenar" data-id="${c.id}"><div class="prod"><b>${esc(c.codigo)}</b> ${desc(c)}<div class="muted">${fecha(c.fecha)} · ${esc(CEDIS[c.cedi] || c.cedi)} · Rotación ${rot(c)}${hay(c.mio) ? ` · Contaste: ${cant(c.mio)}` : ''}</div></div>
        ${campos}
        <button type="button" class="btn sec alerta" data-alerta="${c.id}">${alertaDe(c) ? 'Alerta enviada' : '⚠ Crear alerta'}</button>${lista}</div>`;
    };
    const hoja = filas => filas.map(fila).join('');
    $('#main').innerHTML = `<h1>Llenar conteos</h1>
      <p class="muted">Los lotes ya vienen cargados: escribe la cantidad que cuentes de cada uno y pulsa <b>Guardar</b>. Si un lote no tiene existencia, escribe 0 y el motivo. Si el lote o la fecha no concuerdan, crea una alerta.</p>
      <div class="filters"><div><label>Día programado en el cronograma</label><input type="date" data-f="fecha" value="${dia}"></div>${D.yo.cedi ? '' : selCedi('Todos')}</div>
      <p class="muted">La fecha y hora en que cuentas las guarda el sistema automáticamente.</p>
      <h2>Conteos del día · ${delDia.filter(c => c.estado === 'pendiente').length} por contar</h2>
      ${hoja(delDia) || '<div class="card">No hay conteos para este día.</div>'}
      ${segundos.length ? `<h2>Segundo conteo pendiente (${segundos.length})</h2>${hoja(segundos)}` : ''}
      <div class="guardar"><button class="btn" id="guardar">Guardar</button></div>`;
    escucharFiltros();
    $$('.llenar').forEach(f => f.oninput = e => {
      if (e.target.name !== 'cantidad') return;
      const v = e.target.value.trim();
      e.target.parentElement.querySelector('.sinstock').hidden = v === '' || Number(v) !== 0;
      if (e.target.closest('.lote')) pedirMotivo(e.target.closest('.lote'));
    });
    $$('[data-contar]').forEach(x => x.onclick = () => formConteo(D.conteos.find(c => c.id === +x.dataset.contar)));
    $('#guardar').onclick = guardarPlanilla;
    $$('[data-alerta]').forEach(x => x.onclick = () => formAlerta(x, D.conteos.find(c => c.id === +x.dataset.alerta)));
  },

  conteos() {
    if (!D.conteos.length) return void ($('#main').innerHTML = sinCronograma());
    const base = D.conteos.filter(porCedi);
    const dia = fechaPorDefecto(base);
    const t = filtro.texto.toLowerCase();
    const filas = base.filter(c => (t || filtro.estado ? porMes(c) : c.fecha === dia) && (!filtro.estado || c.estado === filtro.estado) && (!t || `${c.codigo} ${sku.get(c.codigo)?.descripcion}`.toLowerCase().includes(t)));
    $('#main').innerHTML = `<div class="bar"><h1>Conteos</h1><button class="btn sec" id="excel">Descargar registro en Excel</button></div>
      <div class="filters"><div><label>Fecha</label><input type="date" data-f="fecha" value="${dia}"></div>${D.yo.cedi ? '' : selCedi('Todos')}
      <div><label>Estado</label><select data-f="estado">${opciones(Object.entries(ESTADOS).filter(e => e[0] !== 'contado'), filtro.estado, 'Todos')}</select></div>
      ${selMes()}<div><label>Buscar</label><input data-f="texto" value="${esc(filtro.texto)}" placeholder="Código o descripción"></div></div>
      <p class="muted">${filtro.estado || t ? 'Buscando en el mes elegido (o todo el año).' : 'Mostrando el día elegido.'} ${filas.length} conteos.</p>
      ${tabla(filas.slice(0, 500))}`;
    escucharFiltros(); abrirFilas();
    $('#excel').onclick = () => descargar(D.conteos.filter(c => porCedi(c) && porMes(c)));
  },

  difs() {
    const filas = D.conteos.filter(c => porCedi(c) && porMes(c) && (c.estado === 'reconteo' || (dif(c) !== null && dif(c) !== 0)));
    const orden = { calidad: D.yo.rol === 'calidad' ? 0 : 3, aprobacion: D.yo.rol === 'gerente' ? 0 : 3, analisis: 1, reconteo: 2, cerrado: 9 };
    filas.sort((a, b) => orden[a.estado] - orden[b.estado] || a.fecha.localeCompare(b.fecha));
    $('#main').innerHTML = `<h1>Diferencias</h1><p class="muted">Causa raíz y plan de acción en máximo 48 horas. Toca una fila para ver los lotes y actuar.</p>
      <div class="filters">${D.yo.cedi ? '' : selCedi('Todos')}${selMes()}</div>${tabla(filas)}`;
    escucharFiltros(); abrirFilas();
  },

  saldos() {
    const base = D.conteos.filter(porCedi);
    if (!D.conteos.length) return void ($('#main').innerHTML = sinCronograma());
    if (!filtro.cedi) filtro.cedi = misCedis()[0][0];
    const dia = fechaPorDefecto(D.conteos.filter(porCedi));
    const filas = D.conteos.filter(c => c.cedi === filtro.cedi && c.fecha === dia);
    $('#main').innerHTML = `<h1>Carga inicial</h1><p class="muted">Sube la carga inicial (Excel o CSV) con <b>CEDI, Fecha, Código, Lote, Ubicación, Vence y Cantidad</b>. Solo <b>Código</b> y <b>Cantidad</b> son obligatorios: sin CEDI se usa el elegido; con la fecha vacía va al próximo conteo programado de ese producto. Varios lotes de un código se suman.</p>
      <div class="filters">${selCedi()}<div><label>Fecha de conteo</label><input type="date" data-f="fecha" value="${dia}"></div></div>
      <div class="card"><div class="bar"><input type="file" id="arch" accept=".xlsx,.xls,.csv"><button class="btn sec" id="plantilla">Descargar plantilla</button></div><div id="res"></div></div>
      <div class="tw card"><table><thead><tr><th>Código</th><th>Descripción</th><th>Ubicación, lote y vencimiento</th><th class="num">Saldo cargado</th><th>Estado</th></tr></thead><tbody>
      ${filas.map(c => `<tr><td>${esc(c.codigo)}</td><td>${desc(c)}</td><td>${lotesTexto(c).map(esc).join('<br>') || '—'}</td><td class="num">${cant(c.saldo)}</td><td>${pill(c.estado)}</td></tr>`).join('') || '<tr><td colspan="5">No hay conteos programados ese día.</td></tr>'}</tbody></table></div>`;
    escucharFiltros();
    $('#plantilla').onclick = () => excel([['CEDI', 'Fecha', 'Código', 'Descripción', 'Lote', 'Ubicación', 'Vence', 'Cantidad'], ...filas.map(c => [c.cedi, c.fecha, c.codigo, sku.get(c.codigo)?.descripcion, '', '', '', ''])], `carga inicial ${filtro.cedi} ${dia}.xlsx`);
    $('#arch').onchange = e => e.target.files[0] && subirSaldo(e.target.files[0], filtro.cedi, dia);
  },

  indicadores() {
    const base = D.conteos.filter(c => porCedi(c) && porMes(c));
    const resumen = f => {
      const ej = f.filter(conResultado), ex = ej.filter(c => dif(c) === 0).length;
      return { prog: f.length, ej: ej.length, ex, falt: ej.filter(c => dif(c) < 0).length, sob: ej.filter(c => dif(c) > 0).length,
        valor: ej.reduce((s, c) => s + dif(c) * (sku.get(c.codigo)?.costo || 0), 0) };
    };
    const tablaR = (titulo, grupos) => `<div class="tw card"><h2>${titulo}</h2><table><thead><tr><th></th><th class="num">Programados</th><th class="num">Ejecutados</th><th class="num">Cumplimiento</th><th class="num">Exactos</th><th class="num">Faltantes</th><th class="num">Sobrantes</th><th class="num">IRA</th><th class="num">Valor neto</th></tr></thead><tbody>
      ${grupos.map(([n, f, meta]) => { const r = resumen(f); return `<tr><td>${esc(n)}</td><td class="num">${num(r.prog)}</td><td class="num">${num(r.ej)}</td><td class="num">${pct(r.ej, r.prog)}</td><td class="num">${num(r.ex)}</td><td class="num">${num(r.falt)}</td><td class="num">${num(r.sob)}</td><td class="num ${r.ej && r.ex / r.ej < (meta || .998) ? 'mal' : ''}">${pct(r.ex, r.ej)}</td><td class="num">${num(Math.round(r.valor))}</td></tr>`; }).join('')}</tbody></table></div>`;
    const t = resumen(base), sinCosto = !D.skus.some(k => k.costo);
    $('#main').innerHTML = `<h1>Indicadores</h1><div class="filters">${D.yo.cedi ? '' : selCedi('Todos')}${selMes()}</div>
      <div class="kpis">${[['Programados', num(t.prog)], ['Ejecutados', num(t.ej)], ['Cumplimiento', pct(t.ej, t.prog)], ['Exactitud (IRA)', pct(t.ex, t.ej)], ['Desviaciones', num(t.falt + t.sob)]].map(([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join('')}</div>
      ${sinCosto ? '<div class="warn">Los SKU no tienen costo unitario, así que el valor de las desviaciones sale en cero. Se completa en la columna de costo del maestro y volviendo a subir el cronograma.</div>' : ''}
      ${tablaR('Por CEDI', misCedis().filter(([k]) => !filtro.cedi || k === filtro.cedi).map(([k, n]) => [n, base.filter(c => c.cedi === k)]))}
      ${tablaR('Por mes', MESES.map((m, i) => [m, base.filter(c => +c.fecha.slice(5, 7) === i + 1)]).filter(g => g[1].length))}
      ${tablaR('Por rotación (meta A 99,8 % · B 99,5 % · C 99 %)', Object.keys(METAS).map(r => [r, base.filter(c => rot(c) === r), METAS[r]]))}`;
    escucharFiltros();
  },

  // Igual a la hoja ANALISIS del Excel: por causa raíz y texto de cada mes
  analisis() {
    if (!D.conteos.length) return void ($('#main').innerHTML = sinCronograma());
    const base = D.conteos.filter(c => porCedi(c) && porMes(c) && dif(c) !== null && dif(c) !== 0);
    const suma = f => f.reduce((s, x) => s + x, 0);
    const fila = (nombre, f) => `<tr><td>${esc(nombre)}</td><td class="num">${f.length}</td><td class="num">${pct(f.length, base.length)}</td>
      <td class="num">${num(suma(f.map(dif).filter(v => v < 0).map(Math.abs)))}</td><td class="num">${num(suma(f.map(dif).filter(v => v > 0)))}</td>
      <td class="num">${num(Math.round(suma(f.map(c => dif(c) * (sku.get(c.codigo)?.costo || 0)))))}</td></tr>`;
    const anio = D.conteos[0].fecha.slice(0, 4);
    // Sin mes elegido se muestra el primero con desviaciones
    const mes = filtro.mes || D.conteos.filter(c => porCedi(c) && dif(c)).map(c => c.fecha.slice(5, 7)).sort()[0] || '01';
    const edita = D.yo.rol === 'gerente';
    const no = edita ? '' : 'disabled';
    const bloque = ([cedi, nombre]) => {
      const f = D.conteos.filter(c => c.cedi === cedi && c.fecha.slice(5, 7) === mes && dif(c) !== null && dif(c) !== 0);
      const m = D.meses.find(x => x.cedi === cedi && x.mes === `${anio}-${mes}`) || {};
      const causas = [...CAUSAS.map(k => [k, f.filter(c => c.causa === k).length]), ['Sin causa asignada', f.filter(c => !c.causa).length]].filter(x => x[1]);
      return `<form class="card mes" data-cedi="${cedi}"><h2>${cedi} ${esc(nombre)} · ${MESES[+mes - 1]} ${anio}</h2>
        <div class="info">Desviaciones <b>${f.length}</b> · Faltan <b>${num(suma(f.map(dif).filter(v => v < 0).map(Math.abs)))}</b> · Sobran <b>${num(suma(f.map(dif).filter(v => v > 0)))}</b>
          <div class="muted">${causas.map(([k, n]) => `${esc(k)}: ${n}`).join(' · ') || 'Sin desviaciones este mes.'}</div></div>
        <label>Análisis de las desviaciones (qué pasó y por qué)</label><textarea name="p_analisis" rows="2" ${no}>${esc(m.analisis)}</textarea>
        <label>Plan de acción</label><textarea name="p_plan" rows="2" ${no}>${esc(m.plan)}</textarea>
        <div class="grid"><div><label>Responsable</label><input name="p_responsable" value="${esc(m.responsable)}" ${no}></div><div><label>Fecha compromiso</label><input type="date" name="p_compromiso" value="${esc(m.compromiso)}" ${no}></div></div>
        ${edita ? `<button class="btn">Guardar ${esc(nombre)}</button>` : ''}</form>`;
    };
    $('#main').innerHTML = `<h1>Análisis de desviaciones</h1><div class="filters">${D.yo.cedi ? '' : selCedi('Todos')}${selMes()}</div>
      <h2>Análisis del mes por CEDI · ${MESES[+mes - 1]}</h2>${misCedis().filter(([k]) => !filtro.cedi || k === filtro.cedi).map(bloque).join('')}
      <div class="tw card"><h2>Por causa raíz</h2><table><thead><tr><th>Causa raíz</th><th class="num">N.º desviaciones</th><th class="num">% del total</th><th class="num">Unidades faltantes</th><th class="num">Unidades sobrantes</th><th class="num">Valor neto</th></tr></thead><tbody>
      ${CAUSAS.map(k => fila(k, base.filter(c => c.causa === k))).join('')}${fila('Sin causa asignada', base.filter(c => !c.causa))}${fila('Total', base)}</tbody></table></div>
      <h2>Desviaciones del periodo</h2><p class="muted">Toca una fila para ver o llenar su causa raíz y plan.</p>${tabla(base)}`;
    escucharFiltros(); abrirFilas();
    $$('form.mes').forEach(form => form.onsubmit = e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form)), cedi = form.dataset.cedi;
      hacer('guardar_mes', { ...f, p_compromiso: f.p_compromiso || null, p_cedi: cedi, p_mes: `${anio}-${mes}` }, `Análisis de ${CEDIS[cedi]} guardado.`);
    });
  },

  // Planes de cada diferencia y del análisis mensual, en un solo lugar
  acciones() {
    const todas = listaAcciones().filter(a => porCedi(a) && (!filtro.mes || a.mes.slice(5) === filtro.mes));
    const t = filtro.buscar.toLowerCase();
    const filas = todas.filter(a => (!filtro.accion || (filtro.accion === 'Vencida' ? vencida(a) : a.estado === filtro.accion))
      && (!t || `${a.origen} ${a.plan} ${a.responsable || ''}`.toLowerCase().includes(t)))
      .sort((a, b) => vencida(b) - vencida(a) || (a.estado === 'Cerrada') - (b.estado === 'Cerrada') || (a.compromiso || '9999').localeCompare(b.compromiso || '9999'));
    const cuantas = e => todas.filter(a => a.estado === e).length;
    $('#main').innerHTML = `<div class="bar"><h1>Seguimiento de acciones</h1><button class="btn sec" id="excel">Descargar en Excel</button></div>
      <p class="muted">Planes de acción de las diferencias y del análisis mensual. Toca una fila para ver sus avances.</p>
      ${D.seguimientos ? '' : '<div class="warn">Falta actualizar la base de datos (supabase/actualizacion-1.sql): se ven las acciones, pero todavía no se pueden registrar avances.</div>'}
      <div class="kpis">${[['Abiertas', cuantas('Abierta')], ['En proceso', cuantas('En proceso')], ['Vencidas', todas.filter(vencida).length], ['Cerradas', cuantas('Cerrada')], ['Avance', pct(cuantas('Cerrada'), todas.length)]].map(([n, v]) => `<div class="kpi"><b>${v}</b><span>${n}</span></div>`).join('')}</div>
      <div class="filters">${D.yo.cedi ? '' : selCedi('Todos')}${selMes()}<div><label>Estado</label><select data-f="accion">${opciones([...ACCIONES, 'Vencida'].map(x => [x, x]), filtro.accion, 'Todos')}</select></div>
      <div><label>Buscar</label><input data-f="buscar" value="${esc(filtro.buscar)}" placeholder="Responsable, código o plan"></div></div>
      <div class="tw card"><table><thead><tr><th>Origen</th><th>CEDI</th><th>Plan de acción</th><th>Responsable</th><th>Compromiso</th><th>Estado</th><th>Último avance</th></tr></thead><tbody>
      ${filas.map((a, i) => `<tr class="fila" data-i="${i}"><td>${esc(a.origen)}</td><td>${esc(CEDIS[a.cedi] || a.cedi)}</td><td>${esc(a.plan)}</td><td>${esc(a.responsable) || '—'}</td><td class="${vencida(a) ? 'mal' : ''}">${fecha(a.compromiso) || '—'}${vencida(a) ? '<br>Vencida' : ''}</td><td>${pillAccion(a.estado)}</td><td>${a.avances[0] ? `${esc(a.avances[0].nota)}<div class="muted">${new Date(a.avances[0].at).toLocaleDateString('es-CO')}</div>` : '—'}</td></tr>`).join('') || '<tr><td colspan="7">No hay acciones.</td></tr>'}</tbody></table></div>`;
    escucharFiltros();
    $$('.fila').forEach(tr => tr.onclick = () => detalleAccion(filas[+tr.dataset.i]));
    $('#excel').onclick = () => excel([['Origen', 'CEDI', 'Mes', 'Causa / análisis', 'Plan de acción', 'Responsable', 'Fecha compromiso', 'Estado', 'Vencida', 'Avances'],
      ...filas.map(a => [a.origen, CEDIS[a.cedi] || a.cedi, a.mes, a.causa, a.plan, a.responsable, a.compromiso, a.estado, vencida(a) ? 'Sí' : 'No',
        a.avances.map(s => `${new Date(s.at).toLocaleDateString('es-CO')} ${s.por} (${s.estado}): ${s.nota}`).join(' | ')])], `seguimiento de acciones ${hoy()}.xlsx`);
  },

  alertas() {
    const lista = [...abiertas(), ...D.alertas.filter(a => a.resuelta_at)].map(a => ({ a, c: D.conteos.find(c => c.id === a.conteo_id) }));
    $('#main').innerHTML = `<h1>Alertas</h1><p class="muted">Lo que reportó quien contó. ${abiertas().length} sin resolver.</p>
      ${lista.map(({ a, c }) => `<div class="item"><div><b>${esc(a.tipo)}</b><br>${esc(c.codigo)} ${desc(c)}<div class="muted">${esc(CEDIS[c.cedi] || c.cedi)} · programado ${fecha(c.fecha)} · ${esc(a.por)}, ${new Date(a.at).toLocaleString('es-CO')}</div>
        ${enSistema(c)}<p>${esc(a.nota)}</p>${a.resuelta_at ? `<div class="muted">Resuelta por ${esc(a.resuelta_por)}: ${esc(a.respuesta)}</div>` : ''}</div>
        ${a.resuelta_at ? '<span class="pill">Resuelta</span>' : D.yo.rol === 'coordinador' ? '<span class="pill off">Abierta</span>' : `<button class="btn" data-res="${a.id}">Resolver</button>`}</div>`).join('') || '<div class="card">No hay alertas.</div>'}`;
    $$('[data-res]').forEach(b => b.onclick = () => { const r = prompt('¿Qué se hizo con esta alerta?'); if (r) hacer('resolver_alerta', { p_alerta: +b.dataset.res, p_respuesta: r }, 'Alerta resuelta.'); });
  },

  accesos() {
    const cuando = a => new Date(a.at);
    $('#main').innerHTML = `<div class="bar"><h1>Accesos</h1><button class="btn sec" id="excel">Descargar en Excel</button></div>
      <p class="muted">Quién entró, qué día y a qué hora. Pulsa «Actualizar» para ver los últimos.</p>
      <div class="tw card"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Nombre</th><th>Usuario</th><th>Rol</th><th>CEDI</th></tr></thead><tbody>
      ${D.accesos.map(a => `<tr><td>${cuando(a).toLocaleDateString('es-CO')}</td><td>${cuando(a).toLocaleTimeString('es-CO')}</td><td>${esc(a.nombre)}</td><td>${esc(a.correo)}</td><td>${ROLES[a.rol]}</td><td>${esc(CEDIS[a.cedi] || 'Todos')}</td></tr>`).join('') || '<tr><td colspan="6">Todavía no hay ingresos.</td></tr>'}</tbody></table></div>`;
    $('#excel').onclick = () => excel([['Fecha', 'Hora', 'Nombre', 'Usuario', 'Rol', 'CEDI'], ...D.accesos.map(a => [cuando(a).toLocaleDateString('es-CO'), cuando(a).toLocaleTimeString('es-CO'), a.nombre, a.correo, ROLES[a.rol], CEDIS[a.cedi] || 'Todos'])], `accesos ${hoy()}.xlsx`);
  },

  cronograma() {
    const f = D.conteos.map(c => c.fecha).sort();
    $('#main').innerHTML = `<h1>Cronograma</h1><div class="card">
      <p>${D.conteos.length ? `Cargados <b>${num(D.conteos.length)}</b> conteos de <b>${D.skus.length}</b> SKU, del ${fecha(f[0])} al ${fecha(f[f.length - 1])}.` : 'Sube el Excel del cronograma de cíclicos (hojas <b>MAESTRO SKU</b> y <b>REGISTRO CONTEOS</b>).'}</p>
      <label>Archivo Excel</label><input type="file" id="arch" accept=".xlsx">
      <p class="muted">Volver a subirlo agrega lo nuevo y actualiza el maestro; no borra conteos ya registrados.</p></div>`;
    $('#arch').onchange = e => e.target.files[0] && subirCronograma(e.target.files[0]);
  },

  usuarios() {
    $('#main').innerHTML = `<h1>Usuarios</h1><form class="card grid" id="nuevo">
      <div><label>Nombre</label><input name="p_nombre" required></div><div><label>Correo</label><input name="p_correo" type="email" required></div>
      <div><label>Clave inicial</label><input name="p_clave" required minlength="6" autocomplete="off"></div>
      <div><label>Rol</label><select name="p_rol">${opciones(Object.entries(ROLES), 'contador')}</select></div>
      <div><label>CEDI</label><select name="p_cedi">${opciones(Object.entries(CEDIS).map(([k, n]) => [k, `${k} ${n}`]), '', 'Todos los CEDI')}</select></div>
      <div class="full"><button class="btn">Crear usuario</button></div></form>
      <div class="tw card"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>CEDI</th><th></th></tr></thead><tbody>
      ${D.usuarios.map(u => `<tr><td>${esc(u.nombre)}${u.activo ? '' : ' <span class="pill off">Inactivo</span>'}</td><td>${esc(u.correo)}</td><td>${ROLES[u.rol]}</td><td>${esc(CEDIS[u.cedi] || 'Todos')}</td>
        <td><button class="btn sec" data-clave="${u.id}">Cambiar clave</button> ${u.id === D.yo.id ? '' : `<button class="btn sec" data-act="${u.id}">${u.activo ? 'Desactivar' : 'Activar'}</button>`}</td></tr>`).join('')}</tbody></table></div>`;
    $('#nuevo').onsubmit = e => { e.preventDefault(); hacer('crear_usuario', Object.fromEntries(new FormData(e.target)), 'Usuario creado.'); };
    $$('[data-act]').forEach(b => b.onclick = () => hacer('activar_usuario', { p_id: b.dataset.act, p_activo: !D.usuarios.find(u => u.id === b.dataset.act).activo }, 'Listo.'));
    $$('[data-clave]').forEach(b => b.onclick = () => { const c = prompt('Clave nueva (mínimo 6 caracteres):'); if (c) hacer('cambiar_clave', { p_id: b.dataset.clave, p_clave: c }, 'Clave cambiada.'); });
  }
};

// ---------- Tabla y detalle ----------
function tabla(filas) {
  return `<div class="tw card"><table><thead><tr><th>Fecha</th><th>CEDI</th><th>Código</th><th>Descripción</th><th class="num">Saldo</th><th class="num">Conteo</th><th class="num">2.º conteo</th><th class="num">Diferencia</th><th>Estado</th></tr></thead><tbody>
    ${filas.map(c => `<tr class="fila" data-id="${c.id}"><td>${fecha(c.fecha)}</td><td>${esc(CEDIS[c.cedi] || c.cedi)}</td><td>${esc(c.codigo)}</td><td>${desc(c)}</td><td class="num">${cant(c.saldo)}</td><td class="num">${cant(c.c1)}</td><td class="num">${cant(c.c2)}</td><td class="num ${dif(c) ? 'mal' : ''}">${num(dif(c))}</td><td>${pill(c.estado)}</td></tr>`).join('')
      || '<tr><td colspan="9">No hay registros.</td></tr>'}</tbody></table></div>`;
}
function abrirFilas() { $$('.fila').forEach(tr => tr.onclick = () => detalle(D.conteos.find(c => c.id === +tr.dataset.id))); }

function modal(html) {
  const d = $('#modal');
  document.body.appendChild($('#toast'));
  d.innerHTML = `<button type="button" class="cerrar" aria-label="Cerrar">×</button>${html}`;
  d.querySelector('.cerrar').onclick = () => d.close();
  if (!d.open) d.showModal();
}
// Sistema contra lo contado, lote por lote (un lote = número + fecha de vencimiento)
function porLote(c) {
  const lotes = new Map();
  const renglon = l => {
    const lote = String(l.lote || '').trim(), vence = l.vence || '', llave = `${lote.toUpperCase()}|${vence}`;
    if (!lotes.has(llave)) lotes.set(llave, { lote, vence, ubicaciones: new Set(), condiciones: new Set(), sistema: null, c1: null, c2: null });
    return lotes.get(llave);
  };
  (c.lotes || []).forEach(l => { const r = renglon(l); r.sistema += Number(l.cantidad) || 0; if (l.ubicacion) r.ubicaciones.add(l.ubicacion); });
  ['c1', 'c2'].forEach(n => (c[n + '_lineas'] || []).forEach(l => { const r = renglon(l); r[n] += Number(l.cantidad) || 0; if (l.condicion && l.condicion !== 'Disponible') r.condiciones.add(l.condicion); }));
  // Con saldo pero sin detalle de lotes no se puede saber cuánto había de cada uno
  const sinDetalle = !c.lotes?.length && Number(c.saldo) !== 0;
  const final = hay(c.c2) ? 'c2' : 'c1';
  return [...lotes.values()].map(r => {
    const sistema = sinDetalle ? null : r.sistema ?? 0;
    return { ...r, sistema, dif: conResultado(c) && sistema !== null ? (r[final] ?? 0) - sistema : null };
  });
}
function tablaLotes(c) {
  const filas = porLote(c);
  if (!filas.length) return '';
  const celda = (r, n) => hay(c[n]) ? cant(r[n] ?? 0) : '—';
  return `<h2>Detalle por lote</h2><div class="tw"><table><thead><tr><th>Lote</th><th>Vence</th><th>Ubicación</th><th class="num">Sistema</th><th class="num">Conteo</th><th class="num">2.º conteo</th><th class="num">Diferencia</th></tr></thead><tbody>
    ${filas.map(r => `<tr><td>${esc(r.lote || 'Sin lote')}${r.condiciones.size ? `<div class="muted">${esc([...r.condiciones].join(', '))}</div>` : ''}</td><td>${fecha(r.vence) || '—'}</td><td>${esc([...r.ubicaciones].join(', ')) || '—'}</td><td class="num">${cant(r.sistema)}</td><td class="num">${celda(r, 'c1')}</td><td class="num">${celda(r, 'c2')}</td><td class="num ${r.dif ? 'mal' : ''}">${num(r.dif)}</td></tr>`).join('')}</tbody></table></div>
    ${[['Primer conteo', 'c1'], ['Segundo conteo', 'c2']].filter(([, n]) => c[n + '_por']).map(([t, n]) => `<p class="muted">${t}: ${esc(c[n + '_por'])}${c[n + '_nota'] ? ` · ${esc(c[n + '_nota'])}` : ''}</p>`).join('')}`;
}

// ---------- Seguimiento de acciones ----------
function listaAcciones() {
  const avances = f => (D.seguimientos || []).filter(f);
  const conEstado = (a, estado) => ({ ...a, estado: estado || a.avances[0]?.estado || 'Abierta' });
  return [
    ...D.conteos.filter(c => c.plan?.trim()).map(c => conEstado({ conteo: c.id, cedi: c.cedi, mes: c.fecha.slice(0, 7), origen: `${c.codigo} ${sku.get(c.codigo)?.descripcion || ''} · ${fecha(c.fecha)}`,
      causa: [c.causa, c.analisis].filter(Boolean).join(': '), plan: c.plan, responsable: c.responsable, compromiso: c.compromiso,
      // Los avances anteriores a un conteo repetido ya no cuentan
      avances: avances(s => s.conteo_id === c.id && s.at >= (c.c2_at || '')) }, c.estado_accion)),
    ...D.meses.filter(m => m.plan?.trim()).map(m => conEstado({ conteo: null, cedi: m.cedi, mes: m.mes, origen: `Análisis de ${MESES[+m.mes.slice(5) - 1]} ${m.mes.slice(0, 4)}`,
      causa: m.analisis, plan: m.plan, responsable: m.responsable, compromiso: m.compromiso,
      avances: avances(s => !s.conteo_id && s.cedi === m.cedi && s.mes === m.mes) }))
  ];
}
const vencida = a => a.estado !== 'Cerrada' && !!a.compromiso && a.compromiso < hoy();
const pillAccion = e => `<span class="pill ${e === 'Abierta' ? 'off' : e === 'En proceso' ? 'gris' : ''}">${e}</span>`;
function detalleAccion(a) {
  modal(`<h1>${esc(a.origen)}</h1><p><span class="muted">${esc(CEDIS[a.cedi] || a.cedi)}</span> ${pillAccion(a.estado)}</p>
    ${a.causa ? `<p>${esc(a.causa)}</p>` : ''}<div class="info">Plan: ${esc(a.plan)}<div class="muted">Responsable: ${esc(a.responsable) || '—'} · Compromiso: ${fecha(a.compromiso) || '—'}${vencida(a) ? ' · <span class="mal">Vencida</span>' : ''}</div></div>
    <h2>Avances</h2>${a.avances.map(s => `<p>${esc(s.nota)}<br><span class="muted">${new Date(s.at).toLocaleString('es-CO')} · ${esc(s.por)} · ${esc(s.estado)}</span></p>`).join('') || '<p class="muted">Sin avances registrados.</p>'}
    ${D.yo.rol === 'gerente' && D.seguimientos ? `<form id="seg"><label>Qué se avanzó</label><textarea name="p_nota" rows="3" required></textarea>
      <div class="grid"><div><label>Estado</label><select name="p_estado">${opciones(ACCIONES.map(x => [x, x]), a.estado)}</select></div><div><label>Responsable</label><input name="p_responsable" value="${esc(a.responsable)}"></div><div><label>Fecha compromiso</label><input type="date" name="p_compromiso" value="${esc(a.compromiso)}"></div></div>
      <button class="btn">Guardar avance</button></form>` : ''}
    ${a.conteo ? '<div class="acciones"><button type="button" class="btn sec" id="ver">Ver el conteo por lote</button></div>' : ''}`);
  $('#ver')?.addEventListener('click', () => detalle(D.conteos.find(c => c.id === a.conteo)));
  $('#seg')?.addEventListener('submit', async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (await hacer('seguir_accion', { ...f, p_compromiso: f.p_compromiso || null, p_conteo: a.conteo, p_cedi: a.cedi, p_mes: a.mes }, 'Avance guardado.')) $('#modal').close();
  });
}

function detalle(c) {
  const rol = D.yo.rol, puede = rol === 'gerente' && hay(c.c2) && dif(c) !== 0 && dif(c) !== null;
  const horas = c.c2_at && c.estado === 'analisis' ? Math.floor((Date.now() - new Date(c.c2_at)) / 36e5) : 0;
  modal(`<h1>${esc(c.codigo)}</h1><p>${desc(c)}<br><span class="muted">${fecha(c.fecha)} · ${esc(CEDIS[c.cedi] || c.cedi)}</span> ${pill(c.estado)}</p>
    ${horas > 48 ? `<div class="warn">Van ${horas} horas sin causa ni plan (el límite es 48).</div>` : ''}
    <div class="info">Saldo <b>${cant(c.saldo)}</b> · Físico <b>${cant(fisico(c))}</b> · Diferencia <b>${num(dif(c))}</b></div>
    ${tablaLotes(c)}
    ${puede ? `<form id="ana"><label>Causa raíz</label><select name="p_causa">${opciones(CAUSAS.map(x => [x, x]), c.causa, 'Elegir…')}</select>
      <label>Qué pasó y por qué</label><textarea name="p_analisis" rows="2">${esc(c.analisis)}</textarea>
      <label>Plan de acción</label><textarea name="p_plan" rows="2">${esc(c.plan)}</textarea>
      <div class="grid"><div><label>Responsable</label><input name="p_responsable" value="${esc(c.responsable)}"></div><div><label>Fecha compromiso</label><input type="date" name="p_compromiso" value="${esc(c.compromiso)}"></div></div>
      <label>Estado de la acción</label><select name="p_estado_accion">${opciones(ACCIONES.map(x => [x, x]), c.estado_accion || 'Abierta')}</select>
      <label class="check"><input type="checkbox" name="lote" ${c.afecta_lote ? 'checked' : ''} ${c.aprobado_at ? 'disabled' : ''}> Afecta lote, vencimiento o producto no ubicado (pasa a Calidad)</label>
      <button class="btn">Guardar análisis</button></form>`
      : c.causa ? `<h2>Análisis</h2><p><b>${esc(c.causa)}</b><br>${esc(c.analisis)}<br>Plan: ${esc(c.plan)}<br><span class="muted">${esc(c.responsable)} ${fecha(c.compromiso)} ${esc(c.estado_accion)}</span></p>` : ''}
    ${c.calidad_nota ? `<h2>Calidad · ${esc(c.calidad_por)}</h2><p>${esc(c.calidad_nota)}</p>` : ''}
    ${rol === 'calidad' && c.estado === 'calidad' ? '<form id="cal"><label>Concepto de Calidad</label><textarea name="nota" rows="3" required></textarea><button class="btn">Guardar concepto</button></form>' : ''}
    ${c.aprobado_por ? `<p class="muted">Ajuste aprobado por ${esc(c.aprobado_por)}.</p>` : ''}
    <div class="acciones">${rol === 'gerente' && c.estado === 'aprobacion' ? '<button class="btn" id="apr">Aprobar ajuste</button>' : ''}
    ${rol === 'gerente' && hay(c.c1) ? '<button class="btn sec" id="reab">Borrar conteos y repetir</button>' : ''}</div>`);
  const seguir = async (nombre, args, msg) => { if (await hacer(nombre, args, msg)) $('#modal').close(); };
  $('#ana')?.addEventListener('submit', e => {
    e.preventDefault();
    const { lote, ...f } = Object.fromEntries(new FormData(e.target));
    seguir('guardar_analisis', { ...f, p_compromiso: f.p_compromiso || null, p_afecta_lote: !!lote, p_id: c.id }, 'Análisis guardado.');
  });
  $('#cal')?.addEventListener('submit', e => { e.preventDefault(); seguir('revisar_calidad', { p_id: c.id, p_nota: new FormData(e.target).get('nota') }, 'Concepto guardado.'); });
  $('#apr')?.addEventListener('click', () => seguir('aprobar_ajuste', { p_id: c.id }, 'Ajuste aprobado.'));
  $('#reab')?.addEventListener('click', () => { if (confirm('Se borran los conteos y el análisis de este producto. ¿Continuar?')) seguir('reabrir', { p_id: c.id }, 'Conteo reabierto.'); });
}

// No repinta la planilla, para no borrar lo que ya se haya escrito
function formAlerta(boton, c) {
  modal(`<h1>Crear alerta</h1><p><b>${esc(c.codigo)}</b> ${desc(c)}<br><span class="muted">${fecha(c.fecha)} · ${esc(CEDIS[c.cedi] || c.cedi)}</span></p>
    <form id="al"><label>Qué no concuerda</label><select name="p_tipo">${opciones(TIPOS.map(x => [x, x]), TIPOS[0])}</select>
    <label>Cuéntanos lo que encontraste</label><textarea name="p_nota" rows="3" required></textarea><button class="btn full">Enviar alerta</button></form>`);
  $('#al').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (await accion(async () => { await Datos.rpc('crear_alerta', { p_id: c.id, ...f }); await recargar(); }, 'Alerta enviada.')) { boton.textContent = 'Alerta enviada'; $('#modal').close(); }
  };
}

// Un lote que el sistema dice que existe y se cuenta en 0 exige el motivo
const campoMotivo = '<input name="motivo" placeholder="Motivo: ¿por qué está en 0?" aria-label="Motivo del 0" hidden>';
function pedirMotivo(renglon) {
  const m = renglon.querySelector('[name=motivo]');
  if (!m) return;
  const v = renglon.querySelector('[name=cantidad]').value.trim();
  m.hidden = v === '' || Number(v) !== 0;
}
// Devuelve el primer motivo que falta
const sinMotivo = donde => [...donde.querySelectorAll('[name=motivo]')].find(m => !m.hidden && !m.value.trim());
const notaCeros = lineas => lineas.filter(l => l.motivo).map(l => `Lote ${l.lote || 's/lote'} en 0: ${l.motivo}`).join(' · ');

async function guardarPlanilla() {
  const llenas = [], faltan = [];
  for (const f of $$('.llenar')) {
    const c = D.conteos.find(y => y.id === +f.dataset.id);
    const campos = [...f.querySelectorAll('[name=cantidad]')], escritos = campos.filter(x => x.value.trim() !== '');
    if (!escritos.length) continue;
    if (escritos.length < campos.length) { faltan.push(`${c.codigo}: faltan ${campos.length - escritos.length} lote(s)`); f.querySelector('details').open = true; continue; }
    const falta = sinMotivo(f);
    if (falta) { f.querySelector('details').open = true; falta.focus(); return aviso(`${c.codigo}: escribe el motivo de cada lote en 0. No se guardó nada.`); }
    const v = n => f.querySelector(`[name=${n}]`)?.value.trim() || '';
    const lineas = campos.map(x => { const l = c.lotes?.[x.dataset.i]; return { lote: l ? l.lote || '' : v('lote'), vence: l ? l.vence || '' : v('vence'), condicion: 'Disponible', cantidad: Number(x.value), ...(l && Number(x.value) === 0 && { motivo: x.parentElement.querySelector('[name=motivo]').value.trim() }) }; });
    llenas.push({ c, lineas });
  }
  if (faltan.length) return aviso(`${faltan.join(' · ')}. Escribe 0 donde no haya existencia. No se guardó nada.`);
  if (!llenas.length) return aviso('Escribe al menos una cantidad.');
  if (llenas.some(x => x.lineas.some(l => !(l.cantidad >= 0)))) return aviso('Las cantidades deben ser de cero o más.');
  if (!confirm(`Vas a guardar ${llenas.length} conteo(s). Después no los podrás cambiar.`)) return;
  $('#guardar').disabled = true;
  const errores = [];
  let bien = 0;
  for (const { c, lineas } of llenas) {
    try {
      await Datos.rpc('contar', { p_id: c.id, p_vuelta: c.estado === 'reconteo' ? 2 : 1, p_nota: notaCeros(lineas), p_lineas: lineas });
      bien++;
    } catch (e) { errores.push(`${c.codigo}: ${e.message}`); }
  }
  await accion(async () => { await recargar(); pintar(); });
  aviso(`Guardados: ${bien}.${errores.length ? ' No se guardó ' + errores.join(' · ') : ''}`);
}

function formConteo(c) {
  const escrito = $$(`.llenar[data-id="${c.id}"] [name=cantidad]`).map(x => x.value);
  // Los lotes del sistema salen fijos; los que se agregan se escriben
  const motivos = $$(`.llenar[data-id="${c.id}"] [name=motivo]`).map(x => x.value);
  const linea = (l, i) => `<div class="linea"><input name="lote" placeholder="${l ? 'Sin lote' : 'Lote nuevo'}" value="${esc(l?.lote)}"${l ? ' readonly' : ' required'}><input name="vence" type="date" title="Vence el lote" aria-label="Vence el lote" value="${esc(l?.vence)}"${l ? ' readonly' : ''}><select name="condicion">${opciones(CONDICIONES.map(x => [x, x]), 'Disponible')}</select><input name="cantidad" type="number" min="0" step="any" inputmode="decimal" placeholder="Cantidad" value="${esc(escrito[i ?? 0])}" required>${l ? '' : '<button type="button" class="quitar" title="Quitar este lote" aria-label="Quitar este lote">×</button>'}${l ? campoMotivo.replace('hidden', `value="${esc(motivos[i])}" hidden`) : ''}</div>`;
  const vuelta = c.estado === 'reconteo' ? 2 : 1;
  modal(`<h1>${esc(c.codigo)}</h1><p>${desc(c)}<br><span class="muted">${fecha(c.fecha)} · ${esc(CEDIS[c.cedi] || c.cedi)}${vuelta === 2 ? ' · Segundo conteo' : ''}</span></p>
    <form id="fc"><label>Una línea por lote (lote · fecha en que vence · condición · cantidad)</label><div id="lineas">${c.lotes?.length ? c.lotes.map(linea).join('') + linea(null, -1) : linea()}</div>
    <button type="button" class="btn sec" id="mas">+ Otro lote nuevo</button>
    <p class="muted">Si no hay existencia, escribe 0.</p>
    <label>Observación</label><textarea name="nota" rows="2"></textarea>
    <div class="info">Total contado: <b id="total">0</b></div>
    <button class="btn full">Guardar conteo</button></form>`);
  const leer = () => $$('#lineas .linea').map(l => {
    const v = n => l.querySelector(`[name=${n}]`).value.trim();
    const m = l.querySelector('[name=motivo]');
    return { lote: v('lote'), vence: v('vence'), condicion: v('condicion'), cantidad: v('cantidad') === '' ? null : Number(v('cantidad')), ...(m && !m.hidden && { motivo: m.value.trim() }) };
  });
  $('#mas').onclick = () => $('#lineas').insertAdjacentHTML('beforeend', linea(null, -1));
  ($('#fc').oninput = () => { $$('#lineas .linea').forEach(pedirMotivo); $('#total').textContent = num(leer().reduce((s, l) => s + (l.cantidad || 0), 0)); })();
  $('#lineas').onclick = e => { if (e.target.matches('.quitar') && $$('#lineas .linea').length > 1) { e.target.parentElement.remove(); $('#fc').oninput(); } };
  $('#fc').onsubmit = async e => {
    e.preventDefault();
    const falta = sinMotivo(e.target);
    if (falta) { falta.focus(); return aviso('Escribe el motivo de cada lote en 0.'); }
    const lineas = leer(), total = lineas.reduce((s, l) => s + l.cantidad, 0);
    if (!confirm(`Vas a guardar ${num(total)} unidades. Después no lo podrás cambiar.`)) return;
    if (await hacer('contar', { p_id: c.id, p_vuelta: vuelta, p_lineas: lineas, p_nota: [new FormData(e.target).get('nota'), notaCeros(lineas)].filter(Boolean).join(' · ') }, 'Conteo guardado.')) $('#modal').close();
  };
}

// ---------- Excel ----------
async function leerLibro(archivo) { return XLSX.read(await archivo.arrayBuffer(), { type: 'array' }); }
const filasDe = (hoja, desde = 0) => XLSX.utils.sheet_to_json(hoja, { header: 1, range: desde, defval: '', raw: true });
function excel(filas, nombre, otras = {}) {
  const libro = XLSX.utils.book_new();
  Object.entries({ Datos: filas, ...otras }).forEach(([hoja, f]) => XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(f), hoja));
  XLSX.writeFile(libro, nombre);
}
const limpiar = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
// Busca la fila de encabezados y devuelve los renglones como objetos
function tablaDe(hoja, requeridas) {
  const f = filasDe(hoja);
  const i = f.findIndex(r => requeridas.every(q => r.some(v => limpiar(v) === q)));
  if (i < 0) return null;
  const cab = f[i].map(limpiar);
  return f.slice(i + 1).map(r => Object.fromEntries(cab.map((c, j) => [c, r[j]])));
}
function aFecha(v) {
  if (typeof v !== 'number') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  const d = XLSX.SSF.parse_date_code(v);
  return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
}
async function subirCronograma(archivo) {
  await accion(async () => {
    const libro = await leerLibro(archivo);
    const m = libro.Sheets['MAESTRO SKU'], r = libro.Sheets['REGISTRO CONTEOS'];
    const maestro = m && tablaDe(m, ['codigo', 'descripcion']), registro = r && tablaDe(r, ['fecha', 'cedi', 'codigo']);
    if (!maestro || !registro) throw new Error('El archivo no tiene las hojas MAESTRO SKU y REGISTRO CONTEOS del cronograma.');
    const skus = maestro.filter(x => x.codigo !== '').map(x => ({ codigo: String(x.codigo).trim(), descripcion: String(x.descripcion).trim(), rot: String(x.rotacion || '').trim(), observacion: String(x.observacion || '').trim(), costo: Number(x['costo unitario (cop)']) || null }));
    const conocidos = new Set(skus.map(k => k.codigo)), agregados = [];
    // Códigos con conteos que faltan en el maestro: se toman del registro y quedan marcados
    registro.forEach(x => {
      const codigo = String(x.codigo).trim(), descripcion = String(x.descripcion || '').trim();
      if (!codigo || !descripcion || conocidos.has(codigo)) return;
      conocidos.add(codigo); agregados.push(codigo);
      skus.push({ codigo, descripcion, rot: String(x['rot.'] || '').trim(), observacion: 'No está en el maestro', costo: null });
    });
    const conteos = registro.filter(x => x.codigo !== '').map(x => ({ fecha: aFecha(x.fecha), cedi: String(x.cedi).trim(), codigo: String(x.codigo).trim() }));
    const malos = conteos.filter(c => !c.fecha || !CEDIS[c.cedi] || !conocidos.has(c.codigo));
    if (malos.length) throw new Error(`Hay ${malos.length} renglones con fecha, CEDI o código no válido (primero: ${malos[0].codigo}). No se cargó nada.`);
    const n = await Datos.rpc('importar_cronograma', { p_skus: skus, p_conteos: conteos });
    await recargar(); pintar();
    return { n, agregados };
  }, r => `Cronograma cargado: ${num(r.n)} conteos nuevos.${r.agregados.length ? ` No estaban en el maestro y se agregaron: ${r.agregados.join(', ')}.` : ''}`);
}
// Carga inicial: saldo por lote, ubicación y vencimiento
async function subirSaldo(archivo, cediElegido, diaElegido) {
  await accion(async () => {
    const libro = await leerLibro(archivo);
    const f = filasDe(libro.Sheets[libro.SheetNames[0]]);
    const COL = { cedi: /^cedi/, fecha: /^fecha( de conteo| conteo| programada)?$/, codigo: /^(codigo|sku|material|referencia|item)\b/, lote: /^lote/,
      ubicacion: /^(ubicacion|lugar|posicion)/, vence: /^(vence|vencimiento|fecha (de )?venc)/, cantidad: /^(saldo|cantidad|stock|existencia|disponible)/ };
    const i = f.findIndex(r => r.some(v => COL.codigo.test(limpiar(v))) && r.some(v => COL.cantidad.test(limpiar(v))));
    if (i < 0) throw new Error('No encuentro las columnas Código y Cantidad en la primera hoja.');
    const pos = Object.fromEntries(Object.entries(COL).map(([k, re]) => [k, f[i].findIndex(v => re.test(limpiar(v)))]));
    const texto = v => String(v ?? '').trim();
    const dia = (v, n) => {   // acepta fecha de Excel, aaaa-mm-dd o dd/mm/aaaa
      if (texto(v) === '') return '';
      const m = texto(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      const r = aFecha(m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v);
      if (!r) throw new Error(`Renglón ${n}: la fecha «${v}» no es válida. No se cargó nada.`);
      return r;
    };
    const grupos = new Map(), sinDestino = new Set();
    f.slice(i + 1).forEach((r, k) => {
      const n = i + k + 2, v = campo => pos[campo] < 0 ? '' : r[pos[campo]];
      const codigo = texto(v('codigo')), cantidad = v('cantidad');
      if (!codigo || texto(cantidad) === '') return;
      if (typeof cantidad !== 'number' || cantidad < 0) throw new Error(`Renglón ${n}: la cantidad de ${codigo} no es un número válido. No se cargó nada.`);
      const cedi = texto(v('cedi')).toUpperCase() || cediElegido;
      // Sin columna Fecha se usa el día elegido; con la celda vacía, el próximo conteo sin contar
      let fechaC = pos.fecha < 0 ? diaElegido : dia(v('fecha'), n);
      const del = D.conteos.filter(c => c.cedi === cedi && c.codigo === codigo);
      if (!fechaC) fechaC = (del.find(c => !hay(c.c1)) || del.find(c => !hay(c.c2) && c.estado === 'sin_saldo'))?.fecha;
      if (!del.some(c => c.fecha === fechaC)) return void sinDestino.add(`${codigo} (${cedi}${fechaC ? ' ' + fecha(fechaC) : ''})`);
      const llave = `${cedi}|${fechaC}`;
      if (!grupos.has(llave)) grupos.set(llave, new Map());
      const item = grupos.get(llave).get(codigo) || { codigo, saldo: 0, lotes: [] };
      item.saldo += cantidad;
      item.lotes.push({ lote: texto(v('lote')), ubicacion: texto(v('ubicacion')), vence: dia(v('vence'), n), cantidad });
      grupos.get(llave).set(codigo, item);
    });
    if (!grupos.size) throw new Error('Ningún renglón coincide con un conteo programado. No se cargó nada.');
    let total = 0;
    for (const [llave, items] of grupos) {
      const [cedi, f2] = llave.split('|');
      total += await Datos.rpc('cargar_saldos', { p_cedi: cedi, p_fecha: f2, p_saldos: [...items.values()] });
    }
    await recargar(); pintar();
    if (sinDestino.size) $('#res').innerHTML = `<div class="warn">Sin conteo programado (no se cargaron): ${[...sinDestino].map(esc).join(', ')}.</div>`;
    return total;
  }, n => `Carga lista: ${n} conteos con saldo.`);
}
function descargar(filas) {
  excel([['Fecha', 'CEDI', 'Ciudad', 'Código', 'Descripción', 'Rot.', 'Saldo sistema', 'Conteo 1', 'Reconteo', 'Físico final', 'Diferencia', 'Estado', 'Valor desviación', 'Causa raíz', 'Análisis', 'Plan de acción', 'Responsable', 'Fecha compromiso', 'Estado acción', 'Lotes', 'Calidad', 'Aprobado por'],
    ...filas.map(c => [c.fecha, c.cedi, CEDIS[c.cedi], c.codigo, sku.get(c.codigo)?.descripcion, rot(c), c.saldo ?? '', c.c1 ?? '', c.c2 ?? '', fisico(c) ?? '', dif(c) ?? '', ESTADOS[c.estado], dif(c) === null ? '' : dif(c) * (sku.get(c.codigo)?.costo || 0), c.causa, c.analisis, c.plan, c.responsable, c.compromiso, c.estado_accion,
      (c.c2_lineas || c.c1_lineas || []).map(l => `${l.lote || 's/lote'} ${l.vence || ''} ${l.condicion}: ${l.cantidad}${l.motivo ? ` (${l.motivo})` : ''}`).join(' | '), c.calidad_nota, c.aprobado_por])], `registro inventarios ${hoy()}.xlsx`, {
    'Por lote': [['Fecha', 'CEDI', 'Código', 'Descripción', 'Lote', 'Vence', 'Ubicación', 'Sistema', 'Conteo 1', 'Reconteo', 'Diferencia', 'Condición', 'Estado'],
      ...filas.filter(c => hay(c.c1) || c.lotes?.length).flatMap(c => porLote(c).map(r => [c.fecha, c.cedi, c.codigo, sku.get(c.codigo)?.descripcion, r.lote, r.vence, [...r.ubicaciones].join(', '),
        r.sistema ?? '', hay(c.c1) ? r.c1 ?? 0 : '', hay(c.c2) ? r.c2 ?? 0 : '', r.dif ?? '', [...r.condiciones].join(', '), ESTADOS[c.estado]]))] });
}

inicio();
