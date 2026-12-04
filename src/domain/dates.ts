/** Utilidades de data. Datas são strings ISO "YYYY-MM-DD" (sem fuso) para evitar bugs de horário de verão. */
export type ISODate = string;

const MS_DAY = 86_400_000;

export const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const WEEKDAYS_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const MONTHS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export const mod = (a: number, n: number) => ((a % n) + n) % n;

const pad = (n: number) => String(n).padStart(2, '0');

export function toUTC(d: ISODate): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

export function fromUTC(ms: number): ISODate {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export const addDays = (d: ISODate, n: number): ISODate => fromUTC(toUTC(d) + n * MS_DAY);

/** a - b em dias. */
export const diffDays = (a: ISODate, b: ISODate): number => Math.round((toUTC(a) - toUTC(b)) / MS_DAY);

/** 0 = domingo ... 6 = sábado */
export const dow = (d: ISODate): number => new Date(toUTC(d)).getUTCDay();

export function todayISO(now: Date = new Date()): ISODate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const monthKey = (d: ISODate): string => d.slice(0, 7);

export function endOfMonth(d: ISODate): ISODate {
  const [y, m] = d.split('-').map(Number);
  return fromUTC(Date.UTC(y, m, 0));
}

export function startOfMonth(d: ISODate): ISODate {
  return `${d.slice(0, 7)}-01`;
}

/** Semana do cinema: começa na QUINTA (dia em que saem os lançamentos e a nova programação). */
export const WEEK_START_DOW = 4;
export function weekStart(d: ISODate, startDow = WEEK_START_DOW): ISODate {
  return addDays(d, -mod(dow(d) - startDow, 7));
}

export function formatBR(d: ISODate): string {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

export function formatLong(d: ISODate): string {
  const [, m, day] = d.split('-').map(Number);
  return `${WEEKDAYS_LONG[dow(d)]}, ${day} de ${MONTHS[m - 1]}`;
}

/** "HH:MM" -> minutos desde 00:00 */
export function timeToMin(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

export function minToTime(min: number): string {
  return `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
}
