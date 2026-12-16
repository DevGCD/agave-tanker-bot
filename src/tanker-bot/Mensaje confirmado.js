// Mensaje final a quien registro el tanker. Colapsa a UN item.
const t = $('Validar duplicado').all()[0].json;
const subida = $('Subir foto a OneDrive').all()[0].json || {};
const excel = $('Escribir fila Excel').all()[0].json || {};
const filaInfo = $('Preparar fila Excel').all()[0].json || {};

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Si Graph devolvio el rango que escribio, la fila entro de verdad.
const excelOk = Boolean(excel.address || excel.values) && !filaInfo.error;
const motivoExcel = filaInfo.error ? filaInfo.motivo : 'NO se pudo escribir el Excel';

const texto =
  '<b>Tanker registrado</b>\n\n' +
  '  Tanker: <b>' + esc(t.tanker_numero) + '</b>\n' +
  '  Lote: <b>' + esc(t.lot_number) + '</b>\n' +
  '  Peso neto: ' + Number(t.net_weight_kg).toLocaleString('en-US') + ' kg\n' +
  '  Carpeta: Tankers/' + esc(t.carpeta) + '\n' +
  '  Packing List: ' + (subida.id ? 'guardado' : 'NO se pudo guardar') + '\n' +
  '  Registro: ' + (excelOk ? ('fila ' + filaInfo.fila + ' del Excel') : motivoExcel) + '\n\n' +
  'Ya avise a Calidad para el muestreo.';

return [{ json: { chatId: t.chatId, texto } }];
