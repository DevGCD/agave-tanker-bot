// ============================================================================
// CANDADO DE AUTORIZACION — UNICO lugar donde vive la lista de personas.
// Para sumar o quitar a alguien se edita SOLO este nodo, no cada regla del
// Switch (que es como estan otros proyectos, y por eso duele).
// ============================================================================
const BLENDING = ['100000001'];   // Admin + colaborador de Blending
const CALIDAD  = ['100000003', '100000004', '100000005'];   // Calidad (falta la 4a persona)

// BOTONES (2026-11-25): un boton pulsado llega como callback_query. Su
// callback_data ES un comando de texto ("/silo 74 Silo 2 2026-11-26", "/m silo",
// "74", "Good"), asi que se trata exactamente igual que si lo hubieran escrito:
// todas las ramas de siempre sirven sin tocarlas.
const out = [];
for (const item of $input.all()) {
  const cq = item.json.callback_query || null;
  const msg = cq ? (cq.message || {}) : (item.json.message || {});
  const chatId = String((msg.chat && msg.chat.id) || '');

  let rol = null;
  if (BLENDING.includes(chatId)) rol = 'blending';
  else if (CALIDAD.includes(chatId)) rol = 'calidad';
  // No autorizado: se descarta en silencio, sin responder nada.
  if (!rol) continue;

  const texto = String(cq ? (cq.data || '') : (msg.text || msg.caption || '')).trim();
  const m = texto.match(/^\/([a-zA-Z_]+)(?:@[\w_]+)?\s*([\s\S]*)$/);
  let comando = m ? ('/' + m[1].toLowerCase()) : '';
  const args = m ? m[2].trim() : '';

  // /start (primer contacto con el bot) abre el menu.
  if (comando === '/start') comando = '/menu';

  // Un "si" o un "no" sueltos valen como respuesta a una confirmacion
  // pendiente. Se normalizan a /si y /no para que el Switch los enrute igual
  // que cualquier otro comando.
  if (!comando) {
    const t = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    if (['si', 's', 'yes', 'ok', 'confirmo', 'correcto'].includes(t)) comando = '/si';
    else if (['no', 'n', 'cancelar', 'descartar'].includes(t)) comando = '/no';
  }
  const fotos = (!cq && Array.isArray(msg.photo)) ? msg.photo : [];

  // Una foto SIN pie que manda Blending = un Packing List nuevo. Antes caia en
  // "no tienes captura en curso"; ahora no hace falta escribir /nuevotanker.
  if (!comando && fotos.length && rol === 'blending') comando = '/nuevotanker';

  const from = cq ? (cq.from || {}) : (msg.from || {});
  out.push({ json: {
    rol,
    chatId,
    comando,
    args,
    texto,
    tieneFoto: fotos.length > 0,
    // Telegram manda varias resoluciones; la ultima es la mas grande.
    fileId: fotos.length ? fotos[fotos.length - 1].file_id : '',
    nombre: String(from.first_name || ''),
    messageId: msg.message_id,
    // Solo con boton: para contestar el callback y marcar en el mensaje lo elegido.
    esBoton: !!cq,
    callbackId: cq ? String(cq.id || '') : '',
    textoMensaje: cq ? String(msg.text || '') : '',
    tecladoMensaje: cq ? ((msg.reply_markup && msg.reply_markup.inline_keyboard) || []) : [],
  }});
}
return out;
