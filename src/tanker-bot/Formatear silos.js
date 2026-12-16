// Colapsa las N filas de silos en UN solo item: si no, el nodo de Telegram
// de abajo mandaria un mensaje por silo.
const rows = $input.all().map(i => i.json);
const ctx = $('Autorizar y enrutar').all()[0].json;

const lineas = rows
  .sort((a, b) => String(a.silo).localeCompare(String(b.silo)))
  .map(r => {
    const t = Number(r.tankers_actuales) || 0;
    const ct = Number(r.capacidad_tankers) || 0;
    const kg = Number(r.kg_actuales) || 0;
    const ckg = Number(r.capacidad_kg) || 0;
    const pct = ckg ? Math.round((kg / ckg) * 100) : 0;
    const libre = ckg - kg;
    const icono = t >= ct || kg >= ckg ? '[LLENO]' : (pct >= 80 ? '[CASI]' : '[OK]');
    return `${icono} <b>${r.silo}</b>\n` +
           `    tankers: ${t}/${ct}\n` +
           `    kg: ${kg.toLocaleString('en-US')} / ${ckg.toLocaleString('en-US')} (${pct}%)\n` +
           `    libre: ${libre.toLocaleString('en-US')} kg`;
  });

const text = rows.length
  ? '<b>Ocupacion de silos</b>\n\n' + lineas.join('\n\n')
  : 'No hay silos configurados.';

return [{ json: { chatId: ctx.chatId, text } }];
