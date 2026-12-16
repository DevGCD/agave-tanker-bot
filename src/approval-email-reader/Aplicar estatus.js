// Lee lo que devolvio Claude, lo cruza con los tankers reales y emite UN item
// por tanker mencionado en el correo.
//
// AUDITORIA F-02: antes esto eran dos nodos, y el de en medio era un get de
// Data Table filtrado por item. Ese get colapsaba los N items en 1 y el correo
// que aprobaba dos tankers solo aplicaba al primero: el segundo se perdia en
// silencio. Ahora se leen TODOS los tankers de una vez y el cruce se hace aqui,
// sin fan-out intermedio.
//
// MODO_SIMULACION en true => no se escribe nada, solo se reporta lo entendido.
const MODO_SIMULACION = false;

const ctx = $('Preparar parseo').all()[0].json;
const tankers = $input.all().map(i => i.json).filter(t => t && t.tanker_numero);

const MAPA = {
  approved: { etapa: 'aprobado',  status: 'APPROVED' },
  on_hold:  { etapa: 'on_hold',   status: 'ON HOLD' },
  rejected: { etapa: 'rechazado', status: 'REJECTED' },
};

let d = null;
try {
  const b = ($('Leer estatus con Claude').all()[0].json.content || [])
    .find(x => x.type === 'tool_use' && x.name === 'reportar_estatus');
  if (b) d = b.input;
} catch (e) { /* d se queda en null */ }

const base = {
  simulacion: MODO_SIMULACION,
  messageId: ctx.messageId,
  sender: ctx.sender,
  subject: ctx.subject,
  received: ctx.received,
  fechaStatus: new Date().toISOString(),
};

if (!d || d.status === 'unknown' || !Array.isArray(d.tankers) || !d.tankers.length) {
  // Ahora el filtro es solo por remitente: llegan tambien correos de Director que no
  // van de tankers. Esos se marcan procesados y no se avisa, o el bot seria ruido.
  const noVaDeTankers = !d || (d.status === 'unknown' && (!d.tankers || !d.tankers.length));
  return [{ json: Object.assign({}, base, {
    ok: false, aplicado: false, silencioso: noVaDeTankers,
    status: d ? String(d.status || 'unknown') : 'unknown',
    statusTexto: d ? String(d.status_texto || '') : '',
    tanker_numero: '', tankers: [],
    confianza: d ? String(d.confianza || 'baja') : 'baja',
    observaciones: d ? String(d.observaciones || '') : 'no pude leer el correo',
  }) }];
}

const m = MAPA[d.status];
const lista = d.tankers.map(t => String(t).replace(/[^0-9A-Za-z]/g, '')).filter(Boolean);

return lista.map(num => {
  // El mismo numero de pipa se reutiliza entre lotes: solo cuenta el que sigue
  // en vuelo, nunca uno ya descargado de un ciclo anterior.
  const t = tankers.find(x => String(x.tanker_numero) === num && String(x.etapa) !== 'descargado');
  const com = Object.assign({}, base, {
    ok: true,
    status: d.status,
    statusTexto: String(d.status_texto || ''),
    statusExcel: m.status,
    etapa: m.etapa,
    tanker_numero: num,
    tankers: lista,
    confianza: String(d.confianza || 'baja'),
    observaciones: String(d.observaciones || ''),
  });
  if (!t) {
    return { json: Object.assign(com, {
      aplicado: false,
      motivo: 'no hay ningun tanker ' + num + ' en vuelo',
    }) };
  }
  // La etapa no retrocede (misma regla F-17 que /estatus). Paso el 2026-11-18:
  // Director respondio en la misma cadena aprobando el tanker 30, Claude conto
  // tambien el 74 (ya aprobado y con silo) y este nodo lo regreso de
  // 'asignado' a 'aprobado': /descargado dejo de verlo con silo.
  // Un 'approved' sobre un tanker ya aprobado o asignado solo registra estatus
  // y fecha. Hold y rejected si mueven la etapa: bloquean y tienen que verse.
  const etapaActual = String(t.etapa || '');
  const YA_APROBADO = ['aprobado', 'asignado'];
  const mueveEtapa = m.etapa !== 'aprobado' || !YA_APROBADO.includes(etapaActual);
  const fila = Number(t.fila_tracker) || 0;
  return { json: Object.assign(com, {
    aplicado: true,
    etapa: mueveEtapa ? m.etapa : etapaActual,
    etapaSinCambio: !mueveEtapa,
    tankerId: t.id,
    lot_number: t.lot_number,
    etapaAnterior: t.etapa,
    fila,
    rango: fila ? ('H' + fila + ':I' + fila) : '',
    // Fila de este tanker en el tracker de Calidad. Se guardo en
    // 'sincronizado_s' cuando la capa 2 creo la fila.
    filaTracker: Number(t.sincronizado_s) || 0,
    excelBody: { values: [[m.status, new Date().toISOString().slice(0, 10)]] },
  }) };
});
