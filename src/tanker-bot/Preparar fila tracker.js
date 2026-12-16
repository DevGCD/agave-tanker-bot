// Calcula en que fila del 'Agave receiving sample tracker' toca escribir.
//
// OJO: aqui NO sirve usedRange. La columna E (Moisture) tiene la formula
// '=(100-D)' extendida hasta la fila 1398, asi que usedRange devuelve 1398 y la
// "siguiente libre" saldria 1399 — novecientas filas por debajo de los datos.
// Hay que mirar la ultima fila con 'Lot no' de verdad (columna B).
//
// Calidad sigue escribiendo a mano las llegadas que no pasan por el bot, asi
// que siempre se relee la columna antes de escribir: nunca se asume la fila.
const c = $('Preparar cierre muestreo').all()[0].json;
const resp = $json || {};
const valores = (resp.values || []).map(f => (f && f[0] != null ? String(f[0]).trim() : ''));

let ultima = 0;
for (let i = 0; i < valores.length; i++) {
  if (valores[i]) ultima = i + 1;   // las filas de Graph vienen 0-indexadas
}

// La fila 2 es el encabezado ('Date', 'Lot no', ...). Si no se leyo nada, algo
// fallo: mejor no escribir que meter una fila en medio del historico.
if (ultima < 2) {
  return [{ json: Object.assign({}, c, {
    trackerError: true,
    trackerFila: 0,
    motivoTracker: 'no pude leer la columna Lot no del tracker, no escribo para no ensuciarlo',
  }) }];
}

const fila = ultima + 1;

// A Date | B Lot no | C Pfund | D Brix     (E Moisture es formula, NO se toca)
// F Sensory | G Initials | H Status | I Comment
const filaFecha = new Date();
const p2 = n => String(n).padStart(2, '0');
const fecha = p2(filaFecha.getMonth() + 1) + '/' + p2(filaFecha.getDate()) + '/' + filaFecha.getFullYear();

return [{ json: Object.assign({}, c, {
  trackerError: false,
  trackerFila: fila,
  rangoAD: 'A' + fila + ':D' + fila,
  bodyAD: { values: [[fecha, c.lot_number, c.pfund, c.brix]] },
  rangoFI: 'F' + fila + ':I' + fila,
  // El Status se deja vacio: lo llena la capa 3 cuando responde la Directora.
  bodyFI: { values: [[c.sensory, c.iniciales, '', 'Tank #' + c.tanker_numero]] },
}) }];
