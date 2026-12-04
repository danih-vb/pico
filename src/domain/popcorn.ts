import { dow, minToTime, timeToMin } from './dates';
import type { ISODate } from './dates';
import { moviesIndex, period, projectedOccupancy } from './stress';
import { normTitle } from './titles';
import type { Movie, PriceItem, Session } from './types';

/**
 * Previsão de pipoca: quantas porções vender, quantas panelas fazer e a que horas começar,
 * com receita estimada. Parâmetros aprendidos com o seu feedback ("sobrou", "faltou", quanto vendeu).
 */
export interface PopcornConfig {
  /** porções de pipoca (doce + salgada) por pessoa que vai ao cinema (aprendido) */
  attach: number;
  /** fatia das porções que é pipoca DOCE (aprendido pelo feedback por tipo) */
  sweetShare: number;
  /** porções por panela de pipoca doce */
  sweetPortionsPerBatch: number;
  /** multiplicador por "diaSemana-período" (aprendido) */
  bucket: Record<string, number>;
  /** porções por panela de pipoca SALGADA (1 kg de milho) — meça e ajuste com a prática */
  portionsPerBatch: number;
  /** preço médio por porção; 0 = calcular pela tabela de preços */
  avgTicket: number;
  /** começar a estourar X min DEPOIS do início do intervalo de entrada (13:30 → 13:40) */
  startOffsetMin: number;
  /** a pipoca pronta e não vendida é descartada após isso (manual: 30 min) */
  shelfMin: number;
  /** os clientes compram nos X minutos antes da sessão */
  arrivalMin: number;
  /** quantos feedbacks já ensinaram o modelo */
  samples: number;
}

export interface PopcornFeedback {
  date: ISODate;
  leftover: 'sobrou' | 'ok' | 'faltou';
  /** porções vendidas no dia (se você souber) */
  portionsSold?: number;
  /** panelas salgadas que você realmente fez (se souber) */
  batchesMade?: number;
  sweetLeft?: 'sobrou' | 'ok' | 'faltou';
  saltyLeft?: 'sobrou' | 'ok' | 'faltou';
  /** receita de pipoca no dia (se você souber) */
  revenue?: number;
  predictedPortions: number;
  predictedRevenue: number;
  /** quanto o fator de aprendizado mexeu (1 = nada) */
  factor: number;
  note?: string;
}

export interface PopcornState {
  config: PopcornConfig;
  feedback: PopcornFeedback[];
}

export const defaultPopcorn = (): PopcornState => ({
  config: { attach: 0.3, sweetShare: 0.25, sweetPortionsPerBatch: 12, bucket: {}, portionsPerBatch: 16, avgTicket: 0, startOffsetMin: 10, shelfMin: 30, arrivalMin: 30, samples: 0 },
  feedback: [],
});

export function normalizePopcorn(p?: Partial<PopcornState> | null): PopcornState {
  const d = defaultPopcorn();
  const saved = (p?.config ?? {}) as Partial<PopcornConfig> & { leadMin?: number };
  // valores iniciais da v1.9 (0,45 por pessoa e 24 por panela) davam pipoca demais: troca, se você nunca mexeu nem ensinou
  const oldDefaults = saved.attach === 0.45 && saved.portionsPerBatch === 24 && (saved.samples ?? 0) === 0;
  const { leadMin: _lead, ...rest } = saved;
  void _lead;
  const config = { ...d.config, ...rest, bucket: { ...(saved.bucket ?? {}) } };
  if (oldDefaults) Object.assign(config, { attach: d.config.attach, portionsPerBatch: d.config.portionsPerBatch });
  return { config, feedback: [...(p?.feedback ?? [])] };
}

/** Preço médio das pipocas da tabela (sem refil/combos). `kind` filtra doce ou salgada; 18 se não houver. */
export function avgPopcornPrice(prices: PriceItem[], kind?: 'doce' | 'salgada'): number {
  const list = prices.filter((p) => {
    if (p.category !== 'bomboniere' || p.price <= 0 || !/^pipoca/i.test(p.name.trim()) || /refil|a mais/i.test(p.name)) return false;
    if (kind === 'doce') return /doce/i.test(p.name);
    if (kind === 'salgada') return !/doce|mista/i.test(p.name);
    return true;
  });
  if (list.length === 0) return 18;
  return Math.round((list.reduce((a, p) => a + p.price, 0) / list.length) * 100) / 100;
}

export interface Slot {
  /** início do intervalo de venda (HH:MM) */
  time: string;
  /** porções SALGADAS esperadas nesse intervalo */
  portions: number;
  batches: number;
  /** quando começar a estourar: início do intervalo + `startOffsetMin` (nunca antes) */
  startAt: string | null;
  revenue: number;
  /** sessões que alimentam esse intervalo */
  from: string[];
}

export interface PopcornPlan {
  date: ISODate;
  /** pipoca salgada, por intervalo de 30 min */
  slots: Slot[];
  /** pipoca doce: servida fria, fazer no começo do expediente até completar o estoque do dia */
  sweet: { portions: number; batches: number; revenue: number };
  /** porções do dia (salgada + doce) */
  totalPortions: number;
  /** panelas salgadas do dia */
  totalBatches: number;
  totalRevenue: number;
  /** quilos de milho (salgada + doce, 1 kg por panela) */
  cornKg: number;
  /** intervalos salgados mais fortes, do maior para o menor */
  best: Slot[];
  avgTicket: number;
}

const SLOT = 30;
const key = (date: ISODate, time: string) => `${dow(date)}-${period(time)}`;

/** Quanto sobra de uma panela vira estoque para o intervalo seguinte (a pipoca esfria e perde a validade de 30 min). */
const CARRY = 0.5;
/** Só vale fazer uma panela se a demanda cobre pelo menos essa fração dela. */
const MIN_FILL = 0.35;

export function popcornPlan(sessions: Session[], date: ISODate, movies: Movie[], cfg: PopcornConfig, prices: PriceItem[] = []): PopcornPlan {
  const idx = moviesIndex(movies);
  const salty = cfg.avgTicket > 0 ? cfg.avgTicket : avgPopcornPrice(prices, 'salgada');
  const sweetPrice = cfg.avgTicket > 0 ? cfg.avgTicket : avgPopcornPrice(prices, 'doce');
  const demand = new Map<number, { portions: number; from: Set<string> }>();
  let allPortions = 0;

  for (const s of sessions.filter((x) => x.date === date)) {
    const movie = idx.get(normTitle(s.movie));
    const people = s.sold !== null && s.sold !== undefined ? s.sold : Math.round(Math.max(0, s.capacity - (s.blocked ?? 0)) * projectedOccupancy(s, movie));
    const total = people * cfg.attach * (cfg.bucket[key(date, s.time)] ?? 1);
    if (total <= 0) continue;
    allPortions += total;
    const saltyPart = total * (1 - cfg.sweetShare);
    // compras acontecem nos `arrivalMin` minutos antes do início, espalhadas pelos intervalos de 30 min
    const start = timeToMin(s.time);
    const from = start - cfg.arrivalMin;
    for (let t = Math.floor(from / SLOT) * SLOT; t < start; t += SLOT) {
      const overlap = Math.min(start, t + SLOT) - Math.max(from, t);
      if (overlap <= 0) continue;
      const cur = demand.get(t) ?? { portions: 0, from: new Set<string>() };
      cur.portions += saltyPart * (overlap / cfg.arrivalMin);
      cur.from.add(`${s.time} ${s.movie}`);
      demand.set(t, cur);
    }
  }

  // Salgada: uma panela só quando a demanda (descontado o estoque que sobrou do intervalo anterior) enche a panela
  let stock = 0;
  let prevT = -999;
  const slots: Slot[] = [];
  for (const [t, d] of [...demand.entries()].sort((a, b) => a[0] - b[0])) {
    const carried = t - prevT === SLOT ? stock : 0;
    const need = Math.max(0, d.portions - carried);
    const batches = need >= cfg.portionsPerBatch * MIN_FILL ? Math.max(1, Math.round(need / cfg.portionsPerBatch)) : 0;
    stock = Math.max(0, carried + batches * cfg.portionsPerBatch - d.portions) * CARRY;
    prevT = t;
    const portions = Math.round(d.portions);
    if (portions <= 0) continue;
    slots.push({ time: minToTime(t), portions, batches, startAt: batches ? minToTime(t + cfg.startOffsetMin) : null, revenue: Math.round(portions * salty), from: [...d.from] });
  }

  const saltyPortions = slots.reduce((a, x) => a + x.portions, 0);
  const totalBatches = slots.reduce((a, x) => a + x.batches, 0);
  const sweetPortions = Math.round(allPortions * cfg.sweetShare);
  const sweetBatches = sweetPortions > 0 ? Math.max(1, Math.ceil(sweetPortions / cfg.sweetPortionsPerBatch)) : 0;
  const sweetRevenue = Math.round(sweetPortions * sweetPrice);
  return {
    date,
    slots,
    sweet: { portions: sweetPortions, batches: sweetBatches, revenue: sweetRevenue },
    totalPortions: saltyPortions + sweetPortions,
    totalBatches,
    totalRevenue: Math.round(saltyPortions * salty) + sweetRevenue,
    cornKg: totalBatches + sweetBatches,
    best: [...slots].sort((a, b) => b.portions - a.portions).slice(0, 3),
    avgTicket: salty,
  };
}

/* ---------- Aprendizado ---------- */
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export interface PopcornInput {
  date: ISODate;
  leftover: PopcornFeedback['leftover'];
  portionsSold?: number;
  batchesMade?: number;
  sweetLeft?: PopcornFeedback['leftover'];
  saltyLeft?: PopcornFeedback['leftover'];
  revenue?: number;
  note?: string;
}

/**
 * Um passo de aprendizado. Prioridade do sinal: porções vendidas > panelas feitas > receita > sobrou/faltou.
 * O fator (real / previsto) é suavizado (raiz) e aplicado ao `attach` global e aos baldes do dia.
 */
export function learnPopcorn(state: PopcornState, input: PopcornInput, plan: PopcornPlan, sessions: Session[]): { state: PopcornState; feedback: PopcornFeedback } {
  const next = normalizePopcorn(state);
  let ratio = 1;
  if (input.portionsSold && plan.totalPortions > 0) ratio = input.portionsSold / plan.totalPortions;
  else if (input.batchesMade && plan.totalPortions > 0) {
    // panelas feitas × porções por panela, corrigido pelo que sobrou/faltou
    const adj = input.leftover === 'sobrou' ? 0.85 : input.leftover === 'faltou' ? 1.15 : 1;
    ratio = ((input.batchesMade * next.config.portionsPerBatch) / Math.max(1, plan.totalPortions * (1 - next.config.sweetShare))) * adj;
  } else if (input.revenue && plan.totalRevenue > 0) ratio = input.revenue / plan.totalRevenue;
  else if (input.leftover === 'faltou') ratio = 1.15;
  else if (input.leftover === 'sobrou') ratio = 0.85;
  ratio = clamp(ratio, 0.5, 2);
  // "faltou"/"sobrou" também corrigem a direção quando o número informado contradiz
  if (input.leftover === 'faltou' && ratio < 1) ratio = 1.1;
  if (input.leftover === 'sobrou' && ratio > 1) ratio = 0.9;
  const f = Math.sqrt(ratio);

  next.config.attach = clamp(next.config.attach * f, 0.1, 1.5);
  const keys = new Set(sessions.filter((s) => s.date === input.date).map((s) => key(s.date, s.time)));
  keys.forEach((k) => { next.config.bucket[k] = clamp((next.config.bucket[k] ?? 1) * f, 0.6, 1.6); });
  // mistura doce × salgada: sobrou doce/faltou salgada → menos doce (e vice-versa), 3 pontos por sinal
  const sig = (v?: PopcornFeedback['leftover']) => (v === 'faltou' ? 1 : v === 'sobrou' ? -1 : 0);
  const sweetDelta = sig(input.sweetLeft) - sig(input.saltyLeft);
  if (sweetDelta) next.config.sweetShare = clamp(next.config.sweetShare + 0.03 * sweetDelta, 0.05, 0.6);
  next.config.samples += 1;

  const feedback: PopcornFeedback = {
    date: input.date,
    leftover: input.leftover,
    portionsSold: input.portionsSold,
    batchesMade: input.batchesMade,
    sweetLeft: input.sweetLeft,
    saltyLeft: input.saltyLeft,
    revenue: input.revenue,
    predictedPortions: plan.totalPortions,
    predictedRevenue: plan.totalRevenue,
    factor: Math.round(f * 1000) / 1000,
    note: input.note?.trim() || undefined,
  };
  next.feedback = [...next.feedback, feedback];
  return { state: next, feedback };
}
