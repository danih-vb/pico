import { dow, timeToMin } from './dates';
import type { ISODate } from './dates';
import type { Component, Level3, ModelState, Movie, Session, StressFeedback } from './types';
import { normTitle } from './titles';

/**
 * Modelo de estresse (heurístico e transparente — ver docs/REGRAS-DE-NEGOCIO.md).
 *
 * score da sessão (0..100) = Σ mult[c] × x[c] + viés, onde x são os componentes:
 *   occ     40 × ocupação projetada
 *   rush    até 25 (6 por sessão com início/fim a ≤15 min)
 *   hype    12 × expectativa de público
 *   night   6 se horário nobre (≥18h)
 *   weekend 8 se sex/sáb/dom
 *   walk    10 × (histórico de venda avulsa do horário − 0,5)   [aprendido do feedback]
 *
 * Os multiplicadores, o viés e o histórico de venda avulsa são ajustados pelo feedback diário.
 */

export type Period = 'manha' | 'tarde' | 'noite';
export type StressLevel = 'baixo' | 'moderado' | 'alto' | 'critico';

export const COMPONENTS: Component[] = ['occ', 'rush', 'hype', 'night', 'weekend', 'walk', 'staff', 'pattern'];

export const emptyModel = (): ModelState => ({
  mult: { occ: 1, rush: 1, hype: 1, night: 1, weekend: 1, walk: 1, staff: 1, pattern: 1 },
  bias: {},
  walkIn: {},
  peaks: {},
});

/** Completa/valida um modelo vindo do armazenamento (ou de versões antigas). */
export function normalizeModel(m?: Partial<ModelState> | null): ModelState {
  const base = emptyModel();
  return {
    mult: { ...base.mult, ...(m?.mult ?? {}) },
    bias: { ...(m?.bias ?? {}) },
    walkIn: { ...(m?.walkIn ?? {}) },
    peaks: { ...(m?.peaks ?? {}) },
  };
}

export const period = (time: string): Period => {
  const h = timeToMin(time) / 60;
  return h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite';
};

export const bucketKey = (date: ISODate, time: string) => `${dow(date)}-${period(time)}`;

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));

export function levelOf(score: number): StressLevel {
  if (score < 35) return 'baixo';
  if (score < 60) return 'moderado';
  if (score < 80) return 'alto';
  return 'critico';
}

export const LEVEL_LABEL: Record<StressLevel, string> = {
  baixo: 'Tranquilo',
  moderado: 'Moderado',
  alto: 'Puxado',
  critico: 'Crítico',
};

export function moviesIndex(movies: Movie[]): Map<string, Movie> {
  return new Map(movies.map((m) => [normTitle(m.title), m]));
}

const endMin = (s: Session) => timeToMin(s.time) + s.durationMin;

/** Quantas outras sessões têm início/fim a ≤15 min deste início/fim. */
function overlapPressure(s: Session, day: Session[]): number {
  const a = [timeToMin(s.time), endMin(s)];
  let n = 0;
  for (const o of day) {
    if (o.id === s.id) continue;
    const b = [timeToMin(o.time), endMin(o)];
    if (a.some((x) => b.some((y) => Math.abs(x - y) <= 15))) n++;
  }
  return n;
}

const effHype = (movie?: Movie) => clamp((movie?.hype ?? 0.2) + (movie?.premiere ? 0.3 : 0), 0, 1);

/** Ocupação projetada: vendidos + fatia do que falta, proporcional ao hype. */
export function projectedOccupancy(s: Session, movie?: Movie): number {
  const weekend = [0, 5, 6].includes(dow(s.date));
  const prior = weekend ? 0.5 : 0.3;
  const sellable = s.capacity - (s.blocked ?? 0); // bloqueados não entram na lotação vendável
  let occ = s.sold === null || sellable <= 0 ? prior : clamp(s.sold / sellable, 0, 1);
  // Sinais públicos do sistema de venda: "Últimos lugares" ≈ 90%+ vendido; "Esgotada" = lotada.
  if (s.tags?.includes('Esgotada')) occ = 1;
  else if (s.tags?.includes('Últimos lugares')) occ = Math.max(occ, 0.92);
  return clamp(occ + (1 - occ) * 0.5 * effHype(movie), 0, 1);
}

/** Quanto de venda avulsa (0..1) costuma haver nesse bucket, segundo seu feedback. null = pouco histórico. */
export function walkExpect(bucket: string, model: ModelState): number | null {
  const w = model.walkIn[bucket];
  if (!w || w.n < 2) return null;
  return (w.tickets + w.snack) / (2 * w.n);
}

/** Chance aprendida de a hora `h` ser pico nesse dia da semana (suavizada); null com pouco histórico. */
export function peakRate(date: ISODate, h: number, model: ModelState): number | null {
  const p = model.peaks[`${dow(date)}-${h}`];
  if (!p || p.n < 2) return null;
  return (p.hits + 0.3 * 2) / (p.n + 2);
}

export interface SessionComponents {
  x: Record<Component, number>;
  reasons: string[];
}

export function sessionComponents(s: Session, day: Session[], movies: Map<string, Movie>, model: ModelState = emptyModel()): SessionComponents {
  const movie = movies.get(normTitle(s.movie));
  const reasons: string[] = [];
  const proj = projectedOccupancy(s, movie);
  const overlaps = overlapPressure(s, day);
  const hype = effHype(movie);
  const bucket = bucketKey(s.date, s.time);
  const we = walkExpect(bucket, model);

  const x: Record<Component, number> = {
    occ: 40 * proj,
    rush: Math.min(25, overlaps * 6),
    hype: 12 * hype,
    night: period(s.time) === 'noite' ? 6 : 0,
    weekend: [0, 5, 6].includes(dow(s.date)) ? 8 : 0,
    walk: we === null ? 0 : 10 * (we - 0.5),
    // equipe: 5 pessoas (caixas + apoio) é o normal; menos gente pesa, mais gente alivia
    staff: s.staff === undefined ? 0 : 10 * clamp((5 - s.staff) / 2, -1, 1),
    // padrão: horas que costumam virar pico nesse dia da semana (entrada e saída da sessão)
    pattern: patternX(s, model),
  };

  if (x.pattern >= 3) reasons.push('padrão: esse horário costuma ser pico nesse dia');
  reasons.push(`ocupação projetada ${Math.round(proj * 100)}%`);
  if (overlaps > 0) reasons.push(`${overlaps} sessão(ões) saindo/entrando junto`);
  if (hype >= 0.5) reasons.push(movie?.premiere ? 'estreia / alta expectativa' : 'filme muito esperado');
  if (x.night) reasons.push('horário nobre');
  if (x.weekend) reasons.push('fim de semana');
  if (s.staff !== undefined && s.staff <= 3) reasons.push(`equipe enxuta (${s.staff} pessoas)`);
  if (we !== null && we >= 0.7) reasons.push('histórico: muita venda avulsa nesse horário');
  const bias = model.bias[bucket] ?? 0;
  if (Math.abs(bias) >= 3) reasons.push(`ajuste aprendido ${bias > 0 ? '+' : ''}${Math.round(bias)}`);
  return { x, reasons };
}

function patternX(s: Session, model: ModelState): number {
  const hs = [Math.floor(timeToMin(s.time) / 60), Math.floor(endMin(s) / 60) % 24];
  const rates = hs.map((h) => peakRate(s.date, h, model)).filter((r): r is number => r !== null);
  if (rates.length === 0) return 0;
  return clamp(14 * (Math.max(...rates) - 0.3), -4, 12);
}

export interface SessionScore {
  session: Session;
  score: number;
  level: StressLevel;
  reasons: string[];
}

export function scoreSession(s: Session, day: Session[], movies: Map<string, Movie>, model: ModelState = emptyModel()): SessionScore {
  const { x, reasons } = sessionComponents(s, day, movies, model);
  let score = model.bias[bucketKey(s.date, s.time)] ?? 0;
  for (const c of COMPONENTS) score += model.mult[c] * x[c];
  const final = Math.round(clamp(score));
  return { session: s, score: final, level: levelOf(final), reasons };
}

export function sessionsOfDay(sessions: Session[], date: ISODate): Session[] {
  return sessions.filter((s) => s.date === date).sort((a, b) => a.time.localeCompare(b.time));
}

export interface HourScore {
  hour: number;
  score: number;
  sessions: number;
}

/** Estresse por hora: pior sessão que começa/termina na hora + pequeno acréscimo por simultaneidade. */
export function hourlyProfile(sessions: Session[], date: ISODate, movies: Map<string, Movie>, model: ModelState = emptyModel()): HourScore[] {
  const day = sessionsOfDay(sessions, date);
  const scored = day.map((s) => scoreSession(s, day, movies, model));
  const out: HourScore[] = [];
  for (let h = 10; h <= 23; h++) {
    const inHour = scored.filter((x) => {
      const st = timeToMin(x.session.time);
      const en = endMin(x.session);
      return (st >= h * 60 && st < (h + 1) * 60) || (en >= h * 60 && en < (h + 1) * 60);
    });
    if (inHour.length === 0) {
      out.push({ hour: h, score: 0, sessions: 0 });
      continue;
    }
    const best = Math.max(...inHour.map((x) => x.score));
    out.push({ hour: h, score: Math.round(clamp(best + Math.min(10, 4 * (inHour.length - 1)))), sessions: inHour.length });
  }
  return out;
}

export interface DayStress {
  score: number;
  level: StressLevel;
  peakHour: number | null;
  sessions: number;
}

export function dayStress(sessions: Session[], date: ISODate, movies: Map<string, Movie>, model: ModelState = emptyModel()): DayStress {
  const count = sessionsOfDay(sessions, date).length;
  if (count === 0) return { score: 0, level: 'baixo', peakHour: null, sessions: 0 };
  const profile = hourlyProfile(sessions, date, movies, model).filter((h) => h.sessions > 0);
  const max = Math.max(...profile.map((h) => h.score));
  const avg = profile.reduce((a, h) => a + h.score, 0) / profile.length;
  const score = Math.round(0.6 * max + 0.4 * avg);
  const peak = profile.find((h) => h.score === max);
  return { score, level: levelOf(score), peakHour: peak ? peak.hour : null, sessions: count };
}

/* ---------- Aprendizado (recompensa + ajuste online) ---------- */

const LR_BIAS = 0.15;
const LR_WEIGHTS = 0.15;
const MAX_BIAS = 25;
const MULT_RANGE: [number, number] = [0.4, 2];
const LEVEL_VALUE: Record<Level3, number> = { baixa: 0, normal: 0.5, alta: 1 };

/** Recompensa: +1 se acertou (erro ≤15), cai até −1 para erros grandes (≥50). */
export function rewardOf(predicted: number, actual: number): number {
  const err = Math.abs(actual - predicted);
  return err <= 15 ? 1 : -Math.min(1, (err - 15) / 35);
}

export type Verdict = 'acertou' | 'subestimou' | 'superestimou';

export function verdictOf(predicted: number, actual: number): Verdict {
  const err = actual - predicted;
  return Math.abs(err) <= 15 ? 'acertou' : err > 0 ? 'subestimou' : 'superestimou';
}

/**
 * Um passo de aprendizado a partir de um feedback:
 *  1) erro = real − previsto
 *  2) multiplicadores: descida de gradiente na sessão que mais pesou no dia (passo pequeno, limitado)
 *  3) viés por (dia × período): fração do erro
 *  4) histórico de venda avulsa do bucket (se você informou)
 */
export function applyFeedback(model: ModelState, fb: StressFeedback, sessions: Session[], movies: Map<string, Movie> = new Map()): ModelState {
  const next = normalizeModel(model);
  next.mult = { ...next.mult };
  next.bias = { ...next.bias };
  next.walkIn = { ...next.walkIn };
  next.peaks = { ...next.peaks };

  // padrão de pico: cada feedback com horários conta 1 dia; cada hora marcada conta 1 acerto
  if (fb.peakHours?.length) {
    for (let h = 10; h <= 23; h++) {
      const k = `${dow(fb.date)}-${h}`;
      const o = next.peaks[k] ?? { n: 0, hits: 0 };
      next.peaks[k] = { n: o.n + 1, hits: o.hits + (fb.peakHours.includes(h) ? 1 : 0) };
    }
  }

  const err = fb.actual - fb.predicted;
  const day = sessionsOfDay(sessions, fb.date);

  if (day.length > 0) {
    const scored = day.map((s) => scoreSession(s, day, movies, model));
    const top = scored.reduce((a, b) => (b.score > a.score ? b : a));
    const { x } = sessionComponents(top.session, day, movies, model);
    const norm = COMPONENTS.reduce((a, c) => a + x[c] * x[c], 0);
    for (const c of COMPONENTS) {
      next.mult[c] = clamp(next.mult[c] + (LR_WEIGHTS * err * x[c]) / (norm + 1), MULT_RANGE[0], MULT_RANGE[1]);
    }
  }

  const keys = new Set(day.map((s) => bucketKey(s.date, s.time)));
  if (keys.size === 0) keys.add(`${dow(fb.date)}-noite`);
  keys.forEach((k) => {
    next.bias[k] = clamp((next.bias[k] ?? 0) + LR_BIAS * err, -MAX_BIAS, MAX_BIAS);
    if (fb.ticketSales || fb.snackSales) {
      const w = next.walkIn[k] ?? { n: 0, tickets: 0, snack: 0 };
      next.walkIn[k] = {
        n: w.n + 1,
        tickets: w.tickets + (fb.ticketSales ? LEVEL_VALUE[fb.ticketSales] : 0.5),
        snack: w.snack + (fb.snackSales ? LEVEL_VALUE[fb.snackSales] : 0.5),
      };
    }
  });
  return next;
}

export interface Accuracy {
  total: number;
  hits: number;
  meanAbsError: number;
  avgReward: number;
  /** recompensa média das últimas 7 / das 7 anteriores */
  recentReward: number | null;
  previousReward: number | null;
  trend: 'melhorando' | 'piorando' | 'estável' | null;
}

/** "Acertou" = diferença de até 15 pontos. */
export function accuracy(feedback: StressFeedback[]): Accuracy {
  if (feedback.length === 0) return { total: 0, hits: 0, meanAbsError: 0, avgReward: 0, recentReward: null, previousReward: null, trend: null };
  const sorted = feedback.slice().sort((a, b) => a.date.localeCompare(b.date));
  const rewards = sorted.map((f) => f.reward ?? rewardOf(f.predicted, f.actual));
  const errs = sorted.map((f) => Math.abs(f.actual - f.predicted));
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const recent = rewards.slice(-7);
  const prev = rewards.slice(-14, -7);
  const r = recent.length >= 3 ? avg(recent) : null;
  const p = prev.length >= 3 ? avg(prev) : null;
  let trend: Accuracy['trend'] = null;
  if (r !== null && p !== null) trend = r - p > 0.15 ? 'melhorando' : r - p < -0.15 ? 'piorando' : 'estável';
  return {
    total: sorted.length,
    hits: errs.filter((e) => e <= 15).length,
    meanAbsError: Math.round(errs.reduce((a, b) => a + b, 0) / errs.length),
    avgReward: Math.round((avg(rewards) ?? 0) * 100) / 100,
    recentReward: r === null ? null : Math.round(r * 100) / 100,
    previousReward: p === null ? null : Math.round(p * 100) / 100,
    trend,
  };
}
