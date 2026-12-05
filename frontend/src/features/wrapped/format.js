// Formato para el Resumen. Fechas en el calendario del producto (Europe/Madrid).
export const STORY_TIME_ZONE = 'Europe/Madrid';
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const numberFmt = new Intl.NumberFormat('es-ES');
const PARTS = new Intl.DateTimeFormat('en-CA', { timeZone: STORY_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

export const formatNumber = (n) => numberFmt.format(Math.round(Number(n) || 0));
export const minutesOf = (ms) => Math.floor(Math.max(0, Number(ms) || 0) / 60000);

export function formatListened(ms) {
  const n = Math.max(0, Number(ms) || 0);
  if (n < 60000) {
    const s = Math.round(n / 1000);
    return { value: formatNumber(s), raw: s, unit: s === 1 ? 'segundo' : 'segundos' };
  }
  const m = minutesOf(n);
  return { value: formatNumber(m), raw: m, unit: m === 1 ? 'minuto' : 'minutos' };
}

export function formatMinutesShort(ms) {
  const m = minutesOf(ms);
  return m >= 1 ? `${formatNumber(m)} min` : `${Math.round((Number(ms) || 0) / 1000)} s`;
}

export const plural = (n, one, many) => `${formatNumber(n)} ${Number(n) === 1 ? one : many}`;

export function formatInstantDate(isoValue, { year = true } = {}) {
  const d = new Date(isoValue);
  if (!isoValue || !Number.isFinite(d.getTime())) return '';
  const p = {};
  for (const x of PARTS.formatToParts(d)) p[x.type] = Number(x.value);
  return `${p.day} de ${MONTHS[p.month - 1]}${year ? ` de ${p.year}` : ''}`;
}

export function formatDayKey(key, { year = true } = {}) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
  return m ? `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]}${year ? ` de ${m[1]}` : ''}` : '';
}

export function formatMonthKey(key, { year = true } = {}) {
  const m = /^(\d{4})-(\d{2})$/.exec(key || '');
  return m ? `${MONTHS[Number(m[2]) - 1]}${year ? ` de ${m[1]}` : ''}` : '';
}

export const hourLabel = (h) => `${String(h).padStart(2, '0')}:00`;

export function periodTitle(period) {
  if (!period) return '';
  return period.type === 'all' ? 'Histórico' : String(period.year);
}

export const storyTitle = (period) => (period && period.type === 'all' ? 'Tu historia en música' : 'Tu año en música');

export function periodRangeLabel(period, historyStart) {
  if (!period) return '';
  if (period.type === 'all') return historyStart ? `Desde el ${formatInstantDate(historyStart)}` : 'Todo tu historial';
  if (period.type === 'ytd') return `Del 1 de enero al ${formatDayKey(period.lastDay)}`;
  return `Del 1 de enero al 31 de diciembre de ${period.year}`;
}

export function initialsOf(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  return (words.slice(0, 2).map(w => Array.from(w)[0]).join('') || '♪').toUpperCase();
}
