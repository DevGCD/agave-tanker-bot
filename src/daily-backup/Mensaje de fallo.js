// Un unico mensaje, diga lo que diga el motivo del fallo. A todo Blending.
const BLENDING_CHATS = ['100000001', '100000002'];

const a = $('Armar backup').all()[0].json || {};
const motivo = a.ok
  ? 'la subida a OneDrive no dejo un archivo valido'
  : (a.motivo || 'sin detalle');

const texto = '<b>El respaldo de Agave FALLO</b>\n\n' +
  '  Motivo: ' + String(motivo) + '\n\n' +
  'No hay copia nueva de hoy. Revisa la ejecucion en n8n.';

return BLENDING_CHATS.map(chatId => ({ json: { chatId, texto } }));
