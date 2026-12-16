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

// /parcial <tanker> [kg]
// Se empezo a descargar pero no se alcanzo a terminar: el tanker sigue
// asignado al mismo silo y con la MISMA fecha, y continua al dia siguiente.
// No hay que reprogramar nada.
const ctx = $('Autorizar y enrutar').all()[0].json;
const partes = String(ctx.args || '').trim().split(/\s+/).filter(Boolean);
const tk = (partes[0] || '').replace(/[^0-9A-Za-z]/g, '');
const kgTxt = (partes[1] || '').replace(/,/g, '');
const kgHoy = kgTxt ? Number(kgTxt) : null;

if (!tk || (kgTxt && !Number.isFinite(kgHoy))) {
  return [{ json: { chatId: ctx.chatId, decision: 'error',
    text: 'Se usa asi:\n<b>/parcial 67 12000</b>  (se descargaron 12,000 kg hoy)\n' +
          '<b>/parcial 67</b>  (solo marcar que quedo a medias)' } }];
}

const t = $('Buscar tanker (parcial)').all().map(i => i.json)
  .filter(x => x && x.tanker_numero && String(x.etapa) !== 'descargado')[0];
const silos = $('Leer silos (parcial)').all().map(i => i.json).filter(s => s && s.silo);
const previas = $input.all().map(i => i.json).filter(p => p && p.tanker_numero);

if (!t) {
  return [{ json: { chatId: ctx.chatId, decision: 'error',
    text: 'No encuentro ningun tanker <b>' + esc(tk) + '</b> pendiente de descargar.' } }];
}
if (t.etapa !== 'asignado') {
  return [{ json: { chatId: ctx.chatId, decision: 'error',
    text: 'El tanker <b>' + esc(tk) + '</b> no tiene silo asignado todavia (esta en ' +
          esc(t.etapa) + ').\n\nUsa /silo primero.' } }];
}

const total = Number(t.net_weight_kg) || 0;
const yaDescargado = previas.reduce((a, p) => a + (Number(p.kg) || 0), 0);
const restanteAntes = Math.max(0, total - yaDescargado);

if (kgHoy !== null && kgHoy > restanteAntes) {
  return [{ json: { chatId: ctx.chatId, decision: 'error',
    text: 'Ese tanker solo tiene <b>' + kg(restanteAntes) + ' kg</b> por descargar' +
          (yaDescargado ? ' (ya se bajaron ' + kg(yaDescargado) + ' kg antes)' : '') +
          ', no ' + kg(kgHoy) + '.' } }];
}

const s = silos.find(x => x.silo === t.silo);
const sumar = kgHoy || 0;
const restanteDespues = restanteAntes - sumar;

const kgSilo = (Number(s && s.kg_actuales) || 0) + sumar;
const capKg = Number(s && s.capacidad_kg) || 0;

return [{ json: {
  chatId: ctx.chatId, decision: 'parcial',
  tankerId: t.id, tanker_numero: t.tanker_numero, lot_number: t.lot_number,
  silo: t.silo, siloId: s ? s.id : '',
  kgHoy: sumar, yaDescargado: yaDescargado + sumar, restante: restanteDespues, total,
  kgSilo, capKg,
  ultimoMovimiento: new Date().toISOString(),
  fecha: hoyUsa(),
  // El silo solo se toca si se dijo cuanto entro.
  actualizaSilo: sumar > 0 && Boolean(s),
  text: '<b>Descarga parcial registrada</b>\n\n' +
        '  Tanker: <b>' + esc(t.tanker_numero) + '</b>  lote ' + esc(t.lot_number) + '\n' +
        '  Silo: ' + esc(t.silo) + '\n' +
        (sumar ? '  Hoy entraron: <b>' + kg(sumar) + ' kg</b>\n' : '  <i>No dijiste cuantos kg entraron.</i>\n') +
        '  Descargado en total: ' + kg(yaDescargado + sumar) + ' / ' + kg(total) + ' kg\n' +
        '  <b>Queda por bajar: ' + kg(restanteDespues) + ' kg</b>\n\n' +
        'El tanker sigue asignado a ' + esc(t.silo) + ' con la fecha ' + fmtFecha(t.fecha_descarga) +
        '. No hace falta reprogramar.\n' +
        'Cuando termine, usa <b>/descargado ' + esc(t.tanker_numero) + '</b>.' } }];
