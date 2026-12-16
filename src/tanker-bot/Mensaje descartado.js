const ctx = $('Autorizar y enrutar').all()[0].json;
return [{ json: { chatId: ctx.chatId,
  texto: 'Descartado. No registre nada.\n\nManda /nuevotanker con otra foto cuando quieras.' } }];
