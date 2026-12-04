import { WEEKDAYS_LONG, addDays, dow, formatBR, formatLong, timeToMin } from './dates';
import type { ISODate } from './dates';
import { causeCounts, causeLabel } from './feedback';
import { statusFor } from './schedule';
import { accuracy, dayStress, hourlyProfile, levelOf, LEVEL_LABEL, scoreSession, sessionsOfDay, verdictOf } from './stress';
import type { DayStress, HourScore, SessionScore, StressLevel } from './stress';
import { upcomingPremieres } from './catalog';
import type { Assignment, ModelState, Movie, ScheduleConfig, Session, StressFeedback } from './types';

export const PEAK_THRESHOLD = 60; // "Puxado" ou pior

export interface ReportContext {
  sessions: Session[];
  movies: Map<string, Movie>;
  movieList: Movie[];
  model: ModelState;
  schedule: ScheduleConfig;
  assignments: Record<ISODate, Assignment>;
  feedback: StressFeedback[];
}

export interface PeakWindow {
  /** primeira hora do pico (ex.: 18) */
  startHour: number;
  /** hora seguinte à última (ex.: 21 → pico das 18h às 21h) */
  endHour: number;
  score: number;
  level: StressLevel;
  /** filmes com sessão começando na janela */
  movies: string[];
  sessions: number;
}

const hhmm = (h: number) => `${String(h).padStart(2, '0')}h`;
export const windowLabel = (w: { startHour: number; endHour: number }) => `${hhmm(w.startHour)}–${hhmm(w.endHour)}`;

/** Agrupa horas consecutivas com score ≥ limite em janelas de pico. */
export function peakWindows(profile: HourScore[], day: Session[], threshold = PEAK_THRESHOLD): PeakWindow[] {
  const out: PeakWindow[] = [];
  let cur: HourScore[] = [];
  const flush = () => {
    if (cur.length === 0) return;
    const start = cur[0].hour;
    const end = cur[cur.length - 1].hour + 1;
    const score = Math.max(...cur.map((h) => h.score));
    const movies = [...new Set(day.filter((s) => { const m = timeToMin(s.time); return m >= start * 60 && m < end * 60; }).map((s) => s.movie))];
    out.push({ startHour: start, endHour: end, score, level: levelOf(score), movies, sessions: cur.reduce((a, h) => a + h.sessions, 0) });
    cur = [];
  };
  for (const h of profile) {
    if (h.sessions > 0 && h.score >= threshold) cur.push(h);
    else flush();
  }
  flush();
  return out.sort((a, b) => b.score - a.score);
}

/* ---------------- Diário ---------------- */

export interface DailyReport {
  date: ISODate;
  off: boolean;
  assignment?: Assignment;
  stress: DayStress;
  hourly: HourScore[];
  peaks: PeakWindow[];
  /** maior movimento do dia, mesmo que abaixo do limite de "pico" */
  busiest: HourScore | null;
  topSessions: SessionScore[];
  feedback?: StressFeedback;
  premieres: Movie[];
}

export function buildDailyReport(date: ISODate, ctx: ReportContext): DailyReport {
  const day = sessionsOfDay(ctx.sessions, date);
  const hourly = hourlyProfile(ctx.sessions, date, ctx.movies, ctx.model);
  const active = hourly.filter((h) => h.sessions > 0);
  const busiest = active.length ? active.reduce((a, b) => (b.score > a.score ? b : a)) : null;
  const topSessions = day
    .map((s) => scoreSession(s, day, ctx.movies, ctx.model))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return {
    date,
    off: statusFor(date, ctx.schedule) === 'off',
    assignment: ctx.assignments[date],
    stress: dayStress(ctx.sessions, date, ctx.movies, ctx.model),
    hourly,
    peaks: peakWindows(hourly, day),
    busiest,
    topSessions,
    feedback: ctx.feedback.find((f) => f.date === date),
    premieres: upcomingPremieres(ctx.movieList, date, 0).filter((m) => m.releaseDate === date),
  };
}

export function dailyReportText(r: DailyReport): string {
  const L: string[] = [];
  L.push(`RELATÓRIO DO DIA — ${formatLong(r.date)} (${formatBR(r.date)})`);
  L.push(r.off ? 'Dia de folga.' : r.assignment ? `Função: ${r.assignment.role === 'caixa' ? `caixa ${r.assignment.caixa ?? ''}`.trim() : r.assignment.role}` : 'Função não informada.');
  if (r.stress.sessions === 0) {
    L.push('Sem sessões cadastradas para este dia.');
  } else {
    L.push(`Estresse previsto: ${r.stress.score} (${LEVEL_LABEL[r.stress.level]}) · ${r.stress.sessions} sessões`);
    if (r.premieres.length) L.push(`Estreia hoje: ${r.premieres.map((m) => m.title).join(', ')}`);
    if (r.peaks.length) {
      L.push('Picos:');
      r.peaks.forEach((p) => L.push(`  • ${windowLabel(p)} — ${LEVEL_LABEL[p.level]} (${p.score}) — ${p.movies.join(', ') || 'sessões terminando'}`));
    } else if (r.busiest) {
      L.push(`Sem pico relevante; maior movimento por volta das ${hhmm(r.busiest.hour)} (${r.busiest.score}).`);
    }
    if (r.topSessions.length) {
      L.push('Sessões que mais pesam:');
      r.topSessions.forEach((t) => L.push(`  • ${t.session.time} ${t.session.movie} (${t.score}): ${t.reasons.join('; ')}`));
    }
  }
  if (r.feedback) {
    const f = r.feedback;
    L.push(`Realidade: ${f.actual} — previsão ${verdictOf(f.predicted, f.actual)} (previsto ${f.predicted}).`);
    if (f.peakHours?.length) L.push(`Pico real: ${f.peakHours.map(hhmm).join(', ')}`);
    if (f.ticketSales || f.snackSales) L.push(`Venda presencial de ingressos: ${f.ticketSales ?? '—'} · bomboniere avulsa: ${f.snackSales ?? '—'}`);
    if (f.causes?.length) L.push(`Causas: ${f.causes.map(causeLabel).join('; ')}`);
    if (f.note) L.push(`Observação: ${f.note}`);
  }
  return L.join('\n');
}

/* ---------------- Semanal ---------------- */

export interface WeeklyDay {
  date: ISODate;
  off: boolean;
  stress: DayStress;
  peaks: PeakWindow[];
  hasFeedback: boolean;
}

export interface RecurringSlot {
  hour: number;
  /** em quantos dias de trabalho esse horário foi "pico" */
  days: number;
  avgScore: number;
}

export interface WeeklyReport {
  weekStart: ISODate;
  weekEnd: ISODate;
  days: WeeklyDay[];
  workDays: number;
  avgWorkStress: number | null;
  hardDays: number;
  hardest: WeeklyDay | null;
  easiest: WeeklyDay | null;
  strongestPeak: { date: ISODate; peak: PeakWindow } | null;
  recurring: RecurringSlot[];
  premieres: Movie[];
  feedbackCount: number;
  accuracy: ReturnType<typeof accuracy>;
  verdicts: { acertou: number; subestimou: number; superestimou: number };
  causes: { id: string; label: string; count: number }[];
}

export function buildWeeklyReport(weekStart: ISODate, ctx: ReportContext): WeeklyReport {
  const days: WeeklyDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    const hourly = hourlyProfile(ctx.sessions, date, ctx.movies, ctx.model);
    const day = sessionsOfDay(ctx.sessions, date);
    return {
      date,
      off: statusFor(date, ctx.schedule) === 'off',
      stress: dayStress(ctx.sessions, date, ctx.movies, ctx.model),
      peaks: peakWindows(hourly, day),
      hasFeedback: ctx.feedback.some((f) => f.date === date),
    };
  });

  const work = days.filter((d) => !d.off);
  const withData = work.filter((d) => d.stress.sessions > 0);
  const avg = withData.length ? Math.round(withData.reduce((a, d) => a + d.stress.score, 0) / withData.length) : null;
  const hardest = withData.length ? withData.reduce((a, b) => (b.stress.score > a.stress.score ? b : a)) : null;
  const easiest = withData.length ? withData.reduce((a, b) => (b.stress.score < a.stress.score ? b : a)) : null;

  let strongest: WeeklyReport['strongestPeak'] = null;
  for (const d of work) for (const p of d.peaks) if (!strongest || p.score > strongest.peak.score) strongest = { date: d.date, peak: p };

  // Horários que viram pico repetidamente nos dias de trabalho.
  const slot = new Map<number, { days: number; sum: number }>();
  for (const d of withData) {
    for (const h of hourlyProfile(ctx.sessions, d.date, ctx.movies, ctx.model)) {
      if (h.sessions > 0 && h.score >= PEAK_THRESHOLD) {
        const s = slot.get(h.hour) ?? { days: 0, sum: 0 };
        slot.set(h.hour, { days: s.days + 1, sum: s.sum + h.score });
      }
    }
  }
  const recurring = [...slot.entries()]
    .map(([hour, s]) => ({ hour, days: s.days, avgScore: Math.round(s.sum / s.days) }))
    .filter((s) => s.days >= 2)
    .sort((a, b) => b.days - a.days || b.avgScore - a.avgScore)
    .slice(0, 3);

  const weekEnd = addDays(weekStart, 6);
  const fbs = ctx.feedback.filter((f) => f.date >= weekStart && f.date <= weekEnd);
  const verdicts = { acertou: 0, subestimou: 0, superestimou: 0 };
  fbs.forEach((f) => { verdicts[verdictOf(f.predicted, f.actual)]++; });

  return {
    weekStart,
    weekEnd,
    days,
    workDays: work.length,
    avgWorkStress: avg,
    hardDays: withData.filter((d) => d.stress.score >= PEAK_THRESHOLD).length,
    hardest,
    easiest,
    strongestPeak: strongest,
    recurring,
    premieres: upcomingPremieres(ctx.movieList, weekStart, 6).filter((m) => m.releaseDate! >= weekStart && m.releaseDate! <= weekEnd),
    feedbackCount: fbs.length,
    accuracy: accuracy(fbs),
    verdicts,
    causes: causeCounts(fbs),
  };
}

export function weeklyReportText(r: WeeklyReport): string {
  const L: string[] = [];
  L.push(`RELATÓRIO DA SEMANA — ${formatBR(r.weekStart)} a ${formatBR(r.weekEnd)}`);
  L.push(`Dias de trabalho: ${r.workDays}${r.avgWorkStress !== null ? ` · estresse médio previsto ${r.avgWorkStress} (${LEVEL_LABEL[levelOf(r.avgWorkStress)]}) · ${r.hardDays} dia(s) puxado(s)` : ' · sem sessões cadastradas'}`);
  if (r.hardest) L.push(`Dia mais pesado: ${WEEKDAYS_LONG[dow(r.hardest.date)]} ${formatBR(r.hardest.date)} (${r.hardest.stress.score})`);
  if (r.easiest && r.easiest !== r.hardest) L.push(`Dia mais leve: ${WEEKDAYS_LONG[dow(r.easiest.date)]} ${formatBR(r.easiest.date)} (${r.easiest.stress.score})`);
  if (r.strongestPeak) L.push(`Pico mais forte: ${WEEKDAYS_LONG[dow(r.strongestPeak.date)]} ${windowLabel(r.strongestPeak.peak)} (${r.strongestPeak.peak.score}) — ${r.strongestPeak.peak.movies.join(', ')}`);
  if (r.recurring.length) L.push(`Horários que se repetem: ${r.recurring.map((s) => `${hhmm(s.hour)} (${s.days} dias)`).join(', ')}`);
  if (r.premieres.length) L.push(`Estreias na semana: ${r.premieres.map((m) => `${m.title} (${formatBR(m.releaseDate!)})`).join(', ')}`);
  L.push('');
  L.push('Dia a dia:');
  r.days.forEach((d) => {
    const body = d.off ? 'folga' : d.stress.sessions === 0 ? 'sem sessões' : `${d.stress.score} ${LEVEL_LABEL[d.stress.level]}${d.peaks[0] ? ` · pico ${windowLabel(d.peaks[0])}` : ''}`;
    L.push(`  ${WEEKDAYS_LONG[dow(d.date)].padEnd(8)} ${formatBR(d.date)}  ${body}`);
  });
  if (r.feedbackCount) {
    L.push('');
    L.push(`Previsão x realidade: ${r.verdicts.acertou} acerto(s), ${r.verdicts.subestimou} subestimado(s), ${r.verdicts.superestimou} superestimado(s) em ${r.feedbackCount} dia(s) · erro médio ${r.accuracy.meanAbsError} pts`);
    if (r.causes.length) L.push(`Causas mais citadas: ${r.causes.slice(0, 4).map((c) => `${c.label} (${c.count}x)`).join('; ')}`);
  }
  return L.join('\n');
}
