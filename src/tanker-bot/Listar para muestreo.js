// Lista los tankers en etapa 'recibido' (esperando muestreo) y abre la
// conversacion guiada. Colapsa a UN item.
const ctx = $('Autorizar y enrutar').all()[0].json;
const tankers = $input.all().map(i => i.json).filter(t => t && t.tanker_numero);

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

if (!tankers.length) {
  return [{ json: { chatId: ctx.chatId, hay: false,
    text: 'No hay tankers esperando muestreo ahora mismo.' } }];
}

tankers.sort((a, b) => String(a.fecha_llegada || '').localeCompare(String(b.fecha_llegada || '')));

const lineas = tankers.map(t => {
  const f = String(t.fecha_llegada || '').slice(0, 10);
  return '  <b>' + esc(t.tanker_numero) + '</b>  lote ' + esc(t.lot_number) +
         '  (llego ' + esc(f) + ')';
});

const text =
  '<b>Tankers esperando muestreo</b>\n\n' + lineas.join('\n') +
  '\n\nToca el tanker que vas a capturar (o escribe su <b>numero</b>).';

// Botones: el callback_data es solo el numero, igual que si lo escribieran.
const botones = tankers.slice(0, 12).map(t => ({
  t: 'Tanker ' + t.tanker_numero + ' · lote ' + (t.lot_number || '') + ' · ' + String(t.fecha_llegada || '').slice(0, 10),
  d: String(t.tanker_numero),
}));

return [{ json: {
  chatId: ctx.chatId,
  hay: true,
  text,
  botones,
  fecha: new Date().toISOString(),
} }];
