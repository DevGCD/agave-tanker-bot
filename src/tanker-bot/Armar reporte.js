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

// /reporte  -> correo al jefe con el estado de silos y tankers.
// "Unloaded" se parte en semana calendario (lunes-domingo): lo corrido de esta
// semana primero, la semana pasada completa despues. Los tankers en vuelo
// (parcial, programado, en proceso) salen siempre, sin importar la fecha.
// Destinatarios del reporte (Para): los 5 de la lista, tanto con /reporte como en el envio automatico.
const REPORTE_MAIL = ["warehouse1@example.com","planner1@example.com","warehouse2@example.com","manager@example.com","planner2@example.com"];

// Corrida programada (L-V 7:00 hora local): no pasa por Telegram, asi que 'Autorizar y enrutar' no se
// ejecuto y leerlo falla. En ese caso la confirmacion por Telegram va a Admin.
let ctx, auto = false;
try { ctx = $('Autorizar y enrutar').all()[0].json; }
catch (e) { ctx = { chatId: ADMIN_CHAT }; auto = true; }

// Los nodos de lectura de esta capa cuelgan en cadena (Leer silos (reporte) ->
// Leer tankers (reporte) -> Leer parciales (reporte)): cada uno se ejecuta una
// vez por item que reciba del anterior y repite sus filas completas esa misma
// cantidad de veces. Deduplicar por "id" (columna de sistema, unica por fila)
// es lo que corrige el conteo, sin depender de recablear la cadena.
function dedupe(lista) {
  const vistos = new Set();
  return lista.filter(r => {
    if (r.id == null || vistos.has(r.id)) return false;
    vistos.add(r.id);
    return true;
  });
}

const silos = dedupe($('Leer silos (reporte)').all().map(i => i.json).filter(s => s && s.silo));
const tankers = dedupe($('Leer tankers (reporte)').all().map(i => i.json).filter(t => t && t.tanker_numero));
// Las parciales se piden POR NOMBRE: el padre directo de este nodo ahora es 'Leer consumos (reporte)'.
const parciales = dedupe($('Leer parciales (reporte)').all().map(i => i.json).filter(p => p && p.tanker_numero));
// Bitacora de consumos (workflow 'Agave - Consumos Silos', fuente: Production Report de ERP).
let consumos = [];
try { consumos = dedupe($('Leer consumos (reporte)').all().map(i => i.json).filter(c => c && c.clave)); } catch (e) { consumos = []; }

// Semana calendario: lunes 00:00 como inicio.
function inicioSemana(ref) {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const dia = d.getDay(); // 0=domingo .. 6=sabado
  d.setDate(d.getDate() + (dia === 0 ? -6 : 1 - dia));
  return d;
}
function fmtFechaObj(d) {
  return pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + '/' + d.getFullYear();
}
const hoy = new Date();
const inicioActual = inicioSemana(hoy);
const inicioAnterior = new Date(inicioActual);
inicioAnterior.setDate(inicioActual.getDate() - 7);
const finAnterior = new Date(inicioActual);
finAnterior.setDate(inicioActual.getDate() - 1);

// email_kit.js — bloques HTML para correos de automatizaciones e informes (estilo "Production Report").
// Sin dependencias: funciona pegado dentro de un Code node de n8n, en Node, o en cualquier JS.
// Pensado para Outlook de ESCRITORIO (motor de Word): TODO con tablas de ancho fijo, fuente en cada celda,
// bgcolor ademas de background, paddings pequenos, barras con tablas anidadas. Nada de max-width, flex, grid,
// imagenes externas ni CSS en <style>.
//
// Uso (n8n Code node): copia este archivo arriba del nodo y termina con:
//   const k = makeKit({ lang: 'en' });
//   const html = k.page({ title:'Daily Report', subtitle:'Tuesday, October 27, 2026', amb:'prod', body: [ ... ] });
//   return [{ json: { to, subject: k.subject('Daily Report · 2026-10-27', 'prod'), bodyHtml: html } }];

function makeKit(opts) {
  opts = opts || {};
  const W = opts.width || 640;          // ancho total fijo del correo
  const FF = 'font-family:Arial,Helvetica,sans-serif;';

  // ---- paleta (NO cambiar valores: es la identidad de los correos) ----
  const C = {
    brand: '#1f4e78',      // azul: titulos, encabezados de tabla, borde del resumen
    text: '#212529', muted: '#6c757d', subtle: '#868e96', body2: '#495057',
    line: '#dee2e6', panel: '#f8f9fa', total: '#e9ecef', none: '#f1f3f5', dash: '#adb5bd',
    good:  { bg: '#d4edda', fg: '#1e6b34', bar: '#2e9e4f' },
    warn:  { bg: '#fff3cd', fg: '#7a5d00', bar: '#e0a800' },
    bad:   { bg: '#f8d7da', fg: '#8b1a28', bar: '#d9534f' },
    neutral: { bg: '#f1f3f5', fg: '#495057', bar: '#adb5bd' },
    test: '#c0392b'        // banner de entorno de pruebas
  };

  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const pct = x => x === null || x === undefined ? '—' : (x * 100).toFixed(1) + '%';       // 0.953 -> 95.3%
  const signed = n => n === null || n === undefined ? '' : (n > 0 ? '+' + n : String(n));
  const pp = x => x === null || x === undefined ? 'n/a' : (x > 0 ? '▲ +' : x < 0 ? '▼ ' : '= ') + x.toFixed(1) + ' pp';

  // Semaforo: ratio 0..1 (1 = 100 % de la meta). Umbrales por defecto 100 % / 90 %. Sin dato -> neutral.
  const hi = opts.good == null ? 1 : opts.good, mid = opts.warn == null ? 0.9 : opts.warn;
  const status = r => r === null || r === undefined || r === '' ? C.neutral : r >= hi ? C.good : r >= mid ? C.warn : C.bad;
  const deltaColor = d => d === null || d === undefined ? C.body2 : d > 0 ? C.good.fg : d < 0 ? C.bad.fg : C.body2;

  // ---- estilos de celda ----
  const TH = FF + 'padding:3px 6px;background:' + C.brand + ';color:#ffffff;font-size:11px;line-height:14px;text-align:right;border:1px solid ' + C.brand + ';';
  const TD = FF + 'padding:2px 6px;font-size:11px;line-height:14px;text-align:right;border:1px solid ' + C.line + ';';

  // Celda coloreada por estado (bgcolor + background: Outlook usa bgcolor)
  const cell = (st, content, o) => { o = o || {};
    return '<td' + (o.w ? ' width="' + o.w + '"' : '') + (o.colspan ? ' colspan="' + o.colspan + '"' : '') + ' bgcolor="' + st.bg + '" style="' + TD + 'background:' + st.bg + ';color:' + st.fg + ';' + (o.align ? 'text-align:' + o.align + ';' : '') + (o.extra || '') + '">' + content + '</td>'; };
  const td = (content, o) => { o = o || {};
    return '<td' + (o.w ? ' width="' + o.w + '"' : '') + (o.colspan ? ' colspan="' + o.colspan + '"' : '') + ' style="' + TD + (o.align ? 'text-align:' + o.align + ';' : '') + (o.extra || '') + '">' + content + '</td>'; };
  const th = (content, o) => { o = o || {};
    return '<th' + (o.w ? ' width="' + o.w + '"' : '') + ' style="' + TH + (o.align ? 'text-align:' + o.align + ';' : '') + '">' + content + '</th>'; };

  // ---- bloques ----
  // Banner rojo solo en pruebas
  const banner = amb => amb === 'prueba' ? '<div style="' + FF + 'background:' + C.test + ';color:#ffffff;font-size:11px;font-weight:bold;padding:4px 8px;margin-bottom:6px;">' + (opts.lang === 'es' ? 'ENTORNO DE PRUEBAS — no son datos de producción' : 'TEST ENVIRONMENT — not production data') + '</div>' : '';

  // Titulo (18 px azul negrita) + subtitulo gris (12 px)
  const header = (title, subtitle) => '<div style="' + FF + 'margin:0;font-size:18px;line-height:22px;font-weight:bold;color:' + C.brand + ';">' + esc(title) + '</div>' +
    '<div style="' + FF + 'margin:0 0 8px 0;font-size:12px;color:' + C.muted + ';">' + esc(subtitle || '') + '</div>';

  // Fila de KPIs: items = [{ label, value, st? (estado), fg? (color de texto) }]; 4 por fila recomendado (160 px c/u)
  const kpis = items => '<table width="' + W + '" cellspacing="0" cellpadding="0" style="width:' + W + 'px;border-collapse:collapse;margin-bottom:8px;"><tr>' +
    items.map(i => { const st = i.st || null; const bg = st ? st.bg : '#ffffff';
      return '<td width="' + Math.floor(W / items.length) + '" bgcolor="' + bg + '" style="' + FF + 'padding:5px 6px;border:1px solid ' + C.line + ';background:' + bg + ';text-align:center;">' +
        '<div style="' + FF + 'font-size:9px;line-height:11px;color:' + C.muted + ';text-transform:uppercase;margin:0;">' + esc(i.label) + '</div>' +
        '<div style="' + FF + 'font-size:16px;line-height:20px;font-weight:bold;margin:0;color:' + (i.fg || (st ? st.fg : C.text)) + ';">' + i.value + '</div></td>'; }).join('') + '</tr></table>';

  // Resumen en vinetas: caja gris con borde izquierdo azul (items = array de textos)
  const summary = items => '<table width="' + W + '" cellspacing="0" cellpadding="0" style="width:' + W + 'px;border-collapse:collapse;margin-bottom:10px;"><tr><td bgcolor="' + C.panel + '" style="' + FF + 'background:' + C.panel + ';border-left:3px solid ' + C.brand + ';padding:6px 10px;font-size:12px;line-height:17px;">' +
    '<ul style="margin:0;padding-left:16px;' + FF + '">' + items.map(i => '<li style="' + FF + 'font-size:12px;line-height:17px;margin:0 0 2px 0;">' + esc(i) + '</li>').join('') + '</ul></td></tr></table>';

  // Titulo de seccion (13 px) y de subseccion (14 px)
  const section = t => '<div style="' + FF + 'margin:8px 0 3px 0;font-size:13px;line-height:17px;font-weight:bold;color:' + C.brand + ';">' + esc(t) + '</div>';
  const subsection = t => '<div style="' + FF + 'margin:10px 0 3px 0;font-size:14px;line-height:18px;font-weight:bold;color:' + C.brand + ';">' + esc(t) + '</div>';
  const meta = t => '<div style="' + FF + 'font-size:11px;line-height:14px;color:' + C.body2 + ';margin:2px 0;">' + t + '</div>';   // t ya escapado / con <b>

  // Tabla generica: cols = [{ label, w, align }], rows = array de arrays de celdas YA armadas con td()/cell().
  // width: ancho de la tabla (640 ancho completo; 440 para detalle hora a hora). Los w de las columnas deben sumar ~width.
  const table = (cols, rows, o) => { o = o || {}; const tw = o.width || W;
    return '<table width="' + tw + '" cellspacing="0" cellpadding="0" style="width:' + tw + 'px;border-collapse:collapse;margin-bottom:' + (o.mb == null ? 8 : o.mb) + 'px;"><tr>' +
      cols.map(c => th(c.label, { w: c.w, align: c.align })).join('') + '</tr>' + rows.map(r => '<tr>' + r.join('') + '</tr>').join('') + '</table>'; };

  // Fila de pie "sin dato" (gris claro, ocupa todas las columnas)
  const noteRow = (text, ncols) => '<tr>' + td(esc(text), { colspan: ncols, align: 'left', extra: 'background:' + C.panel + ';color:' + C.subtle + ';' }).replace('<td', '<td bgcolor="' + C.panel + '"') + '</tr>';

  // Barras horizontales con tablas anidadas (sin imagenes). rows = [{ label, ratio (0..1.2+), text }]; full = ancho max de barra
  const bars = (rows, o) => { o = o || {}; const full = o.full || 320, scale = o.scale || 1.2;
    return '<table width="' + W + '" cellspacing="0" cellpadding="0" style="width:' + W + 'px;border-collapse:collapse;margin-bottom:8px;">' + rows.map(r => {
      const st = status(r.ratio), px = r.ratio == null ? 0 : Math.max(2, Math.min(Math.round(r.ratio / scale * full), full));
      return '<tr><td width="60" style="' + TD + 'text-align:left;border:none;font-weight:bold;white-space:nowrap;">' + esc(r.label) + '</td>' +
        '<td width="' + (full + 4) + '" style="' + TD + 'border:none;text-align:left;"><table cellspacing="0" cellpadding="0" style="border-collapse:collapse;"><tr><td width="' + px + '" height="12" bgcolor="' + st.bar + '" style="background:' + st.bar + ';font-size:1px;line-height:1px;">&nbsp;</td></tr></table></td>' +
        '<td style="' + TD + 'border:none;text-align:left;">' + r.text + '</td></tr>'; }).join('') + '</table>'; };

  // Lista de puntos pequena (11 px) para "problemas repetidos" etc.
  const bullets = items => '<ul style="margin:0 0 6px 0;padding-left:16px;' + FF + '">' + items.map(i => '<li style="' + FF + 'font-size:11px;line-height:15px;margin:0;">' + i + '</li>').join('') + '</ul>';

  // Pie: linea fina + texto gris 10 px (leyenda de colores incluida por defecto)
  const legendEn = 'Green ≥ ' + Math.round(hi * 100) + '% · amber ' + Math.round(mid * 100) + '–' + (Math.round(hi * 100) - 1) + '% · red &lt; ' + Math.round(mid * 100) + '% of target.';
  const legendEs = 'Verde ≥ ' + Math.round(hi * 100) + ' % · ámbar ' + Math.round(mid * 100) + '–' + (Math.round(hi * 100) - 1) + ' % · rojo &lt; ' + Math.round(mid * 100) + ' % de la meta.';
  const footer = text => '<div style="' + FF + 'margin-top:12px;padding-top:6px;border-top:1px solid ' + C.line + ';font-size:10px;line-height:13px;color:' + C.subtle + ';">' + text + (opts.legend === false ? '' : ' ' + (opts.lang === 'es' ? legendEs : legendEn)) + '</div>';

  // Envoltura: tabla de 640 px fija. body = array de strings (bloques)
  const page = p => '<table width="' + W + '" cellpadding="0" cellspacing="0" border="0" style="width:' + W + 'px;border-collapse:collapse;' + FF + '"><tr><td style="' + FF + 'color:' + C.text + ';font-size:12px;">' +
    banner(p.amb) + header(p.title, p.subtitle) + (p.body || []).join('') + footer(p.footer || (opts.lang === 'es' ? 'Generado automáticamente.' : 'Automatically generated.')) + '</td></tr></table>';

  const subject = (s, amb) => (amb === 'prueba' ? '[PRUEBA] ' : '') + s;

  return { W, C, FF, esc, pct, signed, pp, status, deltaColor, TH, TD, cell, td, th, banner, header, kpis, summary, section, subsection, meta, table, noteRow, bars, bullets, footer, page, subject };
}
// ---- estilo del correo: skill correo-informe-estilo (kit pegado arriba) ----
const K = makeKit({ lang: 'en', legend: false });
const AMB = MODO_PRUEBA ? 'prueba' : 'prod';
const MAIL_FF = 'font-family:Arial,Helvetica,sans-serif;';
const mailP = html => '<div style="' + MAIL_FF + 'font-size:12px;line-height:17px;margin:0 0 8px 0;color:#212529;">' + html + '</div>';
const mailNone = '<div style="' + MAIL_FF + 'font-size:11px;line-height:14px;margin:0 0 8px 0;color:#868e96;">None.</div>';
const mailSign = mailP('Regards,<br>Blending Department<br>Example Company');
const mailFooter = 'Sent automatically by the Agave receiving bot.';

function bajadoDe(tk) {
  return parciales.filter(p => String(p.tanker_numero) === String(tk))
                  .reduce((a, p) => a + (Number(p.kg) || 0), 0);
}

// ---------- clasificacion
function fechaDescarga(t) {
  return new Date(t.fecha_descarga || t.fecha_llegada || 0);
}
const descargadosEstaSemana = tankers.filter(t => String(t.etapa) === 'descargado' &&
  fechaDescarga(t).getTime() >= inicioActual.getTime());
const descargadosSemanaPasada = tankers.filter(t => String(t.etapa) === 'descargado' &&
  fechaDescarga(t).getTime() >= inicioAnterior.getTime() &&
  fechaDescarga(t).getTime() < inicioActual.getTime());
const asignados = tankers.filter(t => String(t.etapa) === 'asignado');
const enParcial = asignados.filter(t => bajadoDe(t.tanker_numero) > 0);
const sinEmpezar = asignados.filter(t => bajadoDe(t.tanker_numero) === 0);
const enProceso = tankers.filter(t =>
  ['recibido', 'muestreado', 'aprobado', 'on_hold'].includes(String(t.etapa)));

// ---------- consumo de silo (ERP). Las fechas de la bitacora son 'AAAA-MM-DD'.
const EPS_KG = 300; // mismo umbral que el workflow de consumos: por debajo, el tanker esta consumido
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const desdeActual = ymd(inicioActual), desdeAnterior = ymd(inicioAnterior);
const consumoReal = consumos.filter(c => (c.tipo === 'auto' || c.tipo === 'historico') && c.silo);
function agruparConsumo(lista) {
  const g = {};
  for (const c of lista) {
    const k = [c.fecha_consumo, c.silo, c.lot, c.tanker_numero, c.work_order].join('|');
    g[k] = g[k] || { fecha: c.fecha_consumo, silo: c.silo, lot: c.lot, tanker: c.tanker_numero, wo: c.work_order, kg: 0 };
    g[k].kg += Number(c.kg) || 0;
  }
  return Object.values(g).sort((a, b) => (a.fecha + a.silo).localeCompare(b.fecha + b.silo));
}
const consumoEstaSemana = agruparConsumo(consumoReal.filter(c => c.fecha_consumo >= desdeActual));
const consumoSemanaPasada = agruparConsumo(consumoReal.filter(c => c.fecha_consumo >= desdeAnterior && c.fecha_consumo < desdeActual));
const sumaKg = l => l.reduce((a, x) => a + x.kg, 0);
const ultimoConsumo = consumoReal.reduce((m, c) => c.fecha_consumo > m ? c.fecha_consumo : m, '');
function tablaConsumo(lista) {
  if (!lista.length) return mailNone;
  return K.table([
    { label: 'Date', w: 90, align: 'left' }, { label: 'Silo', w: 90 }, { label: 'Lot no', w: 120, align: 'left' },
    { label: 'Tanker', w: 100 }, { label: 'Work order', w: 120 }, { label: 'Consumed (kg)', w: 120 },
  ], lista.map(x => [
    K.td(K.esc(fmtFecha(x.fecha)), { align: 'left' }), K.td(K.esc(x.silo)), K.td(K.esc(x.lot), { align: 'left' }),
    K.td(K.esc(x.tanker || '-')), K.td(K.esc(x.wo || '-')), K.td(kg(x.kg), { extra: 'font-weight:bold;' }),
  ]));
}
// Lo que queda de cada tanker dentro de los silos, en orden de consumo (llegada).
const consumidoPor = {};
for (const c of consumos) if (c.tanker_id != null) consumidoPor[c.tanker_id] = (consumidoPor[c.tanker_id] || 0) + (Number(c.kg) || 0);
const enSilo = tankers
  .filter(t => String(t.etapa) === 'descargado' && t.silo)
  .map(t => ({ t, net: Number(t.net_weight_kg) || 0, usado: consumidoPor[t.id] || 0 }))
  .map(x => ({ ...x, queda: Math.max(0, x.net - x.usado) }))
  .filter(x => x.queda > EPS_KG)
  .sort((a, b) => String(a.t.silo).localeCompare(String(b.t.silo)) ||
                  String(a.t.fecha_llegada).localeCompare(String(b.t.fecha_llegada)) || a.t.id - b.t.id);
const tablaEnSilo = !consumos.length ? mailNone : !enSilo.length ? mailNone : K.table([
  { label: 'Silo', w: 90, align: 'left' }, { label: 'Tanker', w: 90 }, { label: 'Lot no', w: 120, align: 'left' },
  { label: 'Net weight (kg)', w: 110 }, { label: 'Consumed (kg)', w: 110 }, { label: 'Remaining (kg)', w: 120 },
], enSilo.map(x => [
  K.td(K.esc(x.t.silo), { align: 'left', extra: 'font-weight:bold;' }), K.td(K.esc(x.t.tanker_numero)),
  K.td(K.esc(x.t.lot_number), { align: 'left' }), K.td(kg(x.net)), K.td(kg(x.usado)),
  K.cell(x.usado > 0 ? K.C.warn : K.C.neutral, kg(x.queda)),
]));

const ETAPA_EN = {
  recibido: 'Received, pending sampling',
  muestreado: 'Sampled, pending approval',
  aprobado: 'Approved, pending silo',
  on_hold: 'ON HOLD',
};

// ---------- silos: ambar desde 90 % de ocupacion, rojo si esta lleno
const siloOrdenados = silos.slice().sort((a, b) => String(a.silo).localeCompare(String(b.silo)));
const filasSilo = siloOrdenados.map(s => {
  const dentro = Number(s.tankers_actuales) || 0;
  const kgD = Number(s.kg_actuales) || 0;
  const capN = Number(s.capacidad_tankers) || 0;
  const capKg = Number(s.capacidad_kg) || 0;
  // "Scheduled" = tankers asignados a ese silo que aun no terminan de descargar
  const comp = asignados.filter(t => t.silo === s.silo).length;
  const pctOcup = capKg ? Math.round((kgD / capKg) * 100) : 0;
  const st = pctOcup >= 100 ? K.C.bad : pctOcup >= 90 ? K.C.warn : K.C.neutral;
  return [
    K.td(K.esc(s.silo), { align: 'left', extra: 'font-weight:bold;' }),
    K.td(dentro + ' / ' + capN),
    K.td(kg(kgD) + ' / ' + kg(capKg)),
    K.cell(st, pctOcup + '%'),
    K.td(kg(Math.max(0, capKg - kgD))),
    K.td(String(comp)),
  ];
});

const totalDentro = silos.reduce((a, s) => a + (Number(s.tankers_actuales) || 0), 0);
const totalKg = silos.reduce((a, s) => a + (Number(s.kg_actuales) || 0), 0);

// ---------- tablas de tankers (640 px; las columnas suman siempre 640)
const ANCHOS = {
  base:    [100, 160, 140, 120, 120],
  parcial: [80, 120, 100, 80, 100, 80, 80],
  proceso: [80, 120, 100, 80, 100, 160],
};
function tablaTankers(lista, extra) {
  if (!lista.length) return mailNone;
  const w = ANCHOS[extra || 'base'];
  const cols = [
    { label: 'Tanker', w: w[0], align: 'left' },
    { label: 'Lot no', w: w[1], align: 'left' },
    { label: 'Net weight (kg)', w: w[2] },
    { label: 'Silo', w: w[3] },
    { label: 'Unload date', w: w[4] },
  ];
  if (extra === 'parcial') { cols.push({ label: 'Unloaded (kg)', w: w[5] }, { label: 'Remaining (kg)', w: w[6] }); }
  if (extra === 'proceso') { cols.push({ label: 'Stage', w: w[5], align: 'left' }); }
  const filas = lista.map(t => {
    const bajado = bajadoDe(t.tanker_numero);
    const total = Number(t.net_weight_kg) || 0;
    const f = [
      K.td(K.esc(t.tanker_numero), { align: 'left', extra: 'font-weight:bold;' }),
      K.td(K.esc(t.lot_number), { align: 'left' }),
      K.td(kg(total)),
      K.td(K.esc(t.silo || '-')),
      K.td(K.esc(fmtFecha(t.fecha_descarga) || '-')),
    ];
    if (extra === 'parcial') { f.push(K.td(kg(bajado)), K.td(kg(Math.max(0, total - bajado)))); }
    if (extra === 'proceso') {
      const etapaTxt = ETAPA_EN[t.etapa] || t.etapa;
      f.push(K.cell(t.etapa === 'on_hold' ? K.C.bad : K.C.neutral, K.esc(etapaTxt), { align: 'left' }));
    }
    return f;
  });
  return K.table(cols, filas);
}

const cuerpo = K.page({
  title: 'Agave Receiving and Unloading Report',
  subtitle: 'Status as of ' + hoyUsa() + ' · unloaded tankers are grouped by calendar week (Monday–Sunday); tankers in progress are shown regardless of date',
  amb: AMB,
  body: [
    mailP('Good day,'),
    K.kpis([
      { label: 'Tankers in silos', value: String(totalDentro) },
      { label: 'kg in silos', value: kg(totalKg) },
      { label: 'Unloaded this week', value: String(descargadosEstaSemana.length), st: descargadosEstaSemana.length ? K.C.good : K.C.neutral },
      { label: 'In process, no silo', value: String(enProceso.length), st: enProceso.length ? K.C.warn : K.C.neutral },
    ]),
    K.summary([
      descargadosEstaSemana.length + ' tanker(s) unloaded this week; ' + descargadosSemanaPasada.length + ' last week.',
      enParcial.length + ' partially unloaded and continuing; ' + sinEmpezar.length + ' scheduled, not started.',
      enProceso.length + ' in process without a silo yet' + (enProceso.some(t => t.etapa === 'on_hold') ? ' (at least one ON HOLD).' : '.'),
      kg(sumaKg(consumoEstaSemana)) + ' kg consumed from silos this week; ' + kg(sumaKg(consumoSemanaPasada)) + ' kg last week' +
        (ultimoConsumo ? ' (latest consumption in ERP: ' + fmtFecha(ultimoConsumo) + ').' : '.'),
    ]),
    K.section('Silo occupancy'),
    K.table([
      { label: 'Silo', w: 100, align: 'left' },
      { label: 'Tankers in', w: 100 },
      { label: 'kg in / capacity', w: 170 },
      { label: '% full', w: 80 },
      { label: 'kg available', w: 110 },
      { label: 'Scheduled', w: 80 },
    ], filasSilo),
    K.section('Silo consumption — This week (' + fmtFechaObj(inicioActual) + ' to today) — ' + kg(sumaKg(consumoEstaSemana)) + ' kg'),
    tablaConsumo(consumoEstaSemana),
    K.section('Silo consumption — Last week (' + fmtFechaObj(inicioAnterior) + ' to ' + fmtFechaObj(finAnterior) + ') — ' + kg(sumaKg(consumoSemanaPasada)) + ' kg'),
    tablaConsumo(consumoSemanaPasada),
    K.section('Agave in silos by tanker (consumption order: first in, first out) — ' + enSilo.length),
    tablaEnSilo,
    K.section('Unloaded — This week (' + fmtFechaObj(inicioActual) + ' to today) — ' + descargadosEstaSemana.length),
    tablaTankers(descargadosEstaSemana),
    K.section('Unloaded — Last week (' + fmtFechaObj(inicioAnterior) + ' to ' + fmtFechaObj(finAnterior) + ') — ' + descargadosSemanaPasada.length),
    tablaTankers(descargadosSemanaPasada),
    K.section('Partially unloaded, continuing — ' + enParcial.length),
    tablaTankers(enParcial, 'parcial'),
    K.section('Scheduled, not started — ' + sinEmpezar.length),
    tablaTankers(sinEmpezar),
    K.section('In process, no silo assigned yet — ' + enProceso.length),
    tablaTankers(enProceso, 'proceso'),
    mailP('We appreciate your kind cooperation.<br>Thank you.'),
    mailSign,
  ],
  footer: mailFooter + ' Silo % full: amber from 90 %, red when full. Silo consumption comes from the ERP Production Report (ERP item + lot no) and is assigned to tankers by arrival order.',
});

// ---------- resumen corto para Telegram
const lineasSilo = silos.map(s =>
  '  <b>' + esc(s.silo) + '</b>  ' + (Number(s.tankers_actuales) || 0) + '/' +
  (s.capacidad_tankers || 0) + ' tankers,  ' + kg(s.kg_actuales) + ' kg').join('\n');

const resumen =
  (auto ? '<b>Reporte automatico (L-V 7:00) enviado</b>\n\n' : '<b>Reporte enviado</b>\n\n') +
  '<b>Silos</b>\n' + lineasSilo + '\n' +
  '  total dentro: <b>' + totalDentro + ' tankers</b>, ' + kg(totalKg) + ' kg\n\n' +
  '<b>Tankers</b>\n' +
  '  descargados esta semana: <b>' + descargadosEstaSemana.length + '</b>\n' +
  '  descargados semana pasada: <b>' + descargadosSemanaPasada.length + '</b>\n' +
  '  en descarga parcial: <b>' + enParcial.length + '</b>\n' +
  '  programados sin empezar: <b>' + sinEmpezar.length + '</b>\n' +
  '  en proceso sin silo: <b>' + enProceso.length + '</b>\n\n' +
  '<b>Consumo de silos (ERP)</b>\n' +
  '  esta semana: <b>' + kg(sumaKg(consumoEstaSemana)) + ' kg</b>\n' +
  '  semana pasada: <b>' + kg(sumaKg(consumoSemanaPasada)) + ' kg</b>' +
  (ultimoConsumo ? '\n  ultimo consumo registrado: ' + fmtFecha(ultimoConsumo) : '');

return [{ json: {
  chatId: ctx.chatId,
  correo: {
    to: destinos(REPORTE_MAIL).to,
    cc: destinos(REPORTE_MAIL).cc,
    subject: (MODO_PRUEBA ? '[PRUEBA] ' : '') +
             'Agave receiving and unloading report - ' + hoyUsa(),
    bodyHtml: cuerpo,
  },
  text: resumen,
} }];
