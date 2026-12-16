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

// /confirmarborrado <tanker>  -> borra de verdad.
// Prepara todo lo que hay que tocar; las llamadas a Graph y a las tablas van
// despues, en nodos aparte.
const ctx = $('Autorizar y enrutar').all()[0].json;
const tk = String(ctx.args || '').trim().replace(/[^0-9A-Za-z]/g, '');

if (!tk) {
  return [{ json: { chatId: ctx.chatId, ok: false,
    text: 'Se usa asi:\n<b>/confirmarborrado 50</b>\n\nEmpieza con /eliminatanker para ver que se borraria.' } }];
}

// /eliminatanker SI puede borrar uno ya descargado (devuelve los kg al
// silo), asi que aqui no se descarta: se prefiere el vivo y, si no hay,
// el mas reciente. Con [0] se cogia el mas viejo.
const _cands = $('Buscar tanker (borrar)').all().map(i => i.json)
  .filter(x => x && x.tanker_numero);
const t = _cands.filter(x => String(x.etapa) !== 'descargado')[0]
  || _cands.slice().sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))[0];
const parciales = $('Leer parciales (borrar)').all().map(i => i.json).filter(p => p && p.tanker_numero);
const silos = $input.all().map(i => i.json).filter(s => s && s.silo);

if (!t) {
  return [{ json: { chatId: ctx.chatId, ok: false,
    text: 'No encuentro ningun tanker <b>' + esc(tk) + '</b> registrado.' } }];
}

const filaReg = Number(t.fila_tracker) || 0;
const filaTrk = Number(t.sincronizado_s) || 0;
const bajado = parciales.reduce((a, p) => a + (Number(p.kg) || 0), 0);
const enSilo = String(t.etapa) === 'descargado' ? (Number(t.net_weight_kg) || 0) : bajado;

// Devolver al silo lo que este tanker habia metido. Si no se hace, quedan
// kilos fantasma ocupando cupo que ya no existe.
const s = silos.find(x => x.silo === t.silo);
let siloId = '', kgSilo = 0, nSilo = 0, tocaSilo = false;
if (s && enSilo > 0) {
  tocaSilo = true;
  siloId = s.id;
  kgSilo = Math.max(0, (Number(s.kg_actuales) || 0) - enSilo);
  const restaTanker = String(t.etapa) === 'descargado' ? 1 : 0;
  nSilo = Math.max(0, (Number(s.tankers_actuales) || 0) - restaTanker);
}

// Las filas del Excel se LIMPIAN, no se eliminan desplazando hacia arriba.
// Un delete con shift moveria todas las filas de abajo y dejaria desalineados
// los numeros de fila que otros tankers tienen guardados: el bot escribiria
// despues sobre el tanker equivocado. Una fila en blanco es fea; una fila
// desalineada corrompe datos en silencio.
return [{ json: {
  chatId: ctx.chatId, ok: true,
  tankerId: t.id,
  tanker_numero: t.tanker_numero,
  lot_number: t.lot_number,
  carpeta: t.carpeta || '',
  etapa: t.etapa,
  filaReg, rangoReg: filaReg ? ('A' + filaReg + ':Q' + filaReg) : '',
  filaTrk, rangoTrk: filaTrk ? ('A' + filaTrk + ':D' + filaTrk) : '',
  rangoTrk2: filaTrk ? ('F' + filaTrk + ':I' + filaTrk) : '',
  tieneCarpeta: Boolean(t.carpeta),
  nParciales: parciales.length,
  tocaSilo, siloId, kgSilo, nSilo, silo: t.silo || '', enSilo,
  ultimoMovimiento: new Date().toISOString(),
  texto: '<b>Tanker ' + esc(t.tanker_numero) + ' eliminado</b>\n\n' +
         '  Lote: ' + esc(t.lot_number) + '\n' +
         '  Estaba en etapa: ' + esc(t.etapa) + '\n\n' +
         'Se borro el registro, ' +
         (filaReg ? 'la fila ' + filaReg + ' del registro, ' : '') +
         (filaTrk ? 'la fila ' + filaTrk + ' del tracker, ' : '') +
         (t.carpeta ? 'la carpeta y las fotos' : 'sin carpeta que borrar') + '.' +
         (tocaSilo ? '\n\nSe devolvieron ' + kg(enSilo) + ' kg a ' + esc(t.silo) + '.' : '') +
         '\n\n<i>Las filas del Excel quedan en blanco, no se eliminan: desplazarlas ' +
         'desalinearia los otros tankers.</i>',
} }];
