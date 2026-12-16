// Entrada comun para mandar un mensaje con botones: { chatId, text, botones: [{t, d}] }.
// El nodo de Telegram de n8n solo acepta un teclado de tamano FIJO (un teclado
// armado con una expresion se ignora en silencio: probado 2026-11-25), asi que
// hay un nodo "Botones N" por cada cantidad y el Switch de abajo elige por n.
// Un boton por fila. callback_data de Telegram: maximo 64 bytes.
const MAX = 14;
function bytes(s) {
  let n = 0;
  for (const ch of String(s)) { const c = ch.codePointAt(0); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; }
  return n;
}
const j = $input.first().json;
const botones = (Array.isArray(j.botones) ? j.botones : [])
  .filter(b => b && b.t && b.d && bytes(b.d) <= 64)
  .slice(0, MAX)
  .map(b => ({ t: String(b.t).slice(0, 60), d: String(b.d) }));
return [{ json: { chatId: j.chatId, text: String(j.text || '').slice(0, 4000), botones, n: botones.length } }];
