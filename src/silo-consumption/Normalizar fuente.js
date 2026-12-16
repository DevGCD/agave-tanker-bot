// Junta las filas de consumo vengan de donde vengan:
//  - corrida programada: respuesta de mailservice POST /production-usage
//  - prueba manual: el body del webhook trae el mismo formato { rows: [...] }
// Devuelve UN item con las filas ya normalizadas. Si la fuente fallo, lo dice
// en vez de seguir como si no hubiera consumos (un fallo no es "cero consumo").

let src = null, origen = '';
try { src = $('Webhook prueba').all()[0].json.body; origen = 'webhook'; } catch (e) {}
if (!src) { try { src = $('Pedir reporte').all()[0].json; origen = 'correo'; } catch (e) {} }

if (!src || src.ok !== true || !Array.isArray(src.rows)) {
  const err = src ? (src.error || src.detail || (src.message && src.message.message) || JSON.stringify(src).slice(0, 300)) : 'sin respuesta';
  return [{ json: { fuenteOk: false, origen, error: String(err) } }];
}

function isoFecha(v) {
  const s = String(v || '').trim();
  let g = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (g) return g[3] + '-' + g[1].padStart(2, '0') + '-' + g[2].padStart(2, '0');
  g = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return g ? g[0] : '';
}
const normLot = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');

const filas = src.rows.map(r => ({
  fecha: isoFecha(r.dump_date || r.fecha),
  item: String(r.item || '').trim().toUpperCase(),
  lot: normLot(r.lot),
  pallet: String(r.pallet || '').trim(),
  wo: String(r.work_order || r.wo || '').trim(),
  kg: Math.round(Number(r.kg) * 100) / 100,
})).filter(f => f.fecha && f.item && f.lot && Number.isFinite(f.kg) && f.kg > 0);

return [{ json: {
  fuenteOk: true, origen,
  correo: src.message || null,
  filas,
} }];
