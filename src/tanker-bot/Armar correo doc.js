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


// Toma la traduccion y arma el correo de documentacion incompleta.
const ctx = $('Procesar documentacion').all()[0].json;

let ingles = '';
try {
  const b = ($json.content || []).find(x => x.type === 'tool_use' && x.name === 'reportar_traduccion');
  if (b) ingles = String(b.input.ingles || '').trim();
} catch (e) { /* se cae al original */ }
// Si la traduccion falla, se manda lo que escribio el usuario: es peor no
// mandar el correo que mandarlo en espanol.
const detalleEn = ingles || ctx.detalleEs;

// Sin Packing List no hay lote ni peso que poner: decirlo explicitamente es
// mejor que mandar la tabla con huecos, que parece un descuido nuestro.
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

const _na = '<span style="font-size:12px;font-weight:normal;color:#868e96;">not available</span>';
const _kpisDoc = [
  { label: 'Tanker (No. PIPA)', value: K.esc(ctx.tanker_numero) },
  { label: 'Lot number', value: ctx.sinRegistro ? _na : K.esc(ctx.lot_number) },
  { label: 'Net weight', value: ctx.sinRegistro ? _na : kg(ctx.net_weight_kg) + ' kg' },
  { label: 'Arrival date', value: K.esc(ctx.fecha_llegada) },
];

const intro = ctx.sinRegistro
  ? mailP('We received the agave tanker listed below, but <b>no shipping documentation arrived with it</b> - including the Packing List.') +
    mailP('Without the Packing List we cannot confirm the lot number or the net weight, so the tanker cannot be entered into our receiving records.')
  : mailP('We received the agave tanker listed below, but the documentation is incomplete.');

const cuerpo = K.page({
  title: 'Missing documentation',
  subtitle: ctx.sinRegistro
    ? 'Tanker ' + ctx.tanker_numero + ' · no Packing List received'
    : 'Tanker ' + ctx.tanker_numero + ' · Lot ' + ctx.lot_number,
  amb: AMB,
  body: [
    mailP('Good day,'),
    intro,
    K.kpis(_kpisDoc),
    K.section('Documentation requested'),
    K.summary([detalleEn]),
    mailP('Please send it at your earliest convenience. We cannot complete the receiving process until we have it.'),
    mailP('We appreciate your kind cooperation.<br>Thank you.'),
    mailSign,
  ],
  footer: mailFooter,
});

const asunto = (MODO_PRUEBA ? '[PRUEBA] ' : '') +
  'Missing documentation - Agave tanker ' + ctx.tanker_numero +
  (ctx.sinRegistro ? ' - no Packing List received'
                   : ' - Lot ' + ctx.lot_number);

return [{ json: {
  chatId: ctx.chatId,
  sinRegistro: ctx.sinRegistro,
  tankerId: ctx.tankerId, tanker_numero: ctx.tanker_numero, lot_number: ctx.lot_number,
  detalleEs: ctx.detalleEs, detalleEn,
  rango: ctx.rango,
  excelBody: { values: [[detalleEn + ' (' + hoyUsa() + ')']] },
  correo: {
    to: destinos(TRANSPORTISTA, TRANSPORTISTA_CC).to,
    cc: destinos(TRANSPORTISTA, TRANSPORTISTA_CC).cc,
    subject: asunto,
    bodyHtml: cuerpo,
  },
} }];
