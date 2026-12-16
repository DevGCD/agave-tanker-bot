// Mensaje de fallo, a todo Blending. Sin URL de ejecucion a proposito: el aviso
// se lee en el celular.
const BLENDING_CHATS = ['100000001', '100000002'];

const wf = $json.workflow || {};
const ex = $json.execution || {};
const err = ex.error || {};
const nodo = ex.lastNodeExecuted || 'desconocido';
const mensaje = (err && err.message) || 'sin detalle';

function esc(t) {
  return String(t == null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const texto = '<b>Fallo en el bot de Agave</b>\n\n' +
  '  Workflow: ' + esc(wf.name || '') + '\n' +
  '  Nodo: ' + esc(nodo) + '\n' +
  '  Error: ' + esc(mensaje);

return BLENDING_CHATS.map(chatId => ({ json: { chatId, texto } }));
