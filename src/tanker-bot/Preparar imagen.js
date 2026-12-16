// Lee el binario de la foto, lo pasa a base64 y arma AQUI el body completo
// para la API de Anthropic.
//
// Por que el body se arma aca y no en una expresion del nodo HTTP:
// el JSON del tool termina en '}}', y el motor de expresiones de n8n lo lee
// como el cierre de '{{ ... }}'. Eso corta la expresion a la mitad y el nodo
// falla con "invalid syntax". Armandolo aca, el nodo HTTP solo necesita
// JSON.stringify($json.body), que no tiene llaves dobles.
//
// El binario NO se propaga aguas abajo a proposito: cuando toque subirlo a
// OneDrive se ramifica en paralelo desde 'Descargar Packing List', porque un
// nodo HTTP Request reemplaza el item y se llevaria el binario por delante.

const ctx = $('Autorizar y enrutar').all()[0].json;
const buffer = await this.helpers.getBinaryDataBuffer(0, 'data');

const PROMPT = [
  'Esta es la foto de un PACKING LIST de un tanker (pipa) de jarabe de agave que acaba de llegar a la planta.',
  'La foto puede estar rotada 90 grados; leela igual.',
  '',
  "Extrae EXACTAMENTE estos cuatro datos del recuadro 'Shipment Item':",
  "1. LOT NUMBER: la cadena completa tal como aparece, por ejemplo 'XX000000/10001AA'. Incluye la barra y las dos partes.",
  "2. No. PIPA: es el numero del tanker, normalmente de 2 o 3 digitos, por ejemplo '67'.",
  '   NO lo confundas con el Customer P.O, el ITEM CODE, el Pack List Number, ni con los numeros de sello (que empiezan por Z).',
  "3. Net Weight (kg): el peso NETO en kilogramos, por ejemplo '20,000'.",
  "   OJO: al lado hay un Gross Weight (kg) que es MAS GRANDE (por ejemplo '30,000'). Necesito el NETO, el menor de los dos.",
  "4. ITEM CODE: el codigo de producto que esta en la columna 'ITEM CODE', entre LOT NUMBER y la fecha, por ejemplo 'ITEM001'.",
  "   Es un codigo corto de digitos que suele terminar en letra. NO es el No. PIPA, ni el P.O (empieza por PO...), ni un sello (Z...).",
  '',
  'No inventes ni completes valores que no puedas leer con claridad: si un dato no se lee, devuelvelo como cadena vacia.',
  "Marca confianza 'baja' si alguno de los tres esta borroso, cortado o dudoso.",
].join('\n');

const TOOL = {
  name: 'reportar_packing_list',
  description: 'Reporta los datos extraidos del Packing List del tanker.',
  input_schema: {
    type: 'object',
    properties: {
      lot_number: { type: 'string', description: "LOT NUMBER completo tal cual, ej 'XX000000/10001AA'. Vacio si no se lee." },
      no_pipa: { type: 'string', description: "No. PIPA, solo el numero, ej '67'. Vacio si no se lee." },
      net_weight_kg: { type: 'string', description: "Net Weight en kg, solo digitos sin comas, ej '20000'. Vacio si no se lee." },
      item_code: { type: 'string', description: "ITEM CODE tal cual, ej 'ITEM001'. Vacio si no se lee." },
      confianza: { type: 'string', enum: ['alta', 'baja'], description: 'alta si los cuatro datos se leen con claridad' },
      observaciones: { type: 'string', description: 'Nota breve si algo es dudoso. Vacio si todo esta claro.' },
    },
    required: ['lot_number', 'no_pipa', 'net_weight_kg', 'item_code', 'confianza', 'observaciones'],
  },
};

const body = {
  model: 'claude-opus-5',
  max_tokens: 4000,
  output_config: { effort: 'low' },
  tools: [TOOL],
  tool_choice: { type: 'tool', name: 'reportar_packing_list' },
  messages: [{
    role: 'user',
    content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: buffer.toString('base64') } },
      { type: 'text', text: PROMPT },
    ],
  }],
};

return [{ json: { chatId: ctx.chatId, rol: ctx.rol, fileId: ctx.fileId, body } }];
