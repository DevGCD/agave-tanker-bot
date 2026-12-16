// MENU CON BOTONES (2026-11-25). /menu, /start y /m <accion> [datos...]
//
// Cada paso del asistente es un mensaje nuevo con botones. Los botones de
// navegacion mandan "/m ..." con lo elegido hasta ahora; el ULTIMO boton manda
// el comando de siempre ya completo ("/silo 74 Silo 2 2026-11-26"), que entra
// por su rama normal del Switch con todas sus validaciones. Aqui no se escribe
// nada: este nodo solo arma la pregunta y sus botones.
//
// Salida: { chatId, text, botones: [{t, d}] } -> "Preparar botones".
// callback_data de Telegram: maximo 64 bytes.
const ctx = $('Autorizar y enrutar').all()[0].json;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function kg(n) { return Number(n || 0).toLocaleString('en-US'); }
function dedupe(arr) {
  const vistos = new Set(); const r = [];
  for (const x of arr) { const k = String(x.id); if (!vistos.has(k)) { vistos.add(k); r.push(x); } }
  return r;
}

// Un get que cuelga de otro get multiplica sus resultados: deduplicar por id.
const tankers = dedupe($('Leer tankers (menu)').all().map(i => i.json).filter(t => t && t.tanker_numero));
const silos = dedupe($('Leer silos (menu)').all().map(i => i.json).filter(s => s && s.silo))
  .sort((a, b) => String(a.silo).localeCompare(String(b.silo)));

const MENU = { t: '⬅️ Menú', d: '/m' };
const CANCELAR = { t: '❌ Cancelar', d: '/m cancelar' };

function enEtapa(etapas) {
  return tankers.filter(t => etapas.includes(String(t.etapa)))
    .sort((a, b) => String(a.fecha_llegada || '').localeCompare(String(b.fecha_llegada || '')));
}
function buscar(tk, etapas) {
  return enEtapa(etapas).find(t => String(t.tanker_numero) === String(tk));
}
function etiqueta(t, extra) {
  return 'Tanker ' + t.tanker_numero + ' · ' + (t.lot_number || 's/lote') + ' · ' + kg(t.net_weight_kg) + ' kg' +
         (extra ? ' · ' + extra : '');
}
function fechaCorta(iso) {
  const s = String(iso || '').slice(0, 10);
  return s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';
}
function infoAsignado(t) {
  // En un tanker asignado, fecha_descarga es la fecha PROGRAMADA (la real se escribe al cerrar).
  return (t.silo || '?') + (t.fecha_descarga ? ' ' + fechaCorta(t.fecha_descarga) : '');
}

const TIMEZONE = 'Etc/UTC'; // Cambia por la zona IANA de tu planta.
// Proximos 5 dias en la hora local de la planta.
function fechas() {
  const DIAS = { Sun: 'dom', Mon: 'lun', Tue: 'mar', Wed: 'mie', Thu: 'jue', Fri: 'vie', Sat: 'sab' };
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
  const r = [];
  for (let i = 0; i < 5; i++) {
    const p = {};
    for (const x of fmt.formatToParts(new Date(Date.now() + i * 86400000))) p[x.type] = x.value;
    const iso = p.year + '-' + p.month + '-' + p.day;
    const nombre = i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : DIAS[p.weekday];
    r.push({ iso, t: nombre + ' ' + p.day + '/' + p.month });
  }
  return r;
}

// Lista de tankers como botones; si hay mas de 10, los 10 mas antiguos.
function listaTankers(lista, accion, extra) {
  const b = lista.slice(0, 10).map(t => ({ t: etiqueta(t, extra ? extra(t) : ''), d: '/m ' + accion + ' ' + t.tanker_numero }));
  const nota = lista.length > 10 ? '\n\n(Hay ' + lista.length + '; muestro los 10 más antiguos. Los demás se pueden escribir con el comando.)' : '';
  return { b, nota };
}

function salir(text, botones) {
  return [{ json: { chatId: ctx.chatId, text, botones: botones || [] } }];
}
function vacio(text) { return salir(text, [MENU]); }

const partes = ctx.comando === '/m' ? String(ctx.args || '').split(/\s+/).filter(Boolean) : [];
const accion = (partes[0] || '').toLowerCase();
const a1 = partes[1] || '', a2 = partes[2] || '';

// ---------------------------------------------------------------- Calidad
if (ctx.rol !== 'blending') {
  return salir('<b>Menú de Calidad</b>\n\n¿Qué quieres hacer?', [
    { t: '🧪 Capturar parámetros', d: '/parametros' },
    { t: '🚚 Tankers en proceso', d: '/estado' },
    { t: '❓ Ayuda', d: '/ayuda' },
  ]);
}

// ---------------------------------------------------------------- Blending
if (accion === 'cancelar') return vacio('Cancelado. No se hizo nada.');

if (!accion) {
  const vivos = tankers.filter(t => String(t.etapa) !== 'descargado');
  const cuenta = (e) => vivos.filter(t => String(t.etapa) === e).length;
  const resumen = vivos.length
    ? 'En proceso: <b>' + vivos.length + '</b> tanker(s)' +
      (cuenta('aprobado') ? ' · ' + cuenta('aprobado') + ' por asignar silo' : '') +
      (cuenta('asignado') ? ' · ' + cuenta('asignado') + ' por descargar' : '') +
      (cuenta('recibido') ? ' · ' + cuenta('recibido') + ' por muestrear' : '')
    : 'No hay tankers en proceso.';
  return salir('<b>Menú de Agave</b>\n' + resumen + '\n\n¿Qué quieres hacer?', [
    { t: '📊 Ver silos', d: '/silos' },
    { t: '🚚 Tankers en proceso', d: '/estado' },
    { t: '📥 Registrar tanker', d: '/m registrar' },
    { t: '🛢 Asignar silo', d: '/m silo' },
    { t: '📅 Reprogramar descarga', d: '/m reprog' },
    { t: '⏳ Descarga parcial', d: '/m parcial' },
    { t: '📸 Fotos de descarga', d: '/m fotos' },
    { t: '✅ Cerrar descarga', d: '/m cerrar' },
    { t: '🧪 Capturar parámetros', d: '/parametros' },
    { t: '🏷 Estatus de Calidad', d: '/m estatus' },
    { t: '🧹 Ajustar silo', d: '/m vaciar' },
    { t: '➕ Más opciones', d: '/m mas' },
  ]);
}

if (accion === 'mas') {
  return salir('<b>Más opciones</b>', [
    { t: '🔔 Reenviar aviso a Calidad', d: '/m reaviso' },
    { t: '📄 Pedir documentación', d: '/m doc' },
    { t: '🔧 Daño mecánico', d: '/m dano' },
    { t: '⚠️ Daño en descarga', d: '/m danodesc' },
    { t: '🗑 Eliminar tanker', d: '/m eliminar' },
    { t: '📧 Mandar reporte', d: '/reporte' },
    { t: '❓ Ayuda (comandos)', d: '/ayuda' },
    MENU,
  ]);
}

if (accion === 'registrar') {
  return vacio('<b>Registrar tanker</b>\n\nManda la <b>foto del Packing List</b>. No hace falta escribir nada: ' +
               'leo los datos y te pido confirmar con un botón.');
}

// --- Asignar silo: tanker -> silo -> fecha -> /silo
if (accion === 'silo') {
  if (!a1) {
    const lista = enEtapa(['aprobado']);
    if (!lista.length) return vacio('No hay tankers <b>aprobados</b> esperando silo.');
    const { b, nota } = listaTankers(lista, 'silo');
    return salir('<b>Asignar silo</b> — ¿qué tanker?' + nota, b.concat([CANCELAR]));
  }
  const t = buscar(a1, ['aprobado']);
  if (!t) return vacio('El tanker <b>' + esc(a1) + '</b> ya no está aprobado esperando silo.');
  if (!a2) {
    const asignados = tankers.filter(x => String(x.etapa) === 'asignado');
    const b = silos.map(s => {
      const n = s.silo.replace(/[^0-9]/g, '');
      const pend = asignados.filter(x => x.silo === s.silo).length;
      const ocupados = (Number(s.tankers_actuales) || 0) + pend;
      const lleno = ocupados >= (Number(s.capacidad_tankers) || 0);
      return { t: (lleno ? '⛔ ' : '') + s.silo + ' — ' + ocupados + '/' + s.capacidad_tankers + ' tankers · ' + kg(s.kg_actuales) + ' kg' +
                  (pend ? ' (+' + pend + ' asignado)' : ''), d: '/m silo ' + t.tanker_numero + ' ' + n };
    });
    return salir('<b>Asignar silo</b>\n' + esc(etiqueta(t)) + '\n\n¿A qué silo?', b.concat([CANCELAR]));
  }
  const silo = 'Silo ' + a2.replace(/[^0-9]/g, '');
  const b = fechas().map(f => ({ t: f.t, d: '/silo ' + t.tanker_numero + ' ' + silo + ' ' + f.iso }));
  return salir('<b>Asignar silo</b>\n' + esc(etiqueta(t)) + ' → <b>' + esc(silo) + '</b>\n\n¿Qué día se descarga?\n' +
               '(Al elegir el día se asigna y se avisa a Warehouse.)', b.concat([CANCELAR]));
}

// --- Reprogramar: tanker asignado -> fecha -> /reprogramar
if (accion === 'reprog') {
  if (!a1) {
    const lista = enEtapa(['asignado']);
    if (!lista.length) return vacio('No hay tankers con silo asignado.');
    const { b, nota } = listaTankers(lista, 'reprog', infoAsignado);
    return salir('<b>Reprogramar descarga</b> — ¿qué tanker?' + nota, b.concat([CANCELAR]));
  }
  const t = buscar(a1, ['asignado']);
  if (!t) return vacio('El tanker <b>' + esc(a1) + '</b> ya no tiene silo asignado.');
  const b = fechas().map(f => ({ t: f.t, d: '/reprogramar ' + t.tanker_numero + ' ' + f.iso }));
  return salir('<b>Reprogramar descarga</b>\n' + esc(etiqueta(t, infoAsignado(t))) + '\n\n¿Nueva fecha?\n' +
               '(Al elegirla se avisa a Warehouse.)', b.concat([CANCELAR]));
}

// --- Parcial: tanker asignado -> marcar
if (accion === 'parcial') {
  if (!a1) {
    const lista = enEtapa(['asignado']);
    if (!lista.length) return vacio('No hay tankers con silo asignado.');
    const { b, nota } = listaTankers(lista, 'parcial', infoAsignado);
    return salir('<b>Descarga parcial</b> — ¿qué tanker?' + nota, b.concat([CANCELAR]));
  }
  const t = buscar(a1, ['asignado']);
  if (!t) return vacio('El tanker <b>' + esc(a1) + '</b> ya no tiene silo asignado.');
  return salir('<b>Descarga parcial</b>\n' + esc(etiqueta(t, infoAsignado(t))) + '\n\n' +
               'Si sabes cuántos kg se bajaron hoy, escríbelo así (toca para copiar):\n' +
               '<code>/parcial ' + esc(t.tanker_numero) + ' 12000</code>\n\n' +
               'Si no, solo márcalo como descargado a medias:',
               [{ t: '⏳ Marcar a medias (sin kg)', d: '/parcial ' + t.tanker_numero }, CANCELAR]);
}

// --- Fotos de verificacion: tanker asignado -> instrucciones
if (accion === 'fotos') {
  if (!a1) {
    const lista = enEtapa(['asignado']);
    if (!lista.length) return vacio('No hay tankers con silo asignado.');
    const { b, nota } = listaTankers(lista, 'fotos', infoAsignado);
    return salir('<b>Fotos de descarga</b> — ¿qué tanker?' + nota, b.concat([CANCELAR]));
  }
  const tk = esc(a1);
  return vacio('<b>Fotos de descarga del tanker ' + tk + '</b>\n\n' +
               'Manda cada foto con este texto como pie de imagen (toca para copiar):\n\n' +
               '1. Número de la pipa:\n<code>/fotonumero ' + tk + '</code>\n\n' +
               '2. Tanque vacío por dentro:\n<code>/fotovacio ' + tk + '</code>\n\n' +
               'Con las dos fotos ya puedes cerrar la descarga desde el menú.');
}

// --- Cerrar descarga: tanker asignado -> confirmar -> /descargado
if (accion === 'cerrar') {
  if (!a1) {
    const lista = enEtapa(['asignado']);
    if (!lista.length) return vacio('No hay tankers con silo asignado.');
    const { b, nota } = listaTankers(lista, 'cerrar', infoAsignado);
    return salir('<b>Cerrar descarga</b> — ¿qué tanker?' + nota, b.concat([CANCELAR]));
  }
  const t = buscar(a1, ['asignado']);
  if (!t) return vacio('El tanker <b>' + esc(a1) + '</b> ya no tiene silo asignado.');
  return salir('<b>¿Cerrar la descarga?</b>\n' + esc(etiqueta(t, infoAsignado(t))) + '\n\n' +
               'El producto entra al silo. Hacen falta las dos fotos (número y tanque vacío).\n' +
               'Para cerrar sin fotos, con motivo:\n<code>/descargadosinfoto ' + esc(t.tanker_numero) + ' motivo</code>',
               [{ t: '✅ Sí, cerrar descarga', d: '/descargado ' + t.tanker_numero }, CANCELAR]);
}

// --- Estatus manual: tanker -> estatus -> confirmar -> /estatus
if (accion === 'estatus') {
  const ETAPAS = ['recibido', 'muestreado', 'on_hold'];
  if (!a1) {
    const lista = enEtapa(ETAPAS);
    if (!lista.length) return vacio('No hay tankers esperando el estatus de Calidad.');
    const { b, nota } = listaTankers(lista, 'estatus', t => t.etapa);
    return salir('<b>Estatus de Calidad</b> (cuando el correo de la Directora no se aplicó solo)\n¿Qué tanker?' + nota,
                 b.concat([CANCELAR]));
  }
  const t = buscar(a1, ETAPAS);
  if (!t) return vacio('El tanker <b>' + esc(a1) + '</b> ya no está esperando estatus.');
  const NOMBRE = { approved: '✅ Approved', hold: '⏸ On hold', rejected: '⛔ Rejected' };
  if (!a2) {
    return salir('<b>Estatus de Calidad</b>\n' + esc(etiqueta(t, t.etapa)) + '\n\n¿Qué dijo la Directora?',
                 Object.keys(NOMBRE).map(k => ({ t: NOMBRE[k], d: '/m estatus ' + t.tanker_numero + ' ' + k })).concat([CANCELAR]));
  }
  if (!NOMBRE[a2]) return vacio('No conozco el estatus ' + esc(a2) + '.');
  return salir('<b>¿Confirmas?</b>\n' + esc(etiqueta(t)) + ' → <b>' + NOMBRE[a2] + '</b>',
               [{ t: 'Sí, aplicar ' + NOMBRE[a2], d: '/estatus ' + t.tanker_numero + ' ' + a2 }, CANCELAR]);
}

// --- Ajustar (vaciar) silo: silo -> confirmar -> /vaciarsilo
if (accion === 'vaciar') {
  if (!a1) {
    const con = silos.filter(s => Number(s.kg_actuales) > 0);
    if (!con.length) return vacio('Los tres silos están vacíos.');
    return salir('<b>Ajustar silo</b>\nEl consumo se descuenta solo cada mañana con el reporte de ERP. ' +
                 'Esto es para remanentes o correcciones.\n\n¿Qué silo?',
                 con.map(s => ({ t: s.silo + ' — ' + kg(s.kg_actuales) + ' kg · ' + s.tankers_actuales + ' tankers',
                                 d: '/m vaciar ' + s.silo.replace(/[^0-9]/g, '') })).concat([CANCELAR]));
  }
  const s = silos.find(x => x.silo.replace(/[^0-9]/g, '') === a1.replace(/[^0-9]/g, ''));
  if (!s) return vacio('No conozco el silo ' + esc(a1) + '.');
  return salir('<b>Ajustar ' + esc(s.silo) + '</b> (hoy ' + kg(s.kg_actuales) + ' kg, ' + s.tankers_actuales + ' tankers)\n\n' +
               'Para restar solo una cantidad, escríbela así (toca para copiar):\n' +
               '<code>/vaciarsilo ' + esc(s.silo) + ' 40000</code>\n\n' +
               'O déjalo en cero:',
               [{ t: '🧹 Dejar ' + s.silo + ' en 0 kg', d: '/vaciarsilo ' + s.silo }, CANCELAR]);
}

// --- Reenviar aviso de muestreo
if (accion === 'reaviso') {
  if (!a1) {
    const lista = enEtapa(['recibido']);
    if (!lista.length) return vacio('No hay tankers esperando muestreo.');
    const b = lista.slice(0, 10).map(t => ({ t: etiqueta(t), d: '/avisarcalidad ' + t.tanker_numero }));
    return salir('<b>Reenviar aviso a Calidad</b> — ¿qué tanker?\n(Al elegirlo se manda el correo.)', b.concat([CANCELAR]));
  }
}

// --- Documentacion incompleta
if (accion === 'doc') {
  const lista = enEtapa(['recibido', 'muestreado', 'aprobado', 'on_hold', 'asignado']);
  const b = lista.slice(0, 10).map(t => ({ t: etiqueta(t), d: '/documentacion ' + t.tanker_numero }));
  return salir('<b>Pedir documentación al transportista</b>\n(Al elegir el tanker se manda el correo.)\n\n' +
               'Si el tanker aún no está registrado, escribe su número así:\n<code>/documentacion 74</code>',
               b.concat([CANCELAR]));
}

// --- Danos: necesitan descripcion escrita
if (accion === 'dano' || accion === 'danodesc') {
  const desc = accion === 'dano';
  if (!a1) {
    const lista = enEtapa(desc ? ['recibido', 'muestreado', 'aprobado', 'on_hold', 'asignado'] : ['asignado']);
    if (!lista.length) return vacio(desc ? 'No hay tankers en proceso.' : 'No hay tankers con silo asignado.');
    const { b, nota } = listaTankers(lista, accion);
    return salir('<b>' + (desc ? 'Daño mecánico' : 'Daño en descarga') + '</b> — ¿qué tanker?' + nota, b.concat([CANCELAR]));
  }
  const tk = esc(a1);
  if (desc) {
    return vacio('<b>Daño mecánico del tanker ' + tk + '</b>\n\n' +
                 '1. Escribe la descripción (toca para copiar y complétala):\n<code>/dano ' + tk + ' </code>\n\n' +
                 '2. Manda cada foto con el pie <code>/fotodano</code>\n\n' +
                 '3. Cuando estén todas: <code>/enviardano</code>');
  }
  return vacio('<b>Daño en descarga del tanker ' + tk + '</b>\n\n' +
               'Escribe la descripción (toca para copiar y complétala):\n<code>/danodescarga ' + tk + ' </code>');
}

// --- Eliminar tanker: lista -> /eliminatanker (que ya pide confirmar con boton)
if (accion === 'eliminar') {
  const vivos = enEtapa(['recibido', 'muestreado', 'aprobado', 'on_hold', 'rechazado', 'asignado']);
  const ultimos = tankers.filter(t => String(t.etapa) === 'descargado')
    .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0)).slice(0, 3);
  const b = vivos.concat(ultimos).slice(0, 10).map(t => ({ t: etiqueta(t, t.etapa), d: '/eliminatanker ' + t.tanker_numero }));
  if (!b.length) return vacio('No hay tankers para eliminar.');
  return salir('<b>Eliminar tanker</b> — ¿cuál?\n(Antes de borrar te enseño qué se borraría y pido confirmación.)',
               b.concat([CANCELAR]));
}

return salir('No conozco esa opción del menú.', [MENU]);
