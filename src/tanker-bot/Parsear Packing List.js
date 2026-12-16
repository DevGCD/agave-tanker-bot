// Parsea la respuesta de Claude Vision y arma el mensaje de confirmacion.
const ctx = $('Preparar imagen').all()[0].json;
const chatId = ctx.chatId;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

let d = null;
try {
  const bloque = ($json.content || []).find(
    b => b.type === 'tool_use' && b.name === 'reportar_packing_list');
  if (bloque) d = bloque.input;
} catch (e) { /* cae al mensaje de "no pude leer" */ }

if (!d) {
  return [{ json: { chatId, ok: false,
    text: 'No pude leer el Packing List de esa foto.\n\nIntenta con mejor luz o mas cerca del recuadro de datos.' } }];
}

// El tracker guarda solo la parte de despues de la barra:
// 'XX000000/10001AA' -> '10001AA'
const lotCompleto = String(d.lot_number || '').trim();
const lotCorto = lotCompleto.includes('/')
  ? lotCompleto.split('/').pop().trim()
  : lotCompleto;

const tanker = String(d.no_pipa || '').replace(/[^0-9A-Za-z]/g, '').trim();
const kgTexto = String(d.net_weight_kg || '').replace(/[^0-9.]/g, '');
const kg = kgTexto ? Number(kgTexto) : NaN;

const faltan = [];
if (!lotCorto) faltan.push('Lot Number');
if (!tanker) faltan.push('No. PIPA');
if (!Number.isFinite(kg) || kg <= 0) faltan.push('Net Weight');

if (faltan.length) {
  return [{ json: { chatId, ok: false,
    text: 'Lei la foto pero no pude sacar: <b>' + esc(faltan.join(', ')) + '</b>\n\n' +
          'Lo que si lei:\n' +
          '  Lot Number: ' + esc(lotCompleto || '-') + '\n' +
          '  No. PIPA: ' + esc(tanker || '-') + '\n' +
          '  Net Weight: ' + esc(kgTexto || '-') + '\n\n' +
          'Manda otra foto del recuadro de datos.' } }];
}

const confianza = String(d.confianza || 'baja').toLowerCase();
const obs = String(d.observaciones || '').trim();
// ITEM CODE + Lot No es la pareja que se cruza con el Production Report de ERP
// (ERP Item + Lot #) para descontar el consumo del silo. No bloquea el registro:
// si no se lee, el descuento asume el codigo de los tankers de agave (ITEM001).
const itemCode = String(d.item_code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');

const text =
  '<b>Packing List leido</b>\n\n' +
  '  Tanker (No. PIPA): <b>' + esc(tanker) + '</b>\n' +
  '  Lot Number: <b>' + esc(lotCorto) + '</b>\n' +
  '  Net Weight: <b>' + esc(kg.toLocaleString('en-US')) + ' kg</b>\n' +
  '  Item Code: <b>' + esc(itemCode || '-') + '</b>\n\n' +
  '  <i>para cruzar consumos: ' + esc(itemCode || 'ITEM001 (no se leyo, se asume)') + ' + ' + esc(lotCorto) + '</i>\n' +
  '  <i>lote completo en el documento: ' + esc(lotCompleto) + '</i>\n' +
  '  <i>confianza de lectura: ' + esc(confianza) + '</i>' +
  (obs ? '\n  <i>nota: ' + esc(obs) + '</i>' : '') +
  '\n\n¿Registro el tanker con estos datos?\nResponde <b>si</b> o <b>no</b>.';

// El fileId viaja dentro del pendiente para poder volver a bajar la foto de
// Telegram al confirmar, sin tener que arrastrar el binario por el workflow.
const valorJson = JSON.stringify({
  tanker_numero: tanker,
  lot_number: lotCorto,
  lot_number_completo: lotCompleto,
  net_weight_kg: kg,
  item_code: itemCode,
  fileId: ctx.fileId,
});

return [{ json: {
  chatId, ok: true, text,
  tanker_numero: tanker,
  lot_number: lotCorto,
  net_weight_kg: kg,
  confianza,
  observaciones: obs,
  valorJson,
  fecha: new Date().toISOString(),
} }];
