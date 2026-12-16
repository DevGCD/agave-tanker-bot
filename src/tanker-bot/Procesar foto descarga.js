// ---- configuracion de envios ----
// MODO_PRUEBA en true => todo correo va solo a Admin, sin CC y con [PRUEBA]
// en el asunto. En false sale a los destinatarios reales de abajo.
const MODO_PRUEBA = false;
const ADMIN_MAIL = 'admin@example.com';
const ADMIN_CHAT = '100000001';

// Silo asignado y reprogramaciones
const WAREHOUSE = [
  'warehouse1@example.com',
  'warehouse2@example.com',
  'warehouse3@example.com',
];

// Documentacion incompleta y dano mecanico: transportistas y proveedor
const TRANSPORTISTA = [
  'contact2@supplier.example.com',
  'contact3@supplier.example.com',
  'contact14@supplier.example.com',
  'manager@example.com',
];
const TRANSPORTISTA_CC = [
  'contact17@supplier.example.com',
  'contact12@supplier.example.com',
  'contact13@supplier.example.com',
  'contact10@supplier.example.com',
  'contact5@supplier.example.com',
  'contact4@supplier.example.com',
  'contact18@supplier.example.com',
  'contact6@supplier.example.com',
  'contact15@supplier.example.com',
  'contact11@supplier.example.com',
  'contact16@supplier.example.com',
  'contact7@supplier.example.com',
  'contact8@supplier.example.com',
  'contact9@supplier.example.com',
  'contact1@supplier.example.com',
  'contact.internal@example.com',
  'warehouse1@example.com',
];

// Reporte de silos y tankers
const JEFE = [
  'manager@example.com',
];

// Devuelve {to, cc} segun el modo, para no repetir el condicional en cada sitio.
function destinos(lista, cc) {
  if (MODO_PRUEBA) return { to: [ADMIN_MAIL], cc: [] };
  return { to: lista, cc: cc || [] };
}

// ---- utilidades compartidas de la capa 4 (se pegan al inicio de cada Code) ----
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
// Acepta "Silo 2", "silo2", "SILO 2" y "2".
function normSilo(t) {
  const m = String(t || '').toLowerCase().replace(/[^0-9a-z]/g, '').match(/^(?:silo)?([123])$/);
  return m ? ('Silo ' + m[1]) : null;
}
// Acepta 2026-09-02 y 09/02/2026. Devuelve {iso, usa} o null.
function parseFecha(t) {
  const s = String(t || '').trim();
  let a, m, d;
  let g = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (g) { a = +g[1]; m = +g[2]; d = +g[3]; }
  else {
    g = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (g) { m = +g[1]; d = +g[2]; a = +g[3]; }
  }
  if (!a || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return { iso: dt.toISOString().slice(0, 10), usa: pad2(m) + '/' + pad2(d) + '/' + a };
}
function pad2(n) { return String(n).padStart(2, '0'); }
// Cualquier fecha guardada (ISO) se muestra siempre como mm/dd/aaaa.
function fmtFecha(v) {
  const s = String(v || '').slice(0, 10);
  const g = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return g ? (g[2] + '/' + g[3] + '/' + g[1]) : s;
}
function hoyUsa() {
  const d = new Date();
  return pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + '/' + d.getFullYear();
}
function kg(n) { return Number(n || 0).toLocaleString('en-US'); }


// /fotonumero <tanker> y /fotovacio <tanker>, con la foto y el comando de pie
// de imagen. Un solo nodo para los dos: el tipo sale de ctx.comando.
//
// Nace del incidente de una descarga incompleta: la pipa salio de planta con
// un 15-20% del producto dentro porque nadie verifico el vaciado. El manometro
// marcaba cero por una fuga en la bomba del transportista.
//
// Las fotos van con comando de pie a proposito: una foto suelta chocaria con el
// enrutado de /nuevotanker y con la captura de Calidad.
const ctx = $('Autorizar y enrutar').all()[0].json;
const tipo = ctx.comando === '/fotovacio' ? 'vacio' : 'numero';
const comando = tipo === 'vacio' ? '/fotovacio' : '/fotonumero';
const tk = String(ctx.args || '').trim().split(/\s+/)[0].replace(/[^0-9A-Za-z]/g, '');

function error(texto) {
  return [{ json: { chatId: ctx.chatId, decision: 'error', text: texto } }];
}

if (!ctx.tieneFoto || !ctx.fileId) {
  return error('Ese comando va <b>con una foto</b>: adjunta la imagen y escribe ' +
               '<b>' + comando + ' ' + (tk || '67') + '</b> como pie de imagen.');
}

if (!tk) {
  return error('Manda la foto con <b>' + comando + ' 67</b> como pie de imagen.\n\n' +
               'Hacen falta las dos antes de cerrar la descarga:\n' +
               '  <b>/fotonumero</b> - el numero de la pipa\n' +
               '  <b>/fotovacio</b> - el tanque por dentro, vacio');
}

// El numero de pipa se reutiliza entre lotes: solo cuenta el que sigue vivo.
const t = $('Buscar tanker (foto desc)').all().map(i => i.json)
  .filter(x => x && x.tanker_numero && String(x.etapa) !== 'descargado')[0];

if (!t) {
  return error('No encuentro ningun tanker <b>' + esc(tk) + '</b> pendiente de descargar.');
}

// Lo que ya hubiera de este tanker, para no pisar la otra foto al guardar.
const previa = $input.all().map(i => i.json)
  .filter(v => v && String(v.tanker_numero) === String(t.tanker_numero) &&
               String(v.lot_number) === String(t.lot_number))[0] || {};

const d = new Date();
const mes = d.getFullYear() + '-' + pad2(d.getMonth() + 1);
const sello = '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) +
              '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
const nombre = 'Tanker' + t.tanker_numero + '_' + t.lot_number + '_' + sello +
               '_' + tipo + '.jpg';
const carpetaMes = 'Descargas/' + mes;
const ruta = carpetaMes + '/' + nombre;
const ahora = d.toISOString();
const quien = ctx.nombre || '';

// La fila se arma entera: el nodo de guardado escribe todas las columnas, asi
// que hay que arrastrar lo que ya estuviera o se borraria la otra foto.
const fila = {
  tanker_numero: String(t.tanker_numero),
  lot_number: String(t.lot_number || ''),
  silo: t.silo || previa.silo || '',
  chat_id: String(ctx.chatId),
  foto_numero: tipo === 'numero' ? ruta : (previa.foto_numero || ''),
  foto_vacio: tipo === 'vacio' ? ruta : (previa.foto_vacio || ''),
  fecha_numero: tipo === 'numero' ? ahora : (previa.fecha_numero || ''),
  fecha_vacio: tipo === 'vacio' ? ahora : (previa.fecha_vacio || ''),
  quien_numero: tipo === 'numero' ? quien : (previa.quien_numero || ''),
  quien_vacio: tipo === 'vacio' ? quien : (previa.quien_vacio || ''),
  carpeta_mes: carpetaMes,
  cerrado: previa.cerrado || '',
  quien_cerro: previa.quien_cerro || '',
  motivo_sin_foto: previa.motivo_sin_foto || '',
};

const faltaOtra = tipo === 'numero' ? !fila.foto_vacio : !fila.foto_numero;

return [{ json: Object.assign({
  chatId: ctx.chatId, decision: 'subir',
  fileId: ctx.fileId,
  tipo, mes, nombre, carpetaMes, ruta,
  reemplaza: Boolean(tipo === 'numero' ? previa.foto_numero : previa.foto_vacio),
  faltaOtra,
  otroComando: tipo === 'numero' ? '/fotovacio' : '/fotonumero',
  otroTexto: tipo === 'numero' ? 'la del tanque vacio' : 'la del numero de la pipa',
}, fila) }];
