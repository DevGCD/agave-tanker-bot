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

// /eliminatanker <tanker>  -> solo muestra lo que se borraria y pide confirmar.
// Nada se borra en este paso. Es una accion irreversible: hay que escribir el
// numero otra vez, para que no se dispare por un dedazo.
const ctx = $('Autorizar y enrutar').all()[0].json;
const tk = String(ctx.args || '').trim().replace(/[^0-9A-Za-z]/g, '');

if (!tk) {
  return [{ json: { chatId: ctx.chatId, ok: false,
    text: 'Se usa asi:\n<b>/eliminatanker 50</b>\n\nBorra el tanker de las tablas, de los dos Excel y su carpeta.' } }];
}

// /eliminatanker SI puede borrar uno ya descargado (devuelve los kg al
// silo), asi que aqui no se descarta: se prefiere el vivo y, si no hay,
// el mas reciente. Con [0] se cogia el mas viejo.
const _cands = $('Buscar tanker (eliminar)').all().map(i => i.json)
  .filter(x => x && x.tanker_numero);
const t = _cands.filter(x => String(x.etapa) !== 'descargado')[0]
  || _cands.slice().sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))[0];
const parciales = $input.all().map(i => i.json).filter(p => p && p.tanker_numero);

if (!t) {
  return [{ json: { chatId: ctx.chatId, ok: false,
    text: 'No encuentro ningun tanker <b>' + esc(tk) + '</b> registrado.' } }];
}

const filaReg = Number(t.fila_tracker) || 0;
const filaTrk = Number(t.sincronizado_s) || 0;
const bajado = parciales.reduce((a, p) => a + (Number(p.kg) || 0), 0);

// Cuanto producto de este tanker entro al silo, para poder devolverlo.
// Si ya se dio por descargado, entro el peso completo; si no, solo las tandas.
const enSilo = String(t.etapa) === 'descargado' ? (Number(t.net_weight_kg) || 0) : bajado;

const partes = [];
partes.push('  el registro del tanker en la tabla');
if (filaReg) partes.push('  la fila ' + filaReg + ' de Registro_Tankers_Agave');
if (filaTrk) partes.push('  la fila ' + filaTrk + ' del tracker de Calidad');
if (t.carpeta) partes.push('  la carpeta Tankers/' + esc(t.carpeta) + ' y sus fotos');
if (parciales.length) partes.push('  ' + parciales.length + ' registro(s) de descarga parcial');
if (enSilo > 0) partes.push('  ' + kg(enSilo) + ' kg que se devolverian a ' + esc(t.silo));

return [{ json: {
  chatId: ctx.chatId, ok: true,
  tanker_numero: t.tanker_numero,
  text: '<b>Vas a eliminar el tanker ' + esc(t.tanker_numero) + '</b>\n\n' +
        '  Lote: ' + esc(t.lot_number) + '\n' +
        '  Peso: ' + kg(t.net_weight_kg) + ' kg\n' +
        '  Etapa: ' + esc(t.etapa) + '\n\n' +
        '<b>Se borra:</b>\n' + partes.join('\n') + '\n\n' +
        'Esto no se puede deshacer.\n' +
        'Para confirmar toca el boton o escribe:\n<b>/confirmarborrado ' + esc(t.tanker_numero) + '</b>',
  botones: [
    { t: '🗑 Si, eliminar el tanker ' + t.tanker_numero, d: '/confirmarborrado ' + t.tanker_numero },
    { t: '❌ Cancelar', d: '/m cancelar' },
  ],
} }];
