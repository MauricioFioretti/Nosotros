export const ANIMOS = {
  hablar: { boton: 'Ya puedo hablar', dice: 'Ya puedo hablar.' },
  empezar: { boton: 'Quiero arreglarlo, no sé cómo empezar', dice: 'Quiero arreglarlo, pero no sé cómo empezar.' },
  triste: { boton: 'Estoy triste, no es enojo', dice: 'Estoy triste, no es enojo.' },
  quiero: { boton: 'Sigo con bronca, pero te quiero', dice: 'Sigo con bronca, pero te quiero y no me voy a ningún lado.' },
};
export const FRANJAS = { m: 'a la mañana', t: 'a la tarde', n: 'a la noche' };
const FIN = { m: 12, t: 19, n: 23 };

export const lugares = (nombres) => ({
  casa1: `En lo de ${nombres[0]}`, casa2: `En lo de ${nombres[1]}`, plaza: 'En una plaza', cafe: 'En un café', caminar: 'Salir a caminar',
});

const H = 3600e3, DIA = 24 * H; // Todo en hora argentina (UTC-3), igual que el servidor
export const diaDe = (ts) => new Date(ts - 3 * H).toISOString().slice(0, 10);
const formato = (dia, o) => new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', ...o }).format(new Date(dia + 'T12:00:00Z'));

export function nombreDia(dia, ahora) {
  if (dia === diaDe(ahora)) return 'hoy';
  if (dia === diaDe(ahora + DIA)) return 'mañana';
  if (dia === diaDe(ahora - DIA)) return 'ayer';
  return 'el ' + formato(dia, { weekday: 'long', day: 'numeric' }).replace(',', '');
}
export const fechaCorta = (ts) => formato(diaDe(ts), { day: 'numeric', month: 'long' });
export const turno = (t, ahora) => { const [d, f] = t.split('|'); return `${nombreDia(d, ahora)} ${FRANJAS[f]}`; };
export const diaMas = (ts, n) => diaDe(ts + n * DIA);
export const terminoTurno = (t, ahora) => { const [d, f] = t.split('|'); return Date.parse(`${d}T${FIN[f]}:00:00-03:00`) <= ahora; };
export const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
