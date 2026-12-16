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


// Confirma el /documentacion leyendo el resultado real de cada paso.
// Existe como nodo aparte porque ahora hay dos caminos: con tanker registrado
// (se escribe el Excel y la tabla) y sin registrar (solo sale el correo).
const a = $('Armar correo doc').all()[0].json;

let correoOk = false;
try {
  correoOk = ($('Correo documentacion').all()[0].json || {}).status === 'sent';
} catch (e) { correoOk = false; }

// Si el tanker no estaba registrado, el nodo del Excel ni siquiera corrio:
// null significa "no aplicaba", que no es lo mismo que "fallo".
let excelOk = null;
if (!a.sinRegistro) {
  try {
    const r = $('Escribir doc en Excel').all()[0];
    excelOk = Boolean(r && r.json && r.json.address);
  } catch (e) { excelOk = false; }
}

let texto = '<b>Correo de documentacion enviado</b>\n\n' +
            '  Tanker: <b>' + esc(a.tanker_numero) + '</b>';
texto += a.sinRegistro ? '  <i>(sin registrar)</i>\n'
                       : '  lote ' + esc(a.lot_number) + '\n';
texto += '  Escribiste: ' + esc(a.detalleEs) + '\n' +
         '  Se envio como: <b>' + esc(a.detalleEn) + '</b>\n';

if (a.sinRegistro) {
  texto += '\nEse tanker <b>no esta en el registro</b>, asi que el correo salio ' +
           'pero no quedo anotado en ningun sitio.\n' +
           'Cuando llegue el Packing List, dalo de alta con <b>/nuevotanker</b>.';
} else {
  texto += '\nQueda anotado en el registro.';
}

if (!correoOk) {
  texto += '\n\n<b>OJO: el correo NO salio.</b> Revisalo y avisa tu por otra via.';
}
if (excelOk === false) {
  texto += '\n\n<b>OJO: no se pudo escribir el Excel.</b> La tabla si quedo bien.';
}

return [{ json: { chatId: a.chatId, texto } }];
