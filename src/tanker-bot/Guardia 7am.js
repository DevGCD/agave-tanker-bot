// Guarda del reporte automatico: solo deja pasar la corrida que sea de verdad las 7:00 en
// TIMEZONE, de lunes a viernes. El disparador del workflow debe cubrir esa hora.
const TIMEZONE = 'Etc/UTC'; // Cambia por la zona IANA de tu planta.
const partes = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE, weekday: 'short', hour: 'numeric', hour12: false,
}).formatToParts(new Date());
const dia = partes.find(p => p.type === 'weekday').value;
const hora = Number(partes.find(p => p.type === 'hour').value) % 24;
if (dia === 'Sat' || dia === 'Sun' || hora !== 7) return [];
return [{ json: { auto: true } }];
