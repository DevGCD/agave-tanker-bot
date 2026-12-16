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


// /estatus <tanker> approved|hold|rejected
//
// Aplica a mano el estatus de la Directora. Existe porque la capa 3 solo puede
// aplicar lo que llega por correo dentro de su ventana: si la aprobacion llega
// ANTES de dar de alta el tanker, se marca procesada y se pierde (F-13), y si
// el lector se cae mas de 7 dias tampoco se recupera (F-04).
//
// Regla importante (F-17): NO hace retroceder la etapa. Un 'approved' sobre un
// tanker que ya esta asignado o descargado registra el estatus pero deja la
// etapa donde esta. Un hold o un rejected si mueven la etapa: son estados que
// bloquean y tienen que verse.
const ctx = $('Autorizar y enrutar').all()[0].json;
const partes = String(ctx.args || '').trim().split(/\s+/).filter(Boolean);
const tk = (partes[0] || '').replace(/[^0-9A-Za-z]/g, '');
const palabra = (partes[1] || '').toLowerCase().replace(/[^a-z]/g, '');

const MAPA = {
  approved: { etapa: 'aprobado', excel: 'APPROVED', label: 'aprobado' },
  aprobado: { etapa: 'aprobado', excel: 'APPROVED', label: 'aprobado' },
  hold: { etapa: 'on_hold', excel: 'ON HOLD', label: 'en espera (On Hold)' },
  onhold: { etapa: 'on_hold', excel: 'ON HOLD', label: 'en espera (On Hold)' },
  espera: { etapa: 'on_hold', excel: 'ON HOLD', label: 'en espera (On Hold)' },
  rejected: { etapa: 'rechazado', excel: 'REJECTED', label: 'rechazado' },
  rechazado: { etapa: 'rechazado', excel: 'REJECTED', label: 'rechazado' },
};

function error(texto) {
  return [{ json: { chatId: ctx.chatId, decision: 'error', text: texto } }];
}

const USO = 'Se usa asi:\n<b>/estatus 67 approved</b>\n\n' +
            'Los valores son <b>approved</b>, <b>hold</b> o <b>rejected</b>.\n\n' +
            '<i>Esto es para cuando la respuesta de la Directora no llego sola: ' +
            'normalmente el bot la aplica al leer su correo.</i>';

if (!tk || !palabra) return error(USO);

const m = MAPA[palabra];
if (!m) {
  return error('No entiendo <b>' + esc(partes[1] || '') + '</b>.\n\n' + USO);
}

const t = $input.all().map(i => i.json)
  .filter(x => x && x.tanker_numero && String(x.etapa) !== 'descargado')[0]
  || $input.all().map(i => i.json).filter(x => x && x.tanker_numero)
     .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))[0];

if (!t) return error('No encuentro el tanker <b>' + esc(tk) + '</b>.');

// La etapa solo avanza; nunca retrocede. 'on_hold' cuenta como antes de
// aprobar: un hold liberado despues por la Directora si pasa a aprobado
// (igual que en la capa 3 desde el 2026-11-19).
const ANTES_DE_APROBAR = ['recibido', 'muestreado', 'on_hold'];
const etapaActual = String(t.etapa || '');
const mueveEtapa = m.etapa !== 'aprobado' || ANTES_DE_APROBAR.includes(etapaActual);
const etapaFinal = mueveEtapa ? m.etapa : etapaActual;

const fila = Number(t.fila_tracker) || 0;
const filaTracker = Number(t.sincronizado_s) || 0;
const ahora = new Date().toISOString();

let aviso = '';
if (!mueveEtapa) {
  aviso = '\n\n<i>El tanker ya iba por "' + esc(etapaActual) +
          '": se registro el estatus pero no se movio la etapa hacia atras.</i>';
} else if (m.etapa !== 'aprobado' && !ANTES_DE_APROBAR.includes(etapaActual)) {
  aviso = '\n\n<b>Ojo:</b> el tanker estaba en "' + esc(etapaActual) +
          '" y pasa a "' + esc(m.etapa) + '". Si ya tenia silo asignado, revisalo.';
}

return [{ json: {
  chatId: ctx.chatId, decision: 'aplicar',
  tankerId: t.id, tanker_numero: t.tanker_numero, lot_number: t.lot_number,
  etapa: etapaFinal, statusExcel: m.excel, fechaStatus: ahora,
  label: m.label, etapaActual, mueveEtapa,
  fila, rango: fila ? ('H' + fila + ':I' + fila) : '',
  excelBody: { values: [[m.excel, hoyUsa()]] },
  filaTracker,
  quien: ctx.nombre || '',
  aviso,
} }];
