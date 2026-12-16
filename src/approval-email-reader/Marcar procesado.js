const e = $('Aplicar estatus').all()[0].json;
return [{ json: {
  message_id: e.messageId,
  fecha: e.received || new Date().toISOString(),
  remitente: e.sender || '',
  asunto: e.subject || '',
  tanker_numero: (e.tankers || []).join(', '),
  status_detectado: e.status + (e.simulacion ? ' (simulacion)' : ''),
} }];
