// Calcula en que fila de Registro_Tankers_Agave.xlsx toca escribir.
//
// NO se usa usedRange. El 2026-09-01 devolvio 'Recepcion!A1:Q1, rowCount 1'
// sobre una hoja que tenia datos en la fila 2, y el bot escribio encima. Da
// igual si el dato venia obsoleto o si la fila estaba vacia de verdad: si el
// mecanismo que protege contra sobrescribir puede mentir, no sirve.
//
// En su lugar se lee la columna B (Tanker) y se busca la ultima fila con
// contenido real. Es el mismo metodo que usa el tracker de Calidad.
const t = $('Validar duplicado').all()[0].json;
const resp = $json || {};
const valores = (resp.values || []).map(f => (f && f[0] != null ? String(f[0]).trim() : ''));

if (!valores.length) {
  return [{ json: {
    error: true,
    fila: 0,
    rango: '',
    body: { values: [[]] },
    motivo: 'no pude leer la columna Tanker del registro, no escribo para no pisar nada',
  } }];
}

let ultima = 0;
for (let i = 0; i < valores.length; i++) {
  if (valores[i]) ultima = i + 1;   // Graph devuelve las filas 0-indexadas
}

// La fila 1 es el encabezado. Si no hay ni encabezado, algo va mal.
if (ultima < 1) {
  return [{ json: {
    error: true,
    fila: 0,
    rango: '',
    body: { values: [[]] },
    motivo: 'el registro no tiene ni encabezado, no escribo',
  } }];
}

const fila = ultima + 1;

const d = new Date();
const p2 = n => String(n).padStart(2, '0');
const usa = p2(d.getMonth() + 1) + '/' + p2(d.getDate()) + '/' + d.getFullYear();

// Orden de las 17 columnas de la hoja 'Recepcion':
// Fecha llegada | Tanker | Lot no | Net Weight kg | Silo | Fecha descarga |
// Fecha descarga original | Status | Fecha status | Pfund | Brix | Sensory |
// Initials | Doc incompleta | Dano mecanico | Dano en descarga | Observaciones
const valoresFila = [[
  usa,                       // A  Fecha llegada
  t.tanker_numero,           // B  Tanker
  t.lot_number,              // C  Lot no
  Number(t.net_weight_kg),   // D  Net Weight kg
  '', '', '',                // E-G  silo y fechas de descarga: los llena la capa 4
  '', '',                    // H-I  status: lo llena la capa 3
  '', '', '', '',            // J-M  parametros: los llena la capa 2
  '', '', '',                // N-P  incidencias
  'Lote completo: ' + String(t.lot_number_completo || ''),  // Q Observaciones
]];

return [{ json: {
  error: false,
  fila,
  rango: 'A' + fila + ':Q' + fila,
  body: { values: valoresFila },
} }];
