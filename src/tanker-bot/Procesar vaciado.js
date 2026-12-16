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

// /vaciarsilo <silo> [kg]
//   sin kg  -> el silo queda a cero (produccion lo consumio entero)
//   con kg  -> resta esa cantidad
const ctx = $('Autorizar y enrutar').all()[0].json;
const partes = String(ctx.args || '').trim().split(/\s+/).filter(Boolean);

// El silo puede venir como "Silo 2" (dos palabras) y el kg al final.
let siloTxt = partes.join(''), kgTxt = '';
const ultimo = partes[partes.length - 1] || '';
if (partes.length >= 2 && /^[\d.,]+$/.test(ultimo) && normSilo(partes.slice(0, -1).join(''))) {
  siloTxt = partes.slice(0, -1).join('');
  kgTxt = ultimo;
}
const silo = normSilo(siloTxt);
const restar = kgTxt ? Number(kgTxt.replace(/,/g, '')) : null;

if (!silo || (kgTxt && !Number.isFinite(restar))) {
  return [{ json: { chatId: ctx.chatId, decision: 'error',
    text: 'Se usa asi:\n<b>/vaciarsilo "Silo 2"</b>  (lo deja en cero)\n' +
          '<b>/vaciarsilo "Silo 2" 40000</b>  (resta 40,000 kg)' } }];
}

const s = $input.all().map(i => i.json).filter(x => x && x.silo).find(x => x.silo === silo);
if (!s) {
  return [{ json: { chatId: ctx.chatId, decision: 'error', text: 'No conozco el silo ' + esc(silo) + '.' } }];
}

const kgAntes = Number(s.kg_actuales) || 0;
const nAntes = Number(s.tankers_actuales) || 0;

let kgDespues, nDespues, nota;
if (restar === null) {
  kgDespues = 0; nDespues = 0;
  nota = 'Vaciado completo.';
} else {
  kgDespues = Math.max(0, kgAntes - restar);
  // El conteo de tankers solo se puede recalcular con certeza cuando el silo
  // llega a cero; en un vaciado parcial se conserva y se avisa de ello.
  nDespues = kgDespues === 0 ? 0 : nAntes;
  nota = kgDespues === 0
    ? 'Se resto mas de lo que habia, asi que quedo en cero.'
    : 'Vaciado parcial: el conteo de tankers (' + nDespues + ') es aproximado hasta el proximo vaciado completo.';
}

return [{ json: {
  chatId: ctx.chatId, decision: 'vaciar',
  siloId: s.id, silo,
  kgDespues, nDespues,
  ultimoMovimiento: new Date().toISOString(),
  estadoSilo: 'disponible',
  text: '<b>' + esc(silo) + ' actualizado</b>\n\n' +
        '  Antes: ' + kg(kgAntes) + ' kg (' + nAntes + ' tankers)\n' +
        '  Ahora: <b>' + kg(kgDespues) + ' kg</b> (' + nDespues + ' tankers)\n' +
        '  Capacidad: ' + kg(s.capacidad_kg) + ' kg (' + s.capacidad_tankers + ')\n\n' +
        '<i>' + nota + '</i>' } }];
