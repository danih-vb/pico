import { dow, formatBR, timeToMin } from './dates';
import type { ISODate } from './dates';
import { dayStress, moviesIndex } from './stress';
import type { HistoryDay, ModelState, Movie, Session } from './types';

/**
 * Arquiva os dias PASSADOS (antes de `today`) num registro compacto que nunca é apagado.
 * Chamado a cada sincronização e na abertura do app; sobrescreve o dia com a versão mais recente
 * (vendas reais costumam aparecer perto do fim do dia). Não mexe em dias sem sessões.
 */
export function archivePast(
  history: Record<ISODate, HistoryDay>,
  sessions: Session[],
  movies: Movie[],
  model: ModelState,
  today: ISODate,
): Record<ISODate, HistoryDay> {
  const days = new Map<ISODate, Session[]>();
  for (const s of sessions) if (s.date < today) days.set(s.date, [...(days.get(s.date) ?? []), s]);
  if (days.size === 0) return history;
  const idx = moviesIndex(movies);
  const next = { ...history };
  for (const [date, list] of days) {
    const old = history[date];
    // não troca um arquivo com vendas por outro sem vendas (ex.: sessão reimportada estimada)
    const hadSold = old?.s.some((x) => x[3] !== null);
    const hasSold = list.some((x) => x.sold !== null && x.sold !== undefined);
    if (old && hadSold && !hasSold) continue;
    const ds = dayStress(list, date, idx, model);
    const staff = list.find((x) => x.staff !== undefined)?.staff;
    next[date] = {
      s: list
        .slice()
        .sort((a, b) => a.time.localeCompare(b.time))
        .map((x) => [x.time, x.movie, x.room, x.sold ?? null, x.capacity, x.durationMin ?? 0] as HistoryDay['s'][number]),
      score: ds.score,
      peak: ds.peakHour,
      ...(staff !== undefined ? { staff } : {}),
    };
  }
  return next;
}

/** Reconstrói sessões a partir do arquivo (para reanalisar um dia antigo). */
export function sessionsFromHistory(date: ISODate, h: HistoryDay): Session[] {
  return h.s.map(([time, movie, room, sold, capacity, durationMin], i) => ({
    id: `${date}-h${i}`,
    date,
    time,
    movie,
    room,
    capacity,
    sold,
    ...(durationMin ? { durationMin } : {}),
    estimated: sold === null,
    ...(h.staff !== undefined ? { staff: h.staff } : {}),
  })) as Session[];
}

export function historyStats(history: Record<ISODate, HistoryDay>) {
  const dates = Object.keys(history).sort();
  const sessions = dates.reduce((a, d) => a + history[d].s.length, 0);
  return { days: dates.length, sessions, first: dates[0] ?? null, last: dates[dates.length - 1] ?? null };
}

const csvCell = (v: string | number | null) => {
  const t = v === null ? '' : String(v);
  return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/** CSV (separador ";") para abrir no Excel/Sheets ou usar em ciência de dados. */
export function historyCSV(history: Record<ISODate, HistoryDay>): string {
  const rows = [['data', 'dia_semana', 'hora', 'filme', 'sala', 'lugares', 'vendidos', 'ocupacao', 'duracao_min', 'equipe', 'estresse_previsto_dia', 'pico_previsto']];
  for (const d of Object.keys(history).sort()) {
    const h = history[d];
    for (const [time, movie, room, sold, cap, dur] of h.s) {
      rows.push([d, String(dow(d)), time, movie, room, String(cap), sold === null ? '' : String(sold), sold !== null && cap ? (sold / cap).toFixed(2) : '', dur ? String(dur) : '', h.staff === undefined ? '' : String(h.staff), String(h.score), h.peak === null ? '' : String(h.peak)]);
    }
  }
  return rows.map((r) => r.map(csvCell).join(';')).join('\n');
}

/** Resumo legível de um dia arquivado. */
export function describeDay(date: ISODate, h: HistoryDay): string {
  const peak = h.peak === null ? '—' : `${h.peak}h`;
  return `${formatBR(date)}: ${h.s.length} sessões, estresse previsto ${h.score}, pico ${peak}`;
}

/** Horário (min) da primeira sessão do arquivo — útil para ordenar. */
export const firstMin = (h: HistoryDay) => (h.s[0] ? timeToMin(h.s[0][0]) : 0);
