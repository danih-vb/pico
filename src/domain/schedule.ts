import { addDays, diffDays, mod, monthKey, endOfMonth, startOfMonth } from './dates';
import type { ISODate } from './dates';
import type { DayStatus, ScheduleConfig } from './types';

/** Status "puro" do ciclo (sem ajustes). O ciclo começa na folga âncora. */
export function baseStatus(date: ISODate, cfg: ScheduleConfig): DayStatus {
  // escala mensal do papel (X = folga) vence o ciclo automático
  const m = cfg.monthly?.[monthKey(date)];
  if (m) return m.off.includes(date) ? 'off' : 'work';
  const cycle = cfg.work + cfg.off;
  const pos = mod(diffDays(date, cfg.anchorOff), cycle);
  return pos < cfg.off ? 'off' : 'work';
}

/** Status final: ajuste manual vence o cálculo automático. */
export function statusFor(date: ISODate, cfg: ScheduleConfig): DayStatus {
  if (cfg.bought?.includes(date)) return 'work'; // folga comprada: você trabalha
  return cfg.overrides[date] ?? baseStatus(date, cfg);
}

/** Primeira folga a partir de `from` (inclusive). */
export function nextDayOff(from: ISODate, cfg: ScheduleConfig, limit = 90): ISODate | null {
  for (let i = 0; i < limit; i++) {
    const d = addDays(from, i);
    if (statusFor(d, cfg) === 'off') return d;
  }
  return null;
}

/** Quantos dias de trabalho seguidos até a próxima folga (incluindo hoje se for trabalho). */
export function daysUntilOff(from: ISODate, cfg: ScheduleConfig): number | null {
  const next = nextDayOff(from, cfg);
  return next === null ? null : diffDays(next, from);
}

/** Troca: `give` passa a ser folga e `take` passa a ser trabalho (ou o inverso se já invertido). */
export function swapDays(cfg: ScheduleConfig, workToOff: ISODate, offToWork: ISODate): ScheduleConfig {
  return {
    ...cfg,
    overrides: { ...cfg.overrides, [workToOff]: 'off', [offToWork]: 'work' },
  };
}

/** Define o status de um dia manualmente; se igual ao automático, remove o ajuste. */
export function setOverride(cfg: ScheduleConfig, date: ISODate, status: DayStatus): ScheduleConfig {
  const overrides = { ...cfg.overrides };
  if (baseStatus(date, cfg) === status) delete overrides[date];
  else overrides[date] = status;
  return { ...cfg, overrides };
}

/** Recalcula a âncora a partir de uma folga real informada pelo usuário. */
export function withAnchor(cfg: ScheduleConfig, offDate: ISODate): ScheduleConfig {
  return { ...cfg, anchorOff: offDate, overrides: {}, configured: true };
}

export interface MonthSummary {
  workDays: number;
  offDays: number;
  adjusted: number;
}

export function monthSummary(date: ISODate, cfg: ScheduleConfig): MonthSummary {
  const start = startOfMonth(date);
  const end = endOfMonth(date);
  const n = diffDays(end, start) + 1;
  let workDays = 0;
  let offDays = 0;
  let adjusted = 0;
  for (let i = 0; i < n; i++) {
    const d = addDays(start, i);
    if (monthKey(d) !== monthKey(date)) break;
    if (statusFor(d, cfg) === 'work') workDays++;
    else offDays++;
    if (cfg.overrides[d]) adjusted++;
  }
  return { workDays, offDays, adjusted };
}
