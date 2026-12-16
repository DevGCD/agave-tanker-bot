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


// Confirma el /estatus leyendo el resultado real de cada escritura antes de
// dar nada por bueno. Si Graph fallo, el mensaje lo dice: la Data Table si
// quedo bien, pero el Excel no, y hay que saberlo.
const p = $('Procesar estatus').all()[0].json;
const exc = $('Escribir estatus manual Excel').all()[0].json || {};
const trk = $('Escribir estatus manual tracker').all()[0].json || {};

const excelOk = Boolean(exc.address);
const trackerOk = Boolean(trk.address);

let texto = '<b>Estatus aplicado a mano</b>\n\n' +
            '  Tanker: <b>' + esc(p.tanker_numero) + '</b>  lote ' + esc(p.lot_number) + '\n' +
            '  Estatus: <b>' + esc(p.label) + '</b>\n' +
            '  Etapa: ' + esc(p.etapa) + '\n' +
            '  Lo aplico: ' + esc(p.quien) + '\n\n';

texto += '  Tabla del bot: guardado\n';
texto += '  Registro Excel: ' + (excelOk ? 'fila ' + p.fila
                                : '<b>NO se pudo escribir</b>') + '\n';

if (!p.filaTracker) {
  texto += '  Tracker de Calidad: <b>sin fila</b>, hay que anotarlo a mano\n';
} else {
  texto += '  Tracker de Calidad: ' + (trackerOk ? 'fila ' + p.filaTracker
                                       : '<b>NO se pudo escribir</b>') + '\n';
}

if (!excelOk || (p.filaTracker && !trackerOk)) {
  texto += '\n<b>Revisa lo que fallo antes de seguir.</b> El estatus si quedo ' +
           'guardado en el bot, asi que /estado y /reporte lo reflejan bien.\n';
}

texto += p.aviso || '';

return [{ json: { chatId: p.chatId, texto } }];
