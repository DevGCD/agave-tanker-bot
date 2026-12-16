// Resumen para Telegram. Colapsa los N tankers de un correo en UN mensaje, y
// lo manda a todo Blending (no solo a Admin).
const BLENDING_CHATS = ['100000001'];

const items = $('Aplicar estatus').all().map(i => i.json);
const primero = items[0];

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function paraTodos(texto, silencioso) {
  return BLENDING_CHATS.map(chatId => ({ json: { silencioso: Boolean(silencioso), chatId, texto } }));
}

const ETIQUETA = {
  approved: 'APROBADO',
  on_hold: 'ON HOLD',
  rejected: 'RECHAZADO',
  unknown: 'NO RECONOCIDO',
};

// Siempre se devuelve algo: 'Marcar procesado' cuelga de aqui, y si no corriera
// el schedule releeria el mismo correo cada 10 minutos para siempre.
if (!primero || primero.silencioso) {
  // Correo de Director que no habla de tankers: se marca procesado y no se avisa.
  return paraTodos('', true);
}

if (!primero.ok) {
  return paraTodos(
    '<b>Correo de la Directora sin estatus claro</b>\n\n' +
    '  Asunto: ' + esc(primero.subject) + '\n' +
    '  Nota: ' + esc(primero.observaciones) + '\n\n' +
    'Revisalo y usa <b>/estatus &lt;tanker&gt; approved|hold|rejected</b> si hace falta.', false);
}

// AUDITORIA F-01: la capa 3 corre sola. Si el Excel no se escribio hay que
// decirlo aqui o no se entera nadie.
let avisoExcel = '';
if (!primero.simulacion && items.some(i => i.aplicado)) {
  const x = $('Escribir estatus en Excel').all()[0].json || {};
  if (!x.address) {
    avisoExcel = '\n\n<b>OJO: no se pudo escribir el Excel.</b> La tabla si quedo bien.';
  }
}

const lineas = items.map(i => {
  if (!i.aplicado) {
    return '  <b>' + esc(i.tanker_numero) + '</b>  -  ' + esc(i.motivo);
  }
  if (i.etapaSinCambio) {
    return '  <b>' + esc(i.tanker_numero) + '</b>  lote ' + esc(i.lot_number) +
           '  (ya estaba ' + esc(i.etapa) + ', no se movio)';
  }
  const ojo = (i.etapaAnterior === 'asignado' && i.etapa !== 'asignado')
    ? '  <b>OJO: tenia silo asignado, revisalo</b>' : '';
  return '  <b>' + esc(i.tanker_numero) + '</b>  lote ' + esc(i.lot_number) +
         '  (' + esc(i.etapaAnterior) + ' -> ' + esc(i.etapa) + ')' + ojo;
});

const cabecera = primero.simulacion
  ? '<b>[SIMULACION] Estatus leido de la Directora</b>\n<i>No se escribio nada todavia.</i>\n\n'
  : '<b>Estatus recibido de la Directora</b>\n\n';

return paraTodos(cabecera +
  '  Decision: <b>' + (ETIQUETA[primero.status] || primero.status) + '</b>\n' +
  '  Dijo: "' + esc(primero.statusTexto) + '"\n' +
  '  Confianza: ' + esc(primero.confianza) + '\n\n' +
  '<b>Tankers</b>\n' + lineas.join('\n') +
  (primero.observaciones ? '\n\n<i>' + esc(primero.observaciones) + '</i>' : '') +
  avisoExcel, false);
