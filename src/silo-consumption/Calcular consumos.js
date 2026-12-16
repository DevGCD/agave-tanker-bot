// ---- configuracion ----
const MODO_PRUEBA = false;
const ADMIN_CHAT = '100000001';
// Quien recibe el resumen de consumos por Telegram (Blending).
const AVISAR_A = MODO_PRUEBA ? [ADMIN_CHAT] : [ADMIN_CHAT, '100000002'];
// Item code por omision para tankers registrados antes de que el bot lo leyera.
const ITEM_DEFAULT = 'ITEM001';
// Por debajo de esto, un tanker se da por consumido: el peso del pallet en ERP
// y el Net Weight del Packing List difieren unas decenas de kg.
const EPS_KG = 300;

// Descuenta del silo el consumo de agave que llega en el Production Report de ERP.
//
// REGLAS (decididas por Admin el 2026-11-20):
//  - Cruce por ITEM CODE + LOT NO (del Packing List) contra ERP Item + Lot # del reporte.
//  - Un lote puede estar en varios silos: se consume POR ORDEN DE LLEGADA (fecha_llegada).
//    El primer tanker que llego, de ese item y lote, y que aun tiene saldo, es el que se gasta.
//  - El reporte es ACUMULADO: cada fila tiene una clave y solo se procesa una vez.
//  - Primera corrida (bitacora vacia): todo lo que trae el archivo se guarda como 'historico'
//    para conocer el saldo de cada tanker, SIN tocar los silos. Desde ahi, solo lo nuevo descuenta.
//  - Si un silo se vacio a mano (/vaciarsilo deja kg 0 y 0 tankers), los tankers que estaban
//    dentro se dan por consumidos ('ajuste_vaciado') para que el FIFO no los vuelva a usar.

const src = $('Normalizar fuente').all()[0].json;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const kgf = n => Math.round(Number(n || 0)).toLocaleString('en-US');
const ahora = new Date().toISOString();

if (!src.fuenteOk) {
  return [{ json: { escribir: false, consumos: [], silos: [], avisarA: AVISAR_A,
    text: '<b>Consumos de silo: no pude leer el reporte</b>\n\n' + esc(src.error) +
          '\n\nNo se desconto nada. Si sigue fallando, usa /vaciarsilo a mano.' } }];
}

const sinVacios = arr => arr.map(i => i.json).filter(x => x && x.id != null);
const tankers = sinVacios($('Leer tankers').all());
const items = sinVacios($('Leer items').all());
const bitacora = sinVacios($('Leer consumos').all());
const silos = sinVacios($('Leer silos').all());

const normLot = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const itemDe = {};
for (const it of items) if (it.tanker_id != null && it.item_code) itemDe[it.tanker_id] = String(it.item_code).trim().toUpperCase();

// Saldo de cada tanker = Net Weight - todo lo ya asignado en la bitacora.
const saldo = {};
for (const t of tankers) saldo[t.id] = Number(t.net_weight_kg) || 0;
for (const b of bitacora) if (b.tanker_id != null && saldo[b.tanker_id] != null) saldo[b.tanker_id] -= Number(b.kg) || 0;

const siloPor = {};
for (const s of silos) siloPor[s.silo] = { ...s, kg: Number(s.kg_actuales) || 0, n: Number(s.tankers_actuales) || 0, toco: false, kgRestado: 0, vaciados: 0 };

const nuevos = [];
const primeraVez = bitacora.length === 0;

// Silos vaciados a mano: lo que quedaba de sus tankers ya no existe.
for (const t of tankers) {
  const s = siloPor[t.silo];
  if (!s || t.etapa !== 'descargado' || saldo[t.id] <= EPS_KG) continue;
  if (s.kg <= 0 && s.n <= 0 && String(t.fecha_descarga || '') <= String(s.ultimo_movimiento || '')) {
    nuevos.push({ clave: 'vaciado|' + t.id + '|' + s.ultimo_movimiento, fecha_consumo: ahora.slice(0, 10), item: itemDe[t.id] || ITEM_DEFAULT,
      lot: normLot(t.lot_number), pallet_id: '', work_order: '', kg: Math.round(saldo[t.id]),
      tanker_id: t.id, tanker_numero: String(t.tanker_numero), silo: t.silo, tipo: 'ajuste_vaciado', procesado: ahora });
    saldo[t.id] = 0;
  }
}

// Candidatos por item+lote, en orden de llegada.
const grupos = {};
for (const t of tankers) {
  if (t.etapa !== 'descargado' || !t.silo) continue;
  const k = (itemDe[t.id] || ITEM_DEFAULT) + '|' + normLot(t.lot_number);
  (grupos[k] = grupos[k] || []).push(t);
}
for (const k in grupos) grupos[k].sort((a, b) => String(a.fecha_llegada).localeCompare(String(b.fecha_llegada)) || a.id - b.id);

// Clave estable por fila del reporte (el archivo es acumulado y puede repetir filas identicas).
// Una fila repartida entre dos tankers se guarda como 'clave' y 'clave/1': ambas cuentan como vista.
const yaVistas = new Set(bitacora.map(b => String(b.clave).split('/')[0]));
const filas = [...src.filas].sort((a, b) => (a.fecha + a.wo + a.pallet).localeCompare(b.fecha + b.wo + b.pallet));
const ocurr = {};
const sinTanker = {};
const porSilo = {};

for (const f of filas) {
  const base = [f.fecha, f.wo, f.pallet, f.item, f.lot, f.kg].join('|');
  ocurr[base] = (ocurr[base] || 0) + 1;
  const clave = base + '#' + ocurr[base];
  if (yaVistas.has(clave)) continue;

  const tipo = primeraVez ? 'historico' : 'auto';
  let resta = f.kg, parte = 0;
  const cand = grupos[f.item + '|' + f.lot] || [];
  while (resta > 0.5) {
    const t = cand.find(x => saldo[x.id] > EPS_KG);
    if (!t && parte > 0 && resta <= EPS_KG) {
      // Migaja por diferencia de pesos: se queda en el ultimo tanker usado, no es "sin tanker".
      const ult = nuevos[nuevos.length - 1];
      ult.kg = Math.round((ult.kg + resta) * 100) / 100;
      if (!primeraVez && siloPor[ult.silo]) { const s = siloPor[ult.silo]; s.kg = Math.max(0, s.kg - resta); s.kgRestado += resta; porSilo[ult.silo + '|' + f.lot].kg += resta; }
      break;
    }
    if (!t) {
      nuevos.push({ clave: clave + (parte ? '/' + parte : ''), fecha_consumo: f.fecha, item: f.item, lot: f.lot, pallet_id: f.pallet,
        work_order: f.wo, kg: Math.round(resta * 100) / 100, tanker_id: null, tanker_numero: '', silo: '', tipo: primeraVez ? 'historico' : 'sin_tanker', procesado: ahora });
      if (!primeraVez) sinTanker[f.item + ' ' + f.lot] = (sinTanker[f.item + ' ' + f.lot] || 0) + resta;
      break;
    }
    const tomaReal = Math.min(resta, saldo[t.id]);
    saldo[t.id] -= tomaReal;
    resta -= tomaReal;
    nuevos.push({ clave: clave + (parte ? '/' + parte : ''), fecha_consumo: f.fecha, item: f.item, lot: f.lot, pallet_id: f.pallet,
      work_order: f.wo, kg: Math.round(tomaReal * 100) / 100, tanker_id: t.id, tanker_numero: String(t.tanker_numero), silo: t.silo, tipo, procesado: ahora });
    parte++;
    if (!primeraVez) {
      const s = siloPor[t.silo];
      if (s) {
        s.kg = Math.max(0, s.kg - tomaReal); s.kgRestado += tomaReal; s.toco = true;
      }
      const k = t.silo + '|' + f.lot;
      porSilo[k] = porSilo[k] || { silo: t.silo, lot: f.lot, kg: 0, tankers: new Set(), fechas: new Set() };
      porSilo[k].kg += tomaReal; porSilo[k].tankers.add(t.tanker_numero); porSilo[k].fechas.add(f.fecha);
    }
  }
}

// Conteo real de tankers (pedido de Admin): un tanker sale del consolidado en cuanto el
// consumo cubre su Net Weight. Se RECUENTA en cada corrida en vez de restar 1, asi se corrige
// tambien lo que ya estaba consumido antes (p. ej. el 52 del Silo 3). Cuenta solo tankers
// 'descargado': el conteo sube con /descargado, no con /parcial.
const cambiosConteo = [];
for (const s of Object.values(siloPor)) {
  const real = tankers.filter(t => t.silo === s.silo && t.etapa === 'descargado' && saldo[t.id] > EPS_KG).length;
  if (real !== s.n) { cambiosConteo.push(s.silo + ': ' + s.n + ' → ' + real + ' tankers'); s.n = real; s.toco = true; }
}

// Si un silo quedo practicamente vacio, se deja limpio en cero.
const silosOut = [];
for (const s of Object.values(siloPor)) {
  if (!s.toco) continue;
  // En el arranque no se tocan los kg (solo el conteo); en una corrida normal, silo casi vacio = cero.
  if (!primeraVez && (s.kg <= EPS_KG || s.n === 0)) { s.kg = 0; s.n = 0; }
  const estado = s.n >= Number(s.capacidad_tankers) ? 'lleno' : 'disponible';
  silosOut.push({ id: s.id, silo: s.silo, kg_actuales: Math.round(s.kg), tankers_actuales: s.n, estado, ultimo_movimiento: ahora });
}

// ---- mensaje ----
const fmt = d => d.slice(5, 7) + '/' + d.slice(8, 10);
let text;
if (primeraVez) {
  const conT = nuevos.filter(n => n.tanker_id != null).length;
  text = '<b>Consumos de silo: arranque</b>\n\nGuarde ' + nuevos.length + ' consumos del historial (' + conT +
         ' cruzados con un tanker) solo para saber cuanto le queda a cada tanker.\n<b>No toque los kg de los silos.</b> Desde el proximo reporte descuento automatico.' +
         (cambiosConteo.length ? '\n\n<b>Conteo de tankers corregido</b> (los ya consumidos salen del silo):\n' + cambiosConteo.map(esc).join('\n') : '');
} else if (!Object.keys(porSilo).length && !Object.keys(sinTanker).length && !nuevos.length && !cambiosConteo.length) {
  text = null; // nada nuevo: no molestar
} else {
  const L = ['<b>Consumo de agave descontado</b>' + (MODO_PRUEBA ? ' [PRUEBA]' : ''), ''];
  for (const g of Object.values(porSilo).sort((a, b) => a.silo.localeCompare(b.silo))) {
    L.push(esc(g.silo) + ': <b>-' + kgf(g.kg) + ' kg</b>  lote ' + esc(g.lot) + ' (tanker ' + [...g.tankers].map(esc).join(', ') + ') · ' + [...g.fechas].sort().map(fmt).join(', '));
  }
  if (silosOut.length) {
    L.push('', '<b>Como quedan</b>');
    for (const s of silosOut.sort((a, b) => a.silo.localeCompare(b.silo))) {
      L.push(esc(s.silo) + ': ' + kgf(s.kg_actuales) + ' kg · ' + s.tankers_actuales + ' tankers' + (s.kg_actuales === 0 ? '  <i>(vacio)</i>' : ''));
    }
  }
  if (Object.keys(sinTanker).length) {
    L.push('', '⚠️ <b>Consumo sin tanker en el bot</b> (no descontado):');
    for (const [k, v] of Object.entries(sinTanker)) L.push('  ' + esc(k) + ': ' + kgf(v) + ' kg');
  }
  const vac = nuevos.filter(n => n.tipo === 'ajuste_vaciado');
  if (vac.length) L.push('', '<i>' + vac.length + ' tanker(s) dados por consumidos porque su silo se vacio a mano.</i>');
  L.push('', 'Si queda un remanente, usa /vaciarsilo.');
  text = L.join('\n');
}

return [{ json: { escribir: nuevos.length > 0, consumos: nuevos, silos: silosOut, avisarA: text ? AVISAR_A : [], text } }];
