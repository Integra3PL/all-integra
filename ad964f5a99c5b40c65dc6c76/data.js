// Catálogos de Servicios Complementarios. Todo lo editable vive aquí.
// Fuente de tarifas: «TARIFAS SOPORTE.xlsx» (hoja SOPORTE: tipo de servicio, ciudad, tarifa; hoja MK).
// CIUDADES = columna B de la hoja SOPORTE (sin repetidos).
const CIUDADES = [
  "BARRANQUILLA",
  "BOGOTA",
  "BUCARAMANGA",
  "CALI",
  "GIRARDOTA MEDELLIN",
  "SABANA BOGOTA",
  "FUNZA",
  "RIONEGRO CEJA"
];

// CLIENTES: hoja CECOS de «Manifiestos - Automatizacion.xlsx» (columna Cliente, sin repetidos)
const CLIENTES = [
  "GENERAL",
  "FRESENIUS KABI COLOMBIA SAS",
  "ENTIDAD PROMOTORA DE SALUD EPS FAMISANAR",
  "CLARO",
  "COLOMBIANA DE COMERCIO S.A.",
  "COOPIDROGAS",
  "HALLIBURTON LATIN AMERICAN S R L SUCURSAL COLOMBIA",
  "MUNICIPIO DE TUNJA",
  "FRESENIUS MEDICAL CARE SAS",
  "INTER RAPIDISIMO S.A",
  "FALABELLA.COM",
  "BANCO AV VILLAS",
  "OTROS",
  "INTEGRA CADENA DE SERVICIOS",
  "MANDALA FOODS S.A.S.",
  "LOGICNET SAS - LOGISTICA NACIONAL",
  "HUNTER DOUGLAS DE COLOMBIA S.A.S.",
  "RED POSTAL NACIONAL 472",
  "MINISO ZF COLOMBIA SAS",
  "MINISO COLOMBIA S.A.S.",
  "LEGRAND",
  "IMILE",
  "DAVITA COLOMBIA SAS",
  "DAVITA S.A.S.",
  "DISTRIBUIDORA COMTEK S.A.S.",
  "ORTOPEDICOS FUTURO COLOMBIA SAS",
  "CONGRUPO S.A.S",
  "DISPAPELES S.A.S.",
  "ANRUI GROUP SAS",
  "ARCOMEX CARGO SA.S.",
  "PRISMA ACRILICOS SAS",
  "IBEROMODA SAS",
  "TEXART S.A.S",
  "TENDENZA NOVA SAS",
  "ANDIMODA SAS",
  "MODA HOME S.A.S",
  "DH COLOMBIA SAS",
  "COMPAÑIA DE INVERSIONES TEXTILES DE MODA - TEXMODA S.A.S.",
  "GAMATECNICA INGENIERIA SAS",
  "OXIGASES BOGOTA SAS",
  "CENTURY SPORTS S A S",
  "DAGALCO SAS",
  "HC CARGO LOGISTICS SAS",
  "TIENDAS MEDICAS ESPECIALIZADAS SAS",
  "TMX CARGO S.A.S",
  "BOSS (CO) LOGISTICS TECHNOLOGY SAS",
  "KLN FREIGHT COLOMBIA S.A.S",
  "INVERSIONES Y COMERCIALIZACIONES VALLEXIM S.A.S",
  "ANRUI HEALTH GROUP S.A.S"
].sort((a, b) => a.localeCompare(b, 'es'));

const PROVEEDORES = ['MK', 'SOPORTE OPERATIVO'];

// CATALOGO: MK es general (cualquier ciudad y cliente); SOPORTE OPERATIVO depende de la ciudad.
const CATALOGO = [
  { prov: 'MK', ciudad: null, servicio: "SERVICIO DE AUXILIAR 8 HORAS", tarifa: 116500 },
  { prov: 'MK', ciudad: null, servicio: "SERVICIOS DE AUXILIAR VIAJERO", tarifa: 143000 },
  { prov: 'MK', ciudad: null, servicio: "SERVICIO DE AUXILIAR BODEGAS CON S. SOCIAL", tarifa: 143000 },
  { prov: 'MK', ciudad: null, servicio: "DIFERENCIAL RUTA VIAJERA EJE CAFETERO * CIUDAD", tarifa: 22500 },
  { prov: 'MK', ciudad: null, servicio: "SERVICIO DESCARGUE X CAJA", tarifa: 600 },
  { prov: 'MK', ciudad: null, servicio: "ALQUILER DE CARRETA SANTA MARTA, CARTAGENA Y VALLEDUPAR", tarifa: 40000 },
  { prov: 'MK', ciudad: null, servicio: "ALQUILER DE CARRETA MONTERIA Y SINCELEJO", tarifa: 30000 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BARRANQUILLA", servicio: "AUX BODEGA RUTA 8H DIA DOM/FEST", tarifa: 166100 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BOGOTA", servicio: "AUX BODEGA RUTA 8H DIA DOM/FEST", tarifa: 166100 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BUCARAMANGA", servicio: "AUX BODEGA RUTA 8H DIA DOM/FEST", tarifa: 166100 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "CALI", servicio: "AUX BODEGA RUTA 8H DIA DOM/FEST", tarifa: 166100 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "GIRARDOTA MEDELLIN", servicio: "AUX BODEGA RUTA 8H DIA DOM/FEST", tarifa: 166100 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "SABANA BOGOTA", servicio: "AUX BODEGA RUTA 8H DIA DOM/FEST", tarifa: 175000 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "FUNZA", servicio: "AUX BODEGA RUTA 8H DIA DOM/FEST", tarifa: 175000 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "SABANA BOGOTA", servicio: "AUXILIAR BODEGA 8 HORAS DIURNO- NOCTURNO", tarifa: 129000 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BARRANQUILLA", servicio: "AUXILIAR DIA 8H DIA O RUTA DISTRIBUCION", tarifa: 110700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BOGOTA", servicio: "AUXILIAR DIA 8H DIA O RUTA DISTRIBUCION", tarifa: 110700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BUCARAMANGA", servicio: "AUXILIAR DIA 8H DIA O RUTA DISTRIBUCION", tarifa: 110700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "CALI", servicio: "AUXILIAR DIA 8H DIA O RUTA DISTRIBUCION", tarifa: 110700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "GIRARDOTA MEDELLIN", servicio: "AUXILIAR DIA 8H DIA O RUTA DISTRIBUCION", tarifa: 110700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "SABANA BOGOTA", servicio: "AUXILIAR DIA 8H DIA O RUTA DISTRIBUCION", tarifa: 120700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "RIONEGRO CEJA", servicio: "AUXILIAR DIA 8H DIA O RUTA DISTRIBUCION", tarifa: 140700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BARRANQUILLA", servicio: "AUXILIAR NOCT O RUTA 8H NOC", tarifa: 145200 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BOGOTA", servicio: "AUXILIAR NOCT O RUTA 8H NOC", tarifa: 145200 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BUCARAMANGA", servicio: "AUXILIAR NOCT O RUTA 8H NOC", tarifa: 145200 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "CALI", servicio: "AUXILIAR NOCT O RUTA 8H NOC", tarifa: 145200 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "GIRARDOTA MEDELLIN", servicio: "AUXILIAR NOCT O RUTA 8H NOC", tarifa: 145200 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "FUNZA", servicio: "AUXILIAR NOCT O RUTA 8H NOC", tarifa: 155200 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BARRANQUILLA", servicio: "CARGUE O DESCARGUE TURBO NHR 1 CLIENTE", tarifa: 69500 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BOGOTA", servicio: "CARGUE O DESCARGUE TURBO NHR 1 CLIENTE", tarifa: 69500 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BUCARAMANGA", servicio: "CARGUE O DESCARGUE TURBO NHR 1 CLIENTE", tarifa: 69500 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "CALI", servicio: "CARGUE O DESCARGUE TURBO NHR 1 CLIENTE", tarifa: 69500 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "GIRARDOTA MEDELLIN", servicio: "CARGUE O DESCARGUE TURBO NHR 1 CLIENTE", tarifa: 69500 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "SABANA BOGOTA", servicio: "CARGUE O DESCARGUE TURBO NHR 1 CLIENTE", tarifa: 79500 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "RIONEGRO CEJA", servicio: "CARGUE O DESCARGUE TURBO NHR 1 CLIENTE", tarifa: 79500 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BARRANQUILLA", servicio: "CARGUE O DESCARGUE SENCILLO 1 CLIENTE", tarifa: 83700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BOGOTA", servicio: "CARGUE O DESCARGUE SENCILLO 1 CLIENTE", tarifa: 83700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BUCARAMANGA", servicio: "CARGUE O DESCARGUE SENCILLO 1 CLIENTE", tarifa: 83700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "CALI", servicio: "CARGUE O DESCARGUE SENCILLO 1 CLIENTE", tarifa: 83700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "GIRARDOTA MEDELLIN", servicio: "CARGUE O DESCARGUE SENCILLO 1 CLIENTE", tarifa: 83700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "SABANA BOGOTA", servicio: "CARGUE O DESCARGUE SENCILLO 1 CLIENTE", tarifa: 93700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "RIONEGRO CEJA", servicio: "CARGUE O DESCARGUE SENCILLO 1 CLIENTE", tarifa: 93700 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BARRANQUILLA", servicio: "CARGUE O DESCARGUE PATINETA 1 CLIENTE", tarifa: 98400 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BOGOTA", servicio: "CARGUE O DESCARGUE PATINETA 1 CLIENTE", tarifa: 98400 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BUCARAMANGA", servicio: "CARGUE O DESCARGUE PATINETA 1 CLIENTE", tarifa: 98400 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "CALI", servicio: "CARGUE O DESCARGUE PATINETA 1 CLIENTE", tarifa: 98400 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "GIRARDOTA MEDELLIN", servicio: "CARGUE O DESCARGUE PATINETA 1 CLIENTE", tarifa: 98400 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "SABANA BOGOTA", servicio: "CARGUE O DESCARGUE PATINETA 1 CLIENTE", tarifa: 108400 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "RIONEGRO CEJA", servicio: "CARGUE O DESCARGUE PATINETA 1 CLIENTE", tarifa: 108400 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BARRANQUILLA", servicio: "CARGUE O DESCARGUE TRACTOMULA 1 CLIENTE", tarifa: 104550 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BOGOTA", servicio: "CARGUE O DESCARGUE TRACTOMULA 1 CLIENTE", tarifa: 104550 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "BUCARAMANGA", servicio: "CARGUE O DESCARGUE TRACTOMULA 1 CLIENTE", tarifa: 104550 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "CALI", servicio: "CARGUE O DESCARGUE TRACTOMULA 1 CLIENTE", tarifa: 104550 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "GIRARDOTA MEDELLIN", servicio: "CARGUE O DESCARGUE TRACTOMULA 1 CLIENTE", tarifa: 104550 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "SABANA BOGOTA", servicio: "CARGUE O DESCARGUE TRACTOMULA 1 CLIENTE", tarifa: 114600 },
  { prov: 'SOPORTE OPERATIVO', ciudad: "RIONEGRO CEJA", servicio: "CARGUE O DESCARGUE TRACTOMULA 1 CLIENTE", tarifa: 114600 }
];

// Servicios que corresponden a (proveedor, ciudad)
// Tarifario de Soporte cargado por el Gerente (Compañía · Cliente · Tipo de servicio · Regional). Llega del servidor.
let TARIFARIO = [];
let GENERALES = [];   // servicios que cualquiera puede pedir; el Gerente les pone la tarifa
const llave = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const tarifarioDe = compania => TARIFARIO.filter(t => llave(t.compania) === llave(compania));
const usaTarifario = (prov, compania) => prov === 'SOPORTE OPERATIVO' && tarifarioDe(compania).length > 0;
// Clientes con tarifa propia en esa compañía (DH COLOMBIA, PRIMAVERA…)
const clientesTarifa = compania => [...new Set(tarifarioDe(compania).map(t => t.cliente))].sort();
const palabras = v => ' ' + llave(v).replace(/[^A-Z0-9]+/g, ' ').trim() + ' ';
// Nombre del tarifario que corresponde a un cliente: «DH COLOMBIA SAS» es «DH COLOMBIA»
function aliasTarifa(compania, cliente) {
  const propios = clientesTarifa(compania);
  return propios.find(c => llave(c) === llave(cliente))
    || propios.find(c => llave(c) !== llave(compania) && palabras(cliente).includes(palabras(c))) || cliente;
}
// Si el cliente tiene tarifa propia ve SOLO la suya; si no, la general de la compañía
function filasCliente(compania, cliente) {
  const todas = tarifarioDe(compania), nombre = llave(aliasTarifa(compania, cliente));
  const fijas = todas.filter(t => t.origen !== 'cotizada');
  const propias = fijas.filter(t => llave(t.cliente) === nombre);
  const base = propias.length ? propias : fijas.filter(t => llave(t.cliente) === llave(compania));
  const cotizadas = todas.filter(t => t.origen === 'cotizada' && llave(t.cliente) === nombre);   // se suman, no reemplazan
  return [...base.filter(b => !cotizadas.some(c => c.servicio === b.servicio && c.regional === b.regional)), ...cotizadas];
}
const ciudadesPara = (prov, compania, cliente) => !usaTarifario(prov, compania) ? CIUDADES
  : [...new Set((GENERALES.length ? TARIFARIO : cliente ? filasCliente(compania, cliente) : tarifarioDe(compania)).map(t => t.regional))].sort();
// Clientes de Integra y Orion: los de siempre más los que vengan en el tarifario
const clientesTodos = () => [...new Set([...CLIENTES, ...TARIFARIO.filter(t => /^(INTEGRA|ORION)/.test(llave(t.compania))).map(t => t.cliente)])];
// Para la lista de «Nueva solicitud»: primero los del tarifario de la compañía y luego los demás, sin repetir
function gruposClientes(prov, compania) {
  const propios = prov === 'MK' ? [] : clientesTarifa(compania);
  if (!propios.length) return [['', CLIENTES]];
  const otros = CLIENTES.filter(c => aliasTarifa(compania, c) === c && !propios.some(p => llave(p) === llave(c)));
  return [['Con tarifa en el tarifario', propios], ['Otros clientes (tarifa general)', otros]];
}
// «OTRO»: el solicitante describe el servicio; el Gerente le pone la tarifa
function serviciosPara(prov, ciudad, compania, cliente) {
  const lista = serviciosBase(prov, ciudad, compania, cliente);
  if (prov !== 'SOPORTE OPERATIVO' || !ciudad) return lista;
  return [...lista, { prov, ciudad, servicio: 'OTRO', tarifa: null, porCotizar: true, clienteTarifa: aliasTarifa(compania, cliente || compania) }];
}
function serviciosBase(prov, ciudad, compania, cliente) {
  if (!prov || !ciudad) return [];
  if (usaTarifario(prov, compania)) {
    const propios = filasCliente(compania, cliente).filter(t => t.regional === ciudad)
      .map(t => ({ prov, ciudad, servicio: t.servicio, tarifa: Number(t.tarifa), clienteTarifa: t.cliente }));
    const faltan = GENERALES.filter(g => !propios.some(x => llave(x.servicio) === llave(g)))
      .map(g => ({ prov, ciudad, servicio: g, tarifa: null, porCotizar: true, clienteTarifa: aliasTarifa(compania, cliente || compania) }));
    return [...propios, ...faltan];
  }
  return CATALOGO.filter(s => s.prov === prov && (s.ciudad === null || s.ciudad === ciudad));
}

// Tipos de vehículo: se pide cuando la solicitud va con placa
const VEHICULOS = ['NHR', 'SENCILLO', 'TURBO', 'PATINETA', 'TRACTOMULA'];
const placaCompleta = s => s.vehiculo ? `${s.referencia} · ${s.vehiculo}` : (s.referencia || '');
