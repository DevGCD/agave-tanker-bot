// De todas las data tables de la instancia, deja SOLO las de este proyecto.
// Las de otros proyectos las respalda su propio workflow.
const MIAS = /_agave|conversacion_calidad/;

const tablas = ($json.data) || [];
const mias = tablas.filter(t => MIAS.test(String(t.name)));

if (!mias.length) return [];

return mias.map(t => ({ json: {
  tabla: t.name,
  tabla_id: t.id,
  columnas: (t.columns || []).map(c => c.name),
  url: 'https://n8n.example.com/api/v1/data-tables/' + t.id + '/rows?limit=250',
} }));
