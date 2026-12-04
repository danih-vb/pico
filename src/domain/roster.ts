import { addDays } from './dates';
import type { ISODate } from './dates';
import { baseStatus, setOverride, withAnchor } from './schedule';
import type { Assignment, DayRoster, ScheduleConfig } from './types';

/** Horário de entrada da equipe (do papel semanal). */
export const ENTRY_WEEKDAY = '14:00';
export const ENTRY_WEEKEND = '13:00';
export const entryTime = (date: ISODate, holiday = false, fromRoster?: string) => {
  if (fromRoster) return fromRoster;
  const d = new Date(`${date}T12:00:00Z`).getUTCDay();
  return holiday || d === 0 || d === 6 ? ENTRY_WEEKEND : ENTRY_WEEKDAY;
};

export const normName = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const MONTHS: Record<string, number> = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const pad = (n: number) => String(n).padStart(2, '0');
const splitNames = (s: string) => s.split(/[/,;]|\s+e\s+/i).map((x) => x.trim()).filter(Boolean);

/**
 * Lê a escala semanal colada como texto, no jeito do papel:
 *   Quinta 12/11            (ou "12/nov")
 *   Cx01 Isack
 *   Cx02 Ana
 *   Apoio Amanda            (vários: "Pedro / Amanda")
 *   Folga Barbara / Daniel
 *   Entrada 13:30           (opcional: horário de entrada do dia, definido pelas sessões)
 * O ano vem do texto ("de 2026") ou de `refYear`.
 */
export interface RosterExtras {
  /** limpeza do setor: área → pessoa */
  cleaning: Record<string, string>;
  /** equipes de caixa: "Caixa 01" → pessoas */
  teams: Record<string, string[]>;
}

export function parseRosterText(text: string, refYear: number): { days: Record<ISODate, DayRoster>; errors: string[]; extras: RosterExtras } {
  const year = Number(/\b(20\d\d)\b/.exec(text)?.[1] ?? refYear);
  const days: Record<ISODate, DayRoster> = {};
  const errors: string[] = [];
  const extras: RosterExtras = { cleaning: {}, teams: {} };
  let mode: 'days' | 'clean' | 'teams' = 'days';
  let cur: DayRoster | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^limpeza/i.test(line)) { mode = 'clean'; cur = null; continue; }
    if (/^equipes?\s+de\s+caixa/i.test(line)) { mode = 'teams'; cur = null; continue; }
    if (mode === 'clean') {
      const m = /^(.+?)\s*[:\-]?\s+([A-Za-zÀ-ÿ]+)$/.exec(line);
      if (m) extras.cleaning[m[1].trim()] = m[2];
      continue;
    }
    if (mode === 'teams') {
      const m = /^(?:cx|caixa)\s*0?(\d)\s*[:\-]?\s*(.*)$/i.exec(line);
      const names = m ? splitNames(m[2]) : [];
      if (m && names.length) extras.teams[`Caixa 0${m[1]}`] = names;
      continue;
    }
    const head = /(\d{1,2})\s*\/\s*(\d{1,2}|[a-zç]{3})/i.exec(line);
    const isLabel = /^(cx|caixa|apoio|folga|entrada)/i.test(line);
    if (head && !isLabel) {
      const day = Number(head[1]);
      const month = /^\d+$/.test(head[2]) ? Number(head[2]) : MONTHS[head[2].toLowerCase().slice(0, 3)];
      if (!month || month > 12 || day > 31) { errors.push(`Data não entendida: "${line}"`); cur = null; continue; }
      cur = { cx: {}, apoio: [], folga: [] };
      days[`${year}-${pad(month)}-${pad(day)}`] = cur;
      continue;
    }
    if (!cur) continue;
    const cx = /^(?:cx|caixa)\s*0?(\d)\s*[:\-]?\s*(.*)$/i.exec(line);
    if (cx) {
      const names = splitNames(cx[2]);
      if (names.length) cur.cx[`Cx0${cx[1]}`] = names;
      continue;
    }
    const ap = /^apoio\s*[:\-]?\s*(.*)$/i.exec(line);
    if (ap) { cur.apoio.push(...splitNames(ap[1])); continue; }
    const en = /^entrada\s*[:\-]?\s*(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?\s*$/i.exec(line);
    if (en) { cur.entry = `${pad(Number(en[1]))}:${en[2] ?? '00'}`; continue; }
    const fo = /^folga\s*[:\-]?\s*(.*)$/i.exec(line);
    if (fo) { cur.folga.push(...splitNames(fo[1])); continue; }
  }
  return { days, errors, extras };
}

export type MyDay = { kind: 'off' } | { kind: 'cx'; caixa: string } | { kind: 'apoio' } | { kind: 'absent' };

export function myDay(r: DayRoster | undefined, name: string): MyDay {
  if (!r || !name.trim()) return { kind: 'absent' };
  const me = normName(name);
  const is = (n: string) => normName(n) === me;
  if (r.folga.some(is)) return { kind: 'off' };
  for (const [k, names] of Object.entries(r.cx)) if (names.some(is)) return { kind: 'cx', caixa: k };
  if (r.apoio.some(is)) return { kind: 'apoio' };
  return { kind: 'absent' };
}

/** Pessoas trabalhando no dia (caixas + apoio, sem repetir nomes). */
export function staffOnDuty(r: DayRoster | undefined): number | undefined {
  if (!r) return undefined;
  const set = new Set<string>();
  for (const names of Object.values(r.cx)) names.forEach((n) => set.add(normName(n)));
  r.apoio.forEach((n) => set.add(normName(n)));
  return set.size || undefined;
}

/** Aplica a escala semanal à SUA escala: folga/trabalho (ajustes) e função do dia (caixa N / apoio). */
export function deriveFromRoster(
  days: Record<ISODate, DayRoster>,
  name: string,
  cfg: ScheduleConfig,
  assignments: Record<ISODate, Assignment>,
): { schedule: ScheduleConfig; assignments: Record<ISODate, Assignment>; found: number } {
  let schedule = cfg;
  const out = { ...assignments };
  const dates = Object.keys(days).sort();
  const mine = dates.map((d) => [d, myDay(days[d], name)] as const);
  if (!schedule.configured) {
    const firstOff = mine.find(([, m]) => m.kind === 'off');
    if (firstOff) schedule = withAnchor(schedule, firstOff[0]);
  }
  let found = 0;
  for (const [date, m] of mine) {
    if (m.kind === 'absent') continue;
    found++;
    if (m.kind === 'off') schedule = setOverride(schedule, date, 'off');
    else {
      schedule = setOverride(schedule, date, 'work');
      const prev = out[date];
      out[date] = m.kind === 'cx' ? { ...prev, role: 'caixa', caixa: m.caixa } : { ...prev, role: 'apoio', caixa: undefined };
    }
  }
  return { schedule, assignments: out, found };
}

/** Domingo de folga do mês: se a escala 5x1 já dá um domingo de folga, ok; senão você tem direito a um. */
export function sundayOff(month: string, cfg: ScheduleConfig, today: ISODate) {
  const sundays: { date: ISODate; off: boolean; past: boolean }[] = [];
  for (let d = 1; d <= 31; d++) {
    const date = `${month}-${pad(d)}`;
    const dt = new Date(`${date}T12:00:00Z`);
    if (dt.getUTCMonth() + 1 !== Number(month.slice(5))) break;
    if (dt.getUTCDay() === 0) sundays.push({ date, off: (cfg.overrides[date] ?? baseStatus(date, cfg)) === 'off', past: date < today });
  }
  const has = sundays.some((s) => s.off);
  const upcoming = sundays.filter((s) => !s.past);
  // sugestão: o domingo futuro mais perto de uma folga do ciclo (troca mínima)
  let suggestion: ISODate | null = null;
  if (!has && upcoming.length) {
    const nearOff = (date: ISODate) => {
      for (let k = 0; k <= 3; k++) {
        if (baseStatus(addDays(date, -k), cfg) === 'off' || baseStatus(addDays(date, k), cfg) === 'off') return k;
      }
      return 9;
    };
    suggestion = [...upcoming].sort((a, b) => nearOff(a.date) - nearOff(b.date) || (a.date < b.date ? -1 : 1))[0].date;
  }
  return { sundays, has, suggestion, allPast: upcoming.length === 0 };
}
