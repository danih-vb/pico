import { addDays, diffDays, endOfMonth, mod, monthKey, weekStart, WEEK_START_DOW } from './dates';
import type { ISODate } from './dates';
import { statusFor } from './schedule';
import type { ScheduleConfig, Session, VoucherConfig, WatchEntry } from './types';

export interface VoucherStatus {
  used: number;
  remaining: number;
  daysLeftInMonth: number;
  /** true quando sobram vouchers e o mês está acabando */
  alert: boolean;
}

/** Vouchers não acumulam: conta só os usados no mês corrente. */
export function voucherStatus(entries: WatchEntry[], cfg: VoucherConfig, today: ISODate): VoucherStatus {
  const month = monthKey(today);
  const used = entries.filter((e) => e.kind === 'voucher' && monthKey(e.date) === month).reduce((a, e) => a + (e.vouchers ?? 1), 0);
  const remaining = Math.max(0, cfg.perMonth - used);
  const daysLeftInMonth = diffDays(endOfMonth(today), today);
  return { used, remaining, daysLeftInMonth, alert: remaining > 0 && daysLeftInMonth <= cfg.alertDays };
}

/** Data do filme semanal naquela semana (quinta a quarta). */
export function weeklyDate(today: ISODate, cfg: VoucherConfig): ISODate {
  const ws = weekStart(today);
  return cfg.weeklyOverrides[ws] ?? addDays(ws, mod(cfg.weeklyDow - WEEK_START_DOW, 7));
}

export interface WeeklyStatus {
  date: ISODate;
  done: boolean;
  /** a data planejada cai em dia de trabalho? */
  conflictsWithWork: boolean;
  /** folga da semana mais próxima, se houver conflito */
  suggestion: ISODate | null;
}

export function weeklyStatus(
  entries: WatchEntry[],
  cfg: VoucherConfig,
  schedule: ScheduleConfig,
  today: ISODate,
): WeeklyStatus {
  const ws = weekStart(today);
  const date = weeklyDate(today, cfg);
  const done = entries.some((e) => e.kind === 'semanal' && weekStart(e.date) === ws);
  const conflictsWithWork = statusFor(date, schedule) === 'work';
  let suggestion: ISODate | null = null;
  if (conflictsWithWork) {
    let best = Infinity;
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i);
      if (statusFor(d, schedule) === 'off' && Math.abs(diffDays(d, date)) < best) {
        best = Math.abs(diffDays(d, date));
        suggestion = d;
      }
    }
  }
  return { date, done, conflictsWithWork, suggestion };
}

/** Texto pronto com os pontos "fora do padrão" para levar à gerência. */
export function managementReport(entries: WatchEntry[]): string {
  const flagged = entries.filter((e) => e.flagged || e.observation);
  if (flagged.length === 0) return 'Sem observações fora do padrão registradas.';
  return flagged
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => `• ${e.date} — ${e.title}${e.observation ? `: ${e.observation}` : ''}`)
    .join('\n');
}

export const COMPANY_LABEL: Record<NonNullable<WatchEntry['company']>, string> = {
  sozinho: 'Fui sozinha(o)',
  acompanhante: 'Fui com alguém',
  presente: 'Dei para alguém',
};

/** Filmes com sessão no dia e, para um filme, os horários (com sala e versão) — alimenta os combos. */
export function moviesOfDay(sessions: Session[], date: ISODate): string[] {
  return [...new Set(sessions.filter((s) => s.date === date).map((s) => s.movie))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
export function sessionsOfMovie(sessions: Session[], date: ISODate, movie: string): Session[] {
  return sessions.filter((s) => s.date === date && s.movie === movie).sort((a, b) => a.time.localeCompare(b.time));
}
export const sessionLabel = (s: Session) => `${s.time} · ${s.room}${s.version ? ` · ${s.version}` : ''}`;

/** Quantos vouchers a escolha consome por padrão: com acompanhante = 2; sozinho ou presente = 1. */
export const defaultVouchers = (c: NonNullable<WatchEntry['company']>): 1 | 2 => (c === 'acompanhante' ? 2 : 1);
