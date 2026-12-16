// Cierra la captura de Calidad: prepara la escritura en el Excel y el resumen.
//
// El bot NO manda el correo a la Directora. Ese correo tiene que salir de una
// persona de Calidad, no del buzon de Admin: en el proceso real lo envia
// quien hizo el muestreo, y Director responde a esa cadena. Lo que el bot si hace es
// LEER esa respuesta (workflow 'Agave - Estatus Directora') y aplicar el estatus.
const SPEC = { pfund: { min: 36, max: 56 }, brix: { min: 74.1 } };

const p = $('Procesar paso').all()[0].json;
// Solo el tanker vivo. Escribir los parametros en la fila de un lote viejo
// corrompe tambien el tracker de Calidad, porque arrastra su fila_tracker.
const tankers = $input.all().map(i => i.json)
  .filter(t => t && t.tanker_numero && String(t.etapa) !== 'descargado');
const t = tankers.find(x => String(x.tanker_numero) === String(p.tanker_numero)) || tankers[0];
// F-17: la etapa solo avanza. Un /parametros sobre un tanker ya aprobado o
// asignado registra los parametros pero no lo devuelve a 'muestreado'.
const etapaFinal = ['recibido', 'muestreado'].includes(String(t && t.etapa))
  ? 'muestreado' : String((t && t.etapa) || 'muestreado');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function kg(n) { return Number(n || 0).toLocaleString('en-US'); }

if (!t) {
  return [{ json: { chatId: p.chatId, error: true,
    text: 'No encuentro el tanker ' + esc(p.tanker_numero) + ' para guardar los parametros.' } }];
}

const pfund = Number(p.pfund);
const brix = Number(p.brix);
const sensory = String(p.sensory || 'Good');
const iniciales = String(p.iniciales || '');

const fueraPfund = pfund < SPEC.pfund.min || pfund > SPEC.pfund.max;
const fueraBrix = brix < SPEC.brix.min;
const fueraSpec = fueraPfund || fueraBrix;

const avisos = [];
if (fueraPfund) avisos.push('Pfund ' + pfund + ' fuera de spec (' + SPEC.pfund.min + '-' + SPEC.pfund.max + ')');
if (fueraBrix) avisos.push('Brix ' + brix + ' por debajo del minimo (' + SPEC.brix.min + ')');

// Columnas J-M de la hoja Recepcion: Pfund | Brix | Sensory | Initials
const fila = Number(t.fila_tracker) || 0;
const rango = fila ? ('J' + fila + ':M' + fila) : '';
const fechaMuestreo = new Date().toISOString();

const resumen =
  '<b>Parametros registrados</b>\n\n' +
  '  Tanker: <b>' + esc(t.tanker_numero) + '</b>  lote ' + esc(t.lot_number) + '\n' +
  '  Pfund: <b>' + pfund + '</b>' + (fueraPfund ? '  [FUERA DE SPEC]' : '') + '\n' +
  '  Brix: <b>' + brix + '</b>' + (fueraBrix ? '  [FUERA DE SPEC]' : '') + '\n' +
  '  Moisture: ' + (100 - brix).toFixed(1) + '  <i>(calculado)</i>\n' +
  '  Sensory: ' + esc(sensory) + '\n' +
  '  Iniciales: ' + esc(iniciales) + '\n\n' +
  (fueraSpec ? '<b>Ojo: hay valores fuera de spec.</b>\n' + esc(avisos.join('\n')) + '\n\n' : '') +
  'Ya quedo en el tracker y en el registro.\n' +
  '<b>Falta que ustedes manden el correo a la Directora</b> para su aprobacion.\n' +
  'Cuando ella responda, el bot lo detecta solo y pone el Status.';

return [{ json: {
  chatId: p.chatId,
  error: false,
  tankerId: t.id,
  tanker_numero: t.tanker_numero,
  lot_number: t.lot_number,
  net_weight_kg: Number(t.net_weight_kg) || 0,
  pfund, brix, sensory, iniciales,
  fueraSpec,
  fila, rango,
  fechaMuestreo,
  excelBody: { values: [[pfund, brix, sensory, iniciales]] },
  resumen,
} }];
