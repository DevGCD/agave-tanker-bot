// Con neverError:true el envio de correo a Calidad nunca tumba la ejecucion:
// si fallo, el resultado trae el error con forma de "exito" dentro. Aqui se
// comprueba el status y, si no salio, se avisa a Blending para que no quede
// invisible (antes hacia lo mismo revisando cada envio de Telegram).
const BLENDING_CHATS = ['100000001'];

const r = $input.all()[0].json;
if (r && r.status === 'sent') return [];

const texto = '<b>Aviso a Calidad: el correo NO salio</b>\n\n' +
  'Revisa el correo institucional (EWS) y avisa a Calidad por otra via.\n\n' +
  'Detalle: ' + JSON.stringify(r).slice(0, 300);

return BLENDING_CHATS.map(chatId => ({ json: { chatId, texto } }));
