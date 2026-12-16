// Rama del boton pulsado (va EN PARALELO al Switch y por encima, para que
// conteste antes de que corra el comando).
//  1. Hay que contestar el callback, o Telegram deja el boton con el reloj.
//  2. Se reescribe el mensaje que tenia los botones: se quitan (un segundo
//     toque no repite el comando) y queda escrito lo que se eligio.
// Si no vino de un boton, no sale nada y la rama termina aqui.
const j = $input.first().json;
if (!j.esBoton || !j.callbackId) return [];

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

let etiqueta = '';
for (const fila of j.tecladoMensaje || []) {
  for (const b of fila || []) {
    if (b && b.callback_data === j.texto) etiqueta = b.text;
  }
}

const original = String(j.textoMensaje || '').trim();
const text = (original ? esc(original) + '\n\n' : '') + '➡️ <b>' + esc(etiqueta || j.texto) + '</b>';

return [{ json: {
  callbackId: j.callbackId,
  chatId: j.chatId,
  messageId: j.messageId,
  text: text.slice(0, 4000),
  editar: !!j.messageId,
} }];
