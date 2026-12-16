// Arma el JSON del respaldo. Si algo no cuadra, devuelve ok:false para que el
// workflow avise por Telegram en vez de subir un archivo incompleto.
const MIOS = ['WF_TANKER_BOT', 'WF_APPROVAL', 'WF_ERROR'];

const todos = ($('Obtener workflows').first().json.data) || [];
const workflows = todos.filter(w => MIOS.includes(w.id));

if (workflows.length !== MIOS.length) {
  return [{ json: { ok: false, contenido: '', nombre: '',
    motivo: 'Esperaba ' + MIOS.length + ' workflows de Agave y la API devolvio ' + workflows.length } }];
}

const metas = $('Expandir tablas agave').all().map(i => i.json);
const respuestas = $input.all().map(i => i.json);

if (!metas.length) {
  return [{ json: { ok: false, contenido: '', nombre: '',
    motivo: 'No se listo ninguna data table de Agave' } }];
}
if (respuestas.length !== metas.length) {
  return [{ json: { ok: false, contenido: '', nombre: '',
    motivo: 'Descuadre: ' + metas.length + ' tablas pero ' + respuestas.length + ' respuestas' } }];
}

const tablas = {};
let totalFilas = 0;
for (let i = 0; i < metas.length; i++) {
  const filas = (respuestas[i] && respuestas[i].data) || [];
  totalFilas += filas.length;
  tablas[metas[i].tabla] = { id: metas[i].tabla_id, columnas: metas[i].columnas, filas };
}

const d = new Date();
const p = n => String(n).padStart(2, '0');
const fecha = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());

const backup = {
  proyecto: 'Agave',
  generado: d.toISOString(),
  // Las credenciales NO se respaldan: n8n solo devuelve la referencia {id,name},
  // nunca los secretos. Un restore desde cero exige recrearlas a mano.
  aviso: 'Las credenciales no van en el respaldo. Hay que recrearlas y rehacer los OAuth.',
  workflows,
  tablas,
  resumen: {
    workflows: workflows.length,
    tablas: Object.keys(tablas).length,
    filas: totalFilas,
  },
};

const contenido = JSON.stringify(backup, null, 2);

return [{ json: {
  ok: true,
  motivo: '',
  nombre: 'backup_agave_' + fecha + '.json',
  contenido,
  bytes: contenido.length,
  resumen: backup.resumen,
} }];
