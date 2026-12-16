// Avisa a Blending de que Calidad ya muestreo, para que sepan que toca esperar
// la respuesta de la Directora.
// Los avisos internos van a TODO Blending, no solo a Admin: su colaborador
// necesita poder seguir el proceso sin depender de que le reenvien nada.
const BLENDING_CHATS = ['100000001'];

const c = $('Preparar cierre muestreo').all()[0].json;

const texto = '<b>Calidad ya muestreo un tanker</b>\n\n' +
  '  Tanker: <b>' + c.tanker_numero + '</b>  lote ' + c.lot_number + '\n' +
  '  Pfund: ' + c.pfund + '   Brix: ' + c.brix + '\n' +
  (c.fueraSpec ? '  <b>Hay valores fuera de spec.</b>\n' : '') +
  '\nCalidad tiene que mandar el correo a la Directora. ' +
  'Cuando ella responda, el bot lo detecta solo y pone el Status.';

// Un item por destinatario: el nodo de Telegram manda un mensaje por item.
return BLENDING_CHATS.map(chatId => ({ json: { chatId, texto } }));
