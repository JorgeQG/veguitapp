const day = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Santiago' });
const weekday = new Intl.DateTimeFormat('es-CL', { weekday: 'long', timeZone: 'America/Santiago' });
export const fmtDay = (d: string) => day.format(new Date(`${d}T00:00:00Z`)).replace(',', '');
export const fmtTime = (ts: string) => time.format(new Date(ts));
export const fmtCutoff = (ts: string) => `${weekday.format(new Date(ts))} a las ${fmtTime(ts)}`;
export const ago = (ts: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 1000));
  return s < 60 ? 'hace menos de 1 min' : s < 3600 ? `hace ${Math.round(s / 60)} min` : `hace ${Math.round(s / 3600)} h`;
};
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Orden alfabético en español: la Ñ va después de la N. */
export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es');
/** Sin tildes ni mayúsculas, para buscar. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
