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

// Estado de los tankers en vuelo. El detalle depende del rol:
// Blending ve todo; Calidad solo lo que le toca a ella.
// (esc, fmtFecha y kg vienen de la cabecera compartida)
const ctx = $('Autorizar y enrutar').all()[0].json;
const rows = $('Leer tankers (estado)').all().map(i => i.json).filter(t => t && t.tanker_numero);
const parciales = $('Leer parciales (estado)').all().map(i => i.json).filter(p => p && p.tanker_numero);

function dias(iso) {
  if (!iso) return null;
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return Number.isFinite(d) ? d : null;
}
function bajadoDe(tk) {
  return parciales.filter(p => String(p.tanker_numero) === String(tk))
                  .reduce((a, p) => a + (Number(p.kg) || 0), 0);
}

const ETIQUETA = {
  recibido:   'Esperando muestreo de Calidad',
  muestreado: 'Esperando respuesta de la Directora',
  aprobado:   'Aprobado, listo para asignar silo',
  on_hold:    'En espera (On Hold)',
  rechazado:  'Rechazado',
  asignado:   'Silo asignado, pendiente de descargar',
  descargado: 'Descargado',
};
const ORDEN = ['recibido', 'muestreado', 'aprobado', 'on_hold', 'asignado', 'rechazado'];

const esCalidad = ctx.rol === 'calidad';
const visibles = esCalidad
  ? rows.filter(t => ['recibido', 'muestreado'].includes(String(t.etapa)))
  : rows.filter(t => String(t.etapa) !== 'descargado');

if (!visibles.length) {
  return [{ json: { chatId: ctx.chatId,
    text: esCalidad
      ? 'No hay tankers pendientes de muestreo ni esperando aprobacion.'
      : 'No hay tankers en vuelo. Todo lo registrado esta descargado.' } }];
}

const bloques = [];
for (const etapa of ORDEN) {
  const grupo = visibles.filter(t => String(t.etapa) === etapa);
  if (!grupo.length) continue;
  grupo.sort((a, b) => String(a.fecha_llegada || '').localeCompare(String(b.fecha_llegada || '')));

  const lineas = grupo.map(t => {
    const d = dias(t.fecha_llegada);
    let l = '  <b>' + esc(t.tanker_numero) + '</b>  lote ' + esc(t.lot_number) +
            '  ' + kg(t.net_weight_kg) + ' kg';
    if (d !== null) l += '\n      llego ' + fmtFecha(t.fecha_llegada) +
                         ' (hace ' + d + (d === 1 ? ' dia' : ' dias') + ')';
    if (!esCalidad) {
      if (t.brix) l += '\n      Pfund ' + t.pfund + ' / Brix ' + t.brix + ' (' + esc(t.iniciales) + ')';
      if (t.silo) l += '\n      ' + esc(t.silo) + ', descarga ' + fmtFecha(t.fecha_descarga);
      const bajado = bajadoDe(t.tanker_numero);
      if (bajado > 0) {
        const falta = Math.max(0, (Number(t.net_weight_kg) || 0) - bajado);
        l += '\n      <b>descarga a medias:</b> bajados ' + kg(bajado) +
             ' kg, faltan ' + kg(falta) + ' kg';
      }
    }
    // Un tanker parado demasiado tiempo es el fallo silencioso tipico:
    // nadie se acuerda de el hasta que estorba.
    if (d !== null && d >= 3 && ['recibido', 'muestreado'].includes(etapa)) {
      l += '\n      <b>lleva ' + d + ' dias parado aqui</b>';
    }
    return l;
  });

  bloques.push('<b>' + (ETIQUETA[etapa] || etapa) + '</b>  (' + grupo.length + ')\n' + lineas.join('\n'));
}

const cerrados = rows.filter(t => String(t.etapa) === 'descargado').length;
const pie = esCalidad ? '' : '\n\n<i>' + cerrados + ' descargados en total.</i>';

return [{ json: { chatId: ctx.chatId,
  text: '<b>Estado de los tankers</b>\n\n' + bloques.join('\n\n') + pie } }];
