// Resumen para quien capturo los parametros. Avisa si alguna escritura fallo,
// en vez de dar el guardado por bueno (auditoria F-01).
const c = $('Preparar cierre muestreo').all()[0].json;
const ft = $('Preparar fila tracker').all()[0].json || {};
const excel = $('Escribir parametros en Excel').all()[0].json || {};
const trk = $('Escribir tracker A-D').all()[0].json || {};

let t = c.resumen;

if (!excel.address) {
  t += '\n\n<b>OJO: no se pudo escribir el registro interno.</b>';
}

if (ft.trackerError || !trk.address) {
  t += '\n\n<b>OJO: no se pudo escribir el tracker de Calidad.</b> ' +
       String(ft.motivoTracker || 'revisa el archivo');
} else {
  t += '\n\nTracker de Calidad: fila ' + ft.trackerFila + '.';
}

return [{ json: { chatId: c.chatId, texto: t } }];
