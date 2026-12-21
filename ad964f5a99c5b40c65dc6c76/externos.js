// «Otros clientes»: servicios que Soporte Operativo presta a empresas distintas de Integra y Orion.
// Se cargan desde una plantilla, entran ya aceptados y siguen con personal, seguimiento, foto y cierre.
let externas = null;   // filas leídas del archivo, pendientes de cargar
const COLS_EXT = ['Empresa', 'Ciudad', 'Cliente', 'Tipo de servicio', 'N° de auxiliares', 'Fecha del servicio (AAAA-MM-DD)', 'Hora (HH:MM)', 'Tipo (PLACA o BODEGA)', 'Placa o bodega', 'Lugar de actividad', 'N° manifiesto (opcional)', 'Observaciones (opcional)'];

function plantillaExternos() {
  const ws = XLSX.utils.aoa_to_sheet([COLS_EXT]);
  ws['!cols'] = COLS_EXT.map(c => ({ wch: Math.max(18, c.length + 2) }));
  const ayuda = XLSX.utils.aoa_to_sheet([['Cómo llenar la plantilla'],
    ['Una fila por servicio en la hoja SERVICIOS. No cambies el orden de las columnas. Máximo 500 filas.'],
    ['Es solo para otros clientes: Integra y Orion se piden por el flujo normal.'],
    ['Todas las columnas son obligatorias, menos las marcadas como opcionales.'],
    ['Fecha: 2026-12-31 o 31/12/2026. Hora en 24 horas: 07:30, 15:00.']]);
  ayuda['!cols'] = [{ wch: 100 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'SERVICIOS');
  XLSX.utils.book_append_sheet(wb, ayuda, 'INSTRUCCIONES');
  XLSX.writeFile(wb, 'Plantilla otros clientes - Soporte Operativo.xlsx');
}

function validarExterna(f) {
  const e = [], t = (i, max) => String(f[i] ?? '').trim().slice(0, max);
  const compania = t(0, 80), ciudad = t(1, 80), cliente = t(2, 120), servicio = t(3, 160), lugar = t(9, 120);
  if (!compania) e.push('Falta la empresa'); else if (/^(INTEGRA|ORION)/.test(sinAcento(compania))) e.push('Integra y Orion van por el flujo normal');
  if (!ciudad) e.push('Falta la ciudad');
  if (!cliente) e.push('Falta el cliente');
  if (!servicio) e.push('Falta el tipo de servicio');
  const n = Number(f[4]); if (!(Number.isInteger(n) && n >= 1 && n <= 999)) e.push('N° de auxiliares debe ser un entero de 1 a 999');
  const fecha = aFecha(f[5]); if (!fecha) e.push('Fecha inválida (AAAA-MM-DD)');
  const hora = aHora(f[6]); if (!hora) e.push('Hora inválida (HH:MM)');
  const tipoRef = buscar(['PLACA', 'BODEGA'], f[7]); if (!tipoRef) e.push('Tipo debe ser PLACA o BODEGA');
  let ref = t(8, 60);
  if (tipoRef === 'PLACA') ref = ref.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!ref) e.push('Falta la placa o bodega');
  if (!lugar) e.push('Falta el lugar de actividad');
  return { e, v: { compania, ciudad, cliente, servicio, numAux: n, fechaServicio: fecha, horaServicio: hora, tipoRef, referencia: ref, lugar, manifiesto: t(10, 40), observaciones: t(11, 500) } };
}

const estadoExt = s => s.anulacion ? '<span class="pill off">Anulada</span>' : s.confirmacion ? '<span class="pill ok">Cerrada</span>'
  : !habilitada(s) ? `<span class="pill pend">${s.soporte.estado === 'CAMBIOS' ? 'Cambios propuestos' : 'En Soporte'}</span>`
  : `<span class="pill pend">${personalCompleto(s) ? 'Con personal' : 'Falta personal'}</span>`;

function vExt() {
  if (!esOpsSop()) { vista = 'nueva'; return vNueva(); }
  const lista = db.solicitudes.filter(s => s.externo);
  const puedeAnularExt = ['admin', 'sop_coord'].includes(sesionActual().rol);
  $('#main').innerHTML = `<div class="card" style="margin-bottom:14px"><h1>Otros clientes</h1>
    <p class="muted">Servicios que Soporte presta a empresas distintas de Integra y Orion, para manejo interno. Entran ya aceptados: sigue en «Asignar personal» y «Seguimiento», y ciérralos aquí.</p>
    <div class="bar" style="justify-content:flex-start;margin-top:12px"><button class="btn sec" id="e-plantilla">1. Descargar plantilla</button>
      <label style="margin:0">2. Subirla llena</label><input id="e-file" type="file" accept=".xlsx,.xls,.csv" style="max-width:340px"></div>
    <div id="e-res" style="margin-top:12px"></div></div>
    <div class="card"><div class="bar"><h2 style="margin:0;font-size:16px">Servicios cargados (${lista.length})</h2>
      <button class="btn sec" id="e-xls" ${lista.length ? '' : 'disabled'}>Descargar Excel</button></div>
    <div class="tw"><table><thead><tr><th>N.º</th><th>Estado</th><th>Empresa</th><th>Ciudad</th><th>Cliente</th><th>Tipo de servicio</th><th>Para cuándo</th><th class="num">Aux.</th><th>Placa / bodega</th><th>Lugar</th><th>Cierre</th><th>Acciones</th></tr></thead><tbody>
    ${lista.map(s => { const c = s.confirmacion; return `<tr class="${s.anulacion ? 'anul' : ''}"><td><b>${s.id}</b></td><td>${estadoExt(s)}</td><td>${esc(s.compania)}</td><td>${esc(s.ciudad)}</td><td>${esc(s.cliente)}</td><td>${esc(s.servicio)}</td><td>${esc(s.fechaServicio)} ${esc(s.horaServicio)}</td><td class="num">${s.numAux}</td><td>${esc(s.tipoRef)}: ${esc(s.referencia)}</td><td>${esc(s.lugar)}</td>
      <td>${s.anulacion ? esc(s.anulacion.motivo) : c ? `Llegaron <b>${c.llegaron}</b> de ${s.numAux}<br><span class="muted">${fechaHora(c.at)} · ${esc(c.usuarioNombre)}</span>${c.observaciones ? `<br>${esc(c.observaciones)}` : ''}${c.soporte ? `<br><button class="btn sec" data-sop="${s.id}">Ver soporte</button>` : ''}` : '—'}</td>
      <td>${!c && !s.anulacion && habilitada(s) ? `<button class="btn" data-cerrar="${s.id}">Cerrar</button> ` : ''}${puedeAnularExt && !s.anulacion ? `<button class="btn sec" data-anular="${s.id}">Anular</button> ` : ''}${puedeBorrar(s) ? `<button class="btn sec danger" data-borrar="${s.id}">Borrar</button>` : ''}</td></tr>`; }).join('')
      || '<tr><td colspan="12" class="muted">Aún no hay servicios de otros clientes.</td></tr>'}</tbody></table></div></div>`;
  $('#e-plantilla').onclick = plantillaExternos;
  $('#e-file').onchange = async ev => {
    const file = ev.target.files[0]; if (!file) return;
    const mal = m => { externas = null; pintarExternas(`<div class="warn">${m}</div>`); };
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const ws = wb.Sheets['SERVICIOS'] || wb.Sheets[wb.SheetNames[0]];
      const filas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
      if (sinAcento(filas[0]?.[0]) !== 'EMPRESA') return mal('El archivo no es la plantilla de otros clientes. Descárgala en el paso 1.');
      const datos = filas.slice(1).map((f, i) => ({ n: i + 2, f })).filter(x => x.f.slice(0, COLS_EXT.length).some(c => String(c).trim() !== ''));
      if (!datos.length) return mal('El archivo no tiene filas para cargar.');
      if (datos.length > 500) return mal('Máximo 500 filas por carga.');
      externas = datos.map(x => ({ n: x.n, ...validarExterna(x.f) }));
      pintarExternas();
    } catch (e) { mal('No se pudo leer el archivo. Usa la plantilla en formato .xlsx.'); }
  };
  document.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = () => ventanaCierre(b.dataset.cerrar));
  document.querySelectorAll('[data-sop]').forEach(b => b.onclick = () => verSoporte(b.dataset.sop));
  document.querySelectorAll('[data-anular]').forEach(b => b.onclick = () => accionAnular(b.dataset.anular));
  document.querySelectorAll('[data-borrar]').forEach(b => b.onclick = () => accionBorrar(b.dataset.borrar));
  $('#e-xls').onclick = () => descargar('Otros clientes', ['N.º', 'Estado', 'Empresa', 'Ciudad', 'Cliente', 'Tipo de servicio', 'N.º auxiliares', 'Fecha del servicio', 'Hora', 'Tipo', 'Placa / bodega', 'Lugar de actividad', 'N.º manifiesto', 'Observaciones', 'Personal asignado', 'Cantidad que llegó', 'Observaciones del cierre', 'Cerrada por', 'Fecha de cierre', 'Motivo anulación', 'Cargada por'],
    lista.map(s => { const c = s.confirmacion; return [s.id, s.anulacion ? 'ANULADA' : c ? 'CERRADA' : 'ABIERTA', s.compania, s.ciudad, s.cliente, s.servicio, s.numAux, s.fechaServicio, s.horaServicio, s.tipoRef, s.referencia, s.lugar, s.manifiesto, s.observaciones, (s.personal || []).map(p => p.nombre).join(', '), c?.llegaron, c?.observaciones, c?.usuarioNombre, c ? fechaHora(c.at) : '', s.anulacion?.motivo, s.usuarioNombre]; }));
  if (externas) pintarExternas();
}

function pintarExternas(aviso) {
  const res = $('#e-res'); if (!res) return;
  if (!externas) return res.innerHTML = aviso || '';
  const malas = externas.filter(x => x.e.length);
  res.innerHTML = `${malas.length ? `<div class="warn">${malas.length} fila(s) con errores. Corrígelas en el archivo y vuelve a subirlo: no se carga nada hasta que todas estén bien.</div>` : `<div class="info">${externas.length} fila(s) listas para cargar.</div>`}
    <div class="tw"><table><thead><tr><th>Fila</th><th>Revisión</th><th>Empresa</th><th>Ciudad</th><th>Cliente</th><th>Tipo de servicio</th><th class="num">Aux.</th><th>Fecha y hora</th><th>Lugar</th></tr></thead><tbody>
    ${externas.map(x => `<tr><td>${x.n}</td><td>${x.e.length ? `<span class="pill off">Error</span><br><span class="muted" style="color:var(--danger)">${x.e.map(esc).join('<br>')}</span>` : '<span class="pill ok">Bien</span>'}</td><td>${esc(x.v.compania)}</td><td>${esc(x.v.ciudad)}</td><td>${esc(x.v.cliente)}</td><td>${esc(x.v.servicio)}</td><td class="num">${esc(x.v.numAux)}</td><td>${esc(x.v.fechaServicio || '—')} ${esc(x.v.horaServicio || '')}</td><td>${esc(x.v.lugar)}</td></tr>`).join('')}</tbody></table></div>
    <button class="btn full" id="e-ok" ${malas.length ? 'disabled' : ''}>Cargar ${externas.length} servicio(s)</button>`;
  $('#e-ok').onclick = async () => {
    $('#e-ok').disabled = true;
    const n = externas.length, err = await cargarExternos(externas.map(x => x.v));
    if (err) { $('#e-ok').disabled = false; return toast(err); }
    externas = null; toast(n + ' servicio(s) cargados.'); pintarApp();
  };
}

function ventanaCierre(id) {
  const s = db.solicitudes.find(x => x.id === id); if (!s) return;
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<form class="card" style="width:100%;max-width:460px;margin:auto"><h1>Cerrar ${s.id}</h1>
    <p class="muted">${esc(s.compania)} · ${esc(s.cliente)} · ${esc(s.servicio)}</p>
    <label>Auxiliares que llegaron (de ${s.numAux}) *</label><input id="ce-n" type="number" min="0" max="${s.numAux}" step="1" inputmode="numeric" required>
    <label>Observaciones <span class="muted">(obligatorias si no llegaron todos)</span></label><textarea id="ce-o" rows="3" maxlength="500"></textarea>
    <label>Soporte <span class="muted">(opcional: foto o documento, máx. 5 MB)</span></label><input id="ce-f" type="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx">
    <div class="err" id="ce-err"></div>
    <div class="bar" style="margin-top:10px"><button type="button" class="btn sec" id="ce-x">Cancelar</button><button class="btn" id="ce-ok">Cerrar servicio</button></div></form>`;
  document.body.appendChild(m);
  m.querySelector('#ce-x').onclick = () => m.remove();
  m.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const b = m.querySelector('#ce-ok'); b.disabled = true;
    const err = await cerrarExterno(id, { llegaron: m.querySelector('#ce-n').value, observaciones: m.querySelector('#ce-o').value.trim(), archivo: m.querySelector('#ce-f').files[0] || null });
    if (err) { b.disabled = false; return m.querySelector('#ce-err').textContent = err; }
    m.remove(); toast(id + ' cerrado.'); pintarApp();
  };
}

// ---------- Carga masiva de personal operativo (se muestra en «Personal operativo») ----------
let nuevoPersonal = null;
const COLS_PER = ['Nombre completo', 'Cédula (será su usuario)', 'Celular', 'Clave inicial (mínimo 6)', 'Ciudad'];

function plantillaPersonal() {
  const ws = XLSX.utils.aoa_to_sheet([COLS_PER]);
  ws['!cols'] = COLS_PER.map(() => ({ wch: 30 }));
  const ayuda = XLSX.utils.aoa_to_sheet([['Cómo llenar la plantilla'],
    ['Una fila por persona en la hoja PERSONAL. No cambies el orden de las columnas. Máximo 200 filas. Todo es obligatorio.'],
    ['Ciudad: escribe la de la persona, cualquiera que sea. Después solo la puede cambiar el Gerente.'],
    ['Cada persona entra a la app con su cédula y la clave inicial; luego puede cambiarla.'],
    ['Este archivo lleva claves: bórralo cuando termines de cargarlo.']]);
  ayuda['!cols'] = [{ wch: 100 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'PERSONAL');
  XLSX.utils.book_append_sheet(wb, ayuda, 'INSTRUCCIONES');
  XLSX.writeFile(wb, 'Plantilla personal operativo.xlsx');
}

function validarPersona(f, vistas) {
  const e = [];
  const nombre = String(f[0] ?? '').replace(/\s+/g, ' ').trim();
  const cedula = String(f[1] ?? '').replace(/[^0-9A-Za-z]/g, '').toLowerCase();
  const celular = String(f[2] ?? '').replace(/\D/g, '');
  const clave = String(f[3] ?? '').trim();
  if (nombre.length < 3 || nombre.length > 120) e.push('Falta el nombre completo');
  if (cedula.length < 5 || cedula.length > 15) e.push('Cédula no válida');
  else if (vistas.has(cedula)) e.push('Cédula repetida en el archivo');
  else if (personalOperativo().some(u => u.cedula === cedula)) e.push('Ya existe una persona con esa cédula');
  if (celular.length < 7 || celular.length > 15) e.push('Celular no válido');
  if (clave.length < 6) e.push('La clave debe tener mínimo 6 caracteres');
  const ciudad = String(f[4] ?? '').replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 60);   // libre: no se compara con las ciudades de las órdenes
  if (!ciudad) e.push('Falta la ciudad (si tu plantilla no tiene esa columna, descárgala de nuevo)');
  vistas.add(cedula);
  return { e, v: { nombre, cedula, celular, clave, ciudad } };
}

function enlazarCargaPersonal() {
  $('#p-plantilla').onclick = plantillaPersonal;
  $('#p-file').onchange = async ev => {
    const file = ev.target.files[0]; if (!file) return;
    const mal = m => { nuevoPersonal = null; pintarPersonal(`<div class="warn">${m}</div>`); };
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const ws = wb.Sheets['PERSONAL'] || wb.Sheets[wb.SheetNames[0]];
      const filas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
      if (!sinAcento(filas[0]?.[0]).startsWith('NOMBRE')) return mal('El archivo no es la plantilla de personal. Descárgala en el paso 1.');
      const datos = filas.slice(1).map((f, i) => ({ n: i + 2, f })).filter(x => x.f.slice(0, 5).some(c => String(c).trim() !== ''));
      if (!datos.length) return mal('El archivo no tiene filas para cargar.');
      if (datos.length > 200) return mal('Máximo 200 personas por carga.');
      const vistas = new Set();
      nuevoPersonal = datos.map(x => ({ n: x.n, ...validarPersona(x.f, vistas) }));
      pintarPersonal();
    } catch (e) { mal('No se pudo leer el archivo. Usa la plantilla en formato .xlsx.'); }
  };
  if (nuevoPersonal) pintarPersonal();
}

function pintarPersonal(aviso) {
  const res = $('#p-res'); if (!res) return;
  if (!nuevoPersonal) return res.innerHTML = aviso || '';
  const malas = nuevoPersonal.filter(x => x.e.length);
  res.innerHTML = `${malas.length ? `<div class="warn">${malas.length} fila(s) con errores. Corrígelas y vuelve a subir el archivo: no se crea nadie hasta que todas estén bien.</div>` : `<div class="info">${nuevoPersonal.length} persona(s) listas para crear.</div>`}
    <div class="tw"><table><thead><tr><th>Fila</th><th>Revisión</th><th>Nombre</th><th>Cédula</th><th>Celular</th><th>Ciudad</th></tr></thead><tbody>
    ${nuevoPersonal.map(x => `<tr><td>${x.n}</td><td>${x.e.length ? `<span class="pill off">Error</span><br><span class="muted" style="color:var(--danger)">${x.e.map(esc).join('<br>')}</span>` : '<span class="pill ok">Bien</span>'}</td><td>${esc(x.v.nombre)}</td><td>${esc(x.v.cedula)}</td><td>${esc(x.v.celular)}</td><td>${esc(x.v.ciudad)}</td></tr>`).join('')}</tbody></table></div>
    <button class="btn full" id="p-ok" ${malas.length ? 'disabled' : ''}>Crear ${nuevoPersonal.length} persona(s)</button>`;
  $('#p-ok').onclick = async () => {
    $('#p-ok').disabled = true;
    const n = nuevoPersonal.length, err = await cargarPersonal(nuevoPersonal.map(x => x.v));
    if (err) { $('#p-ok').disabled = false; $('#p-res').insertAdjacentHTML('beforeend', `<div class="warn">No se creó nadie. ${esc(err)}</div>`); return toast(err); }
    nuevoPersonal = null; toast(n + ' persona(s) creadas.'); pintarApp();
  };
}
