// Decide que hacer: no hay pendiente, ya hay un tanker abierto con ese numero,
// o se puede guardar. Colapsa a UN item pase lo que pase.
const ctx = $('Preparar confirmacion').all()[0].json;

if (ctx.estado === 'sin_pendiente') {
  return [{ json: { ...ctx, decision: 'sin_pendiente',
    text: 'No tengo ninguna lectura esperando confirmacion.\n\nManda /nuevotanker con la foto del Packing List.' } }];
}

// Un mismo numero de pipa se repite entre lotes a lo largo del tiempo, asi que
// solo molesta si el tanker anterior sigue EN VUELO (aun no descargado).
const abiertos = $input.all()
  .map(i => i.json)
  .filter(f => f && f.tanker_numero && String(f.etapa || '') !== 'descargado');

if (abiertos.length) {
  const a = abiertos[0];
  return [{ json: { ...ctx, decision: 'duplicado',
    text: 'El tanker <b>' + ctx.tanker_numero + '</b> ya esta registrado y todavia no se descarga.\n\n' +
          '  Lote: ' + String(a.lot_number || '-') + '\n' +
          '  Etapa: ' + String(a.etapa || '-') + '\n\n' +
          'Si de verdad es otro tanker distinto, avisa a Admin.' } }];
}

return [{ json: { ...ctx, decision: 'guardar' } }];
