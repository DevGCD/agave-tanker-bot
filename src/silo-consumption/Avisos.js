// Un item por persona a avisar. Sin texto (nada nuevo) no se manda nada.
const r = $('Calcular consumos').all()[0].json;
if (!r.text) return [];
return r.avisarA.map(chatId => ({ json: { chatId, text: r.text } }));
