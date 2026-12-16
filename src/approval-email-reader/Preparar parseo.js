// Arma el body para que Claude lea el correo de la Directora.
// Se hace en un Code node y no en una expresion porque el esquema del tool
// termina en '}}' y n8n lo leeria como el cierre de la expresion.
const m = $json;

const PROMPT = [
  'Este es un correo de la Directora de Calidad. PUEDE ser sobre uno o varios tankers de agave',
  'recibidos, o puede ser sobre cualquier otro tema.',
  '',
  'Los asuntos de los correos de tankers han tenido varias formas, y habra mas:',
  "  'Tanker Received 08/26/2026'  |  'Agave receiving - Tanker 50 - Lot 10002AA - OUT OF SPEC'",
  'No te guies por el asunto: mira si el contenido habla de tankers de agave muestreados.',
  'Si el correo NO va de eso, devuelve status unknown y la lista de tankers vacia.',
  '',
  'Arriba esta SU respuesta; mas abajo viene citado el correo original con una tabla de los tankers muestreados.',
  '',
  'Necesito dos cosas:',
  '',
  '1. EL ESTATUS que ella decide, leyendo SOLO su respuesta (la parte de arriba), no el correo citado:',
  "   - 'approved' si dice Approved, Active, 'please receive in active status', 'yes ... approved',",
  "     o aprueba aunque sea con matices (por ejemplo 'Yes but it is approved by the customer').",
  "     OJO: 'active' y 'approved' significan lo mismo aqui, los dos son aprobado.",
  "   - 'on_hold' si dice On Hold, hold, pending, o pide esperar.",
  "   - 'rejected' si dice Rejected, Reject, do not receive, o rechaza el producto.",
  "   - 'unknown' si su respuesta no dice nada claro sobre el estatus.",
  '',
  '2. LOS NUMEROS DE TANKER que cubre el correo, leyendo la tabla citada.',
  '   El numero puede venir de dos formas, y hay que aceptar las dos:',
  "   - en una columna llamada 'Tanker #' (por ejemplo 62, 65, 67)",
  "   - dentro de una columna 'Comment' con la forma 'Tank#51' o 'Tank #41'",
  '   Devuelve solo los digitos, por ejemplo "62". Un correo puede cubrir VARIOS tankers: devuelvelos todos.',
  '   No confundas el numero de tanker con el Lot no (que lleva letras, como 10002AA),',
  '   ni con el Pfund, el Brix, el Moisture ni las fechas.',
  '',
  'Si no puedes leer algo con seguridad, marca confianza baja. No inventes numeros de tanker.',
].join('\n');

const TOOL = {
  name: 'reportar_estatus',
  description: 'Reporta el estatus decidido por la Directora y los tankers que cubre el correo.',
  input_schema: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['approved', 'on_hold', 'rejected', 'unknown'],
                description: 'El estatus que decide la Directora en su respuesta' },
      status_texto: { type: 'string', description: 'La frase textual de la que sacaste el estatus' },
      tankers: { type: 'array', items: { type: 'string' },
                 description: 'Numeros de tanker que cubre el correo, solo digitos' },
      confianza: { type: 'string', enum: ['alta', 'baja'] },
      observaciones: { type: 'string', description: 'Nota breve si algo quedo dudoso. Vacio si todo claro.' },
    },
    required: ['status', 'status_texto', 'tankers', 'confianza', 'observaciones'],
  },
};

const contenido =
  'ASUNTO: ' + String(m.subject || '') + '\n' +
  'DE: ' + String(m.sender || '') + '\n' +
  'FECHA: ' + String(m.received || '') + '\n\n' +
  '--- CUERPO ---\n' + String(m.bodyText || '');

return [{ json: {
  messageId: m.messageId,
  sender: m.sender,
  subject: m.subject,
  received: m.received,
  body: {
    model: 'claude-opus-5',
    max_tokens: 2000,
    output_config: { effort: 'low' },
    tools: [TOOL],
    tool_choice: { type: 'tool', name: 'reportar_estatus' },
    messages: [{ role: 'user', content: [{ type: 'text', text: PROMPT + '\n\n' + contenido }] }],
  },
} }];
