// Maquina de estados de la captura de Calidad. Colapsa a UN item siempre.
//
// Los limites de spec NO se usan para rechazar: un valor fuera de spec es un
// dato real y es justo el caso que tiene que llegarle a la Directora. Solo se
// rechaza lo imposible (erratas de tecleo).
const SPEC  = { pfund: { min: 36, max: 56 }, brix: { min: 74.1 } };
const PLAUS = { pfund: { min: 10, max: 100 }, brix: { min: 50, max: 95 } };

const ctx = $('Autorizar y enrutar').all()[0].json;
const texto = String(ctx.texto || '').trim();

const convs = $('Buscar conversacion').all().map(i => i.json).filter(c => c && c.paso);
const pendientes = $input.all().map(i => i.json).filter(t => t && t.tanker_numero);

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function num(t) {
  const n = Number(String(t).replace(',', '.').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}
function salir(o) {
  return [{ json: Object.assign({ chatId: ctx.chatId }, o) }];
}

if (!convs.length) {
  return salir({ accion: 'sin_conversacion',
    text: 'No tienes ninguna captura en curso.\n\nEscribe /parametros para empezar.' });
}

const c = convs[0];
const paso = String(c.paso || '');
const base = {
  convId: c.id,
  tanker_numero: String(c.tanker_numero || ''),
  pfund: String(c.pfund || ''),
  brix: String(c.brix || ''),
  sensory: String(c.sensory || ''),
  iniciales: String(c.iniciales || ''),
};

if (paso === 'elegir_tanker') {
  // Aceptar tanto "67" como "Tanker 67" o "el 67": se busca el numero como
  // palabra suelta dentro de lo que escribieron.
  const limpio = texto.replace(/[^0-9A-Za-z ]/g, ' ').trim();
  const tokens = limpio.split(/\s+/).filter(Boolean);
  const t = pendientes.find(p => tokens.includes(String(p.tanker_numero)))
         || pendientes.find(p => String(p.tanker_numero) === limpio.replace(/\s+/g, ''));
  const elegido = t ? String(t.tanker_numero) : limpio;
  if (!t) {
    const lista = pendientes.map(p => p.tanker_numero).join(', ') || '(ninguno)';
    return salir({ accion: 'error',
      text: 'No encuentro el tanker <b>' + esc(texto) + '</b> esperando muestreo.\n\n' +
            'Los pendientes son: ' + esc(lista) });
  }
  return salir(Object.assign({}, base, { accion: 'preguntar', paso_nuevo: 'pfund',
    tanker_numero: elegido,
    text: 'Tanker <b>' + esc(elegido) + '</b>, lote ' + esc(t.lot_number) + '.\n\n' +
          'Cual es el <b>Pfund</b>? (spec ' + SPEC.pfund.min + ' a ' + SPEC.pfund.max + ')' }));
}

if (paso === 'pfund') {
  const v = num(texto);
  if (!Number.isFinite(v) || v < PLAUS.pfund.min || v > PLAUS.pfund.max) {
    return salir({ accion: 'error',
      text: 'No entiendo <b>' + esc(texto) + '</b> como Pfund.\n\nEscribe solo el numero, por ejemplo 38.' });
  }
  const fuera = v < SPEC.pfund.min || v > SPEC.pfund.max;
  return salir(Object.assign({}, base, { accion: 'preguntar', paso_nuevo: 'brix',
    pfund: String(v),
    text: 'Pfund: <b>' + v + '</b>' +
          (fuera ? '  [FUERA DE SPEC ' + SPEC.pfund.min + '-' + SPEC.pfund.max + ']' : '') +
          '\n\nCual es el <b>Brix</b>? (minimo ' + SPEC.brix.min + ')' }));
}

if (paso === 'brix') {
  const v = num(texto);
  if (!Number.isFinite(v) || v < PLAUS.brix.min || v > PLAUS.brix.max) {
    return salir({ accion: 'error',
      text: 'No entiendo <b>' + esc(texto) + '</b> como Brix.\n\nEscribe solo el numero, por ejemplo 74.6.' });
  }
  const fuera = v < SPEC.brix.min;
  return salir(Object.assign({}, base, { accion: 'preguntar', paso_nuevo: 'sensory',
    brix: String(v),
    text: 'Brix: <b>' + v + '</b>' +
          (fuera ? '  [FUERA DE SPEC, minimo ' + SPEC.brix.min + ']' : '') +
          '\n\n<b>Sensory</b>? Toca <b>Good</b>, o escribe la observacion.',
    botones: [{ t: '👍 Good', d: 'Good' }] }));
}

if (paso === 'sensory') {
  const v = texto || 'Good';
  if (v.length > 60) {
    return salir({ accion: 'error', text: 'Esa observacion es muy larga. Resumela en menos de 60 caracteres.' });
  }
  return salir(Object.assign({}, base, { accion: 'preguntar', paso_nuevo: 'iniciales',
    sensory: v,
    text: 'Sensory: <b>' + esc(v) + '</b>\n\nCuales son tus <b>iniciales</b>? (por ejemplo E.G.)' }));
}

if (paso === 'iniciales') {
  const v = texto.toUpperCase();
  if (!/^[A-Z][A-Z. ]{0,7}$/.test(v)) {
    return salir({ accion: 'error',
      text: 'Las iniciales solo pueden ser letras y puntos, por ejemplo <b>E.G.</b>' });
  }
  return salir(Object.assign({}, base, { accion: 'completo', iniciales: v }));
}

return salir({ accion: 'sin_conversacion',
  text: 'Se me perdio el hilo de la captura. Empieza otra vez con /parametros.' });
