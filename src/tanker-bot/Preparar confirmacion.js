// Colapsa el resultado de la busqueda del pendiente a UN item y lo desempaqueta.
// Si no hay pendiente, lo marca para que el Switch lo mande al mensaje correcto.
const ctx = $('Autorizar y enrutar').all()[0].json;
const filas = $input.all().map(i => i.json).filter(f => f && f.valor);

if (!filas.length) {
  return [{ json: { chatId: ctx.chatId, estado: 'sin_pendiente', tanker_numero: '' } }];
}

// El mas reciente, por si quedo alguno viejo colgado.
filas.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
const f = filas[0];

let d = {};
try { d = JSON.parse(f.valor); } catch (e) { d = {}; }

if (!d.tanker_numero || !d.lot_number) {
  return [{ json: { chatId: ctx.chatId, estado: 'sin_pendiente', tanker_numero: '' } }];
}

return [{ json: {
  chatId: ctx.chatId,
  estado: 'pendiente_ok',
  tanker_numero: String(d.tanker_numero),
  lot_number: String(d.lot_number),
  lot_number_completo: String(d.lot_number_completo || ''),
  net_weight_kg: Number(d.net_weight_kg) || 0,
  item_code: String(d.item_code || ''),
  fileId: String(d.fileId || ''),
  confianza: String(f.confianza || ''),
  carpeta: String(d.lot_number) + '_' + String(d.tanker_numero),
} }];
