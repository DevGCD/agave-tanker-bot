// Elige el correo mas antiguo de la Directora que todavia no se ha procesado.
// Se procesa UNO por corrida: el schedule vuelve a pasar enseguida y asi cada
// ejecucion es facil de leer cuando algo sale mal.
const resp = $('Leer correos Directora').all()[0].json || {};
const mensajes = (resp.body && resp.body.messages) || resp.messages || [];

const vistos = new Set(
  $input.all().map(i => i.json).filter(r => r && r.message_id).map(r => String(r.message_id))
);

const nuevos = mensajes
  .filter(m => m && m.messageId && !vistos.has(String(m.messageId)))
  .sort((a, b) => String(a.received || '').localeCompare(String(b.received || '')));

if (!nuevos.length) return [];   // nada nuevo: la corrida termina aqui, en silencio

const m = nuevos[0];
return [{ json: {
  messageId: m.messageId,
  sender: m.sender,
  subject: m.subject,
  received: m.received,
  bodyText: String(m.bodyText || '').slice(0, 6000),
  restantes: nuevos.length - 1,
} }];
