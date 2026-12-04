import { COMPONENTS, dayStress, moviesIndex, rewardOf, scoreSession, sessionComponents, sessionsOfDay, verdictOf } from './stress';
import type { ISODate } from './dates';
import type { Level3, ModelState, Movie, Session, StressFeedback } from './types';

/** Causas que você pode marcar no feedback. `raises` = costuma aumentar o estresse. */
export const CAUSES = [
  { id: 'bomboniere', label: 'Muita venda avulsa de bomboniere', raises: true },
  { id: 'bilheteria', label: 'Muita venda presencial de ingressos', raises: true },
  { id: 'fila', label: 'Fila grande / demora no atendimento', raises: true },
  { id: 'sessoes_juntas', label: 'Sessões entrando/saindo ao mesmo tempo', raises: true },
  { id: 'estreia_lotou', label: 'Estreia / filme lotou além do esperado', raises: true },
  { id: 'evento_grupo', label: 'Grupo, excursão ou evento', raises: true },
  { id: 'promocao', label: 'Dia promocional / desconto', raises: true },
  { id: 'falta_equipe', label: 'Equipe reduzida / falta de gente', raises: true },
  { id: 'sistema', label: 'Problema de sistema, TEF ou impressora', raises: true },
  { id: 'filme_vazio', label: 'Filme fraco / salas vazias', raises: false },
  { id: 'clima', label: 'Chuva / clima afetou o movimento', raises: false },
  { id: 'feriado', label: 'Feriado / véspera', raises: true },
] as const;

export type CauseId = (typeof CAUSES)[number]['id'];

export const causeLabel = (id: string) => CAUSES.find((c) => c.id === id)?.label ?? id;

export interface FeedbackInput {
  date: ISODate;
  actual: number;
  note?: string;
  peakHours?: number[];
  causes?: string[];
  ticketSales?: Level3;
  snackSales?: Level3;
}

/** Monta o feedback com a previsão do momento e a recompensa calculada. */
export function makeFeedback(
  input: FeedbackInput,
  sessions: Session[],
  movies: Movie[],
  model: ModelState,
): StressFeedback {
  const ds = dayStress(sessions, input.date, moviesIndex(movies), model);
  const predicted = ds.score;
  return {
    date: input.date,
    predicted,
    predictedPeak: ds.peakHour,
    actual: input.actual,
    note: input.note?.trim() || undefined,
    peakHours: input.peakHours?.length ? [...input.peakHours].sort((a, b) => a - b) : undefined,
    causes: input.causes?.length ? input.causes : undefined,
    ticketSales: input.ticketSales,
    snackSales: input.snackSales,
    reward: rewardOf(predicted, input.actual),
  };
}

/** Quantas vezes cada causa apareceu, da mais para a menos comum. */
export function causeCounts(feedback: StressFeedback[]): { id: string; label: string; count: number }[] {
  const m = new Map<string, number>();
  for (const f of feedback) for (const c of f.causes ?? []) m.set(c, (m.get(c) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, label: causeLabel(id), count }));
}

const COMP_LABEL: Record<string, string> = {
  occ: 'lotação das sessões',
  rush: 'sessões entrando/saindo juntas',
  hype: 'expectativa/estreia',
  night: 'horário nobre',
  weekend: 'fim de semana',
  walk: 'histórico de venda avulsa',
  staff: 'tamanho da equipe',
  pattern: 'padrão de horários de pico',
};

export interface Explanation {
  verdict: 'acertou' | 'subestimou' | 'superestimou';
  peakHit: boolean | null;
  lines: string[];
}

/**
 * Explica o resultado do feedback em linguagem simples: acertou/errou o dia, acertou/errou o horário do pico,
 * o que mais pesou na previsão e quais causas você marcou. `model` = modelo ANTES de aprender com o feedback.
 */
export function explainFeedback(fb: StressFeedback, sessions: Session[], movies: Movie[], model: ModelState): Explanation {
  const verdict = verdictOf(fb.predicted, fb.actual);
  const lines: string[] = [];
  const diff = fb.actual - fb.predicted;
  lines.push(
    verdict === 'acertou'
      ? `Acertei o nível do dia (previsto ${fb.predicted}, real ${fb.actual}).`
      : `Errei o dia por ${Math.abs(diff)} pontos: previ ${fb.predicted} e foi ${fb.actual} (${verdict === 'subestimou' ? 'foi mais puxado do que eu previ' : 'foi mais tranquilo do que eu previ'}).`,
  );

  let peakHit: boolean | null = null;
  if (fb.peakHours?.length && fb.predictedPeak != null) {
    peakHit = fb.peakHours.some((h) => Math.abs(h - (fb.predictedPeak as number)) <= 1);
    lines.push(
      peakHit
        ? `Acertei o pico: previ ${fb.predictedPeak}h e você marcou ${fb.peakHours.map((h) => `${h}h`).join(', ')}.`
        : `Errei o horário do pico: previ ${fb.predictedPeak}h, mas foi ${fb.peakHours.map((h) => `${h}h`).join(', ')}. Vou dar mais peso a esses horários nesse dia da semana.`,
    );
  }

  const day = sessionsOfDay(sessions, fb.date);
  if (day.length) {
    const idx = moviesIndex(movies);
    const top = day.map((s) => scoreSession(s, day, idx, model)).reduce((a, b) => (b.score > a.score ? b : a));
    const { x } = sessionComponents(top.session, day, idx, model);
    const ranked = COMPONENTS.map((c) => ({ c, v: model.mult[c] * x[c] })).filter((o) => o.v > 1).sort((a, b) => b.v - a.v).slice(0, 3);
    if (ranked.length) {
      lines.push(`O que mais pesou na minha previsão (${top.session.movie}, ${top.session.time}): ${ranked.map((o) => `${COMP_LABEL[o.c]} (+${Math.round(o.v)})`).join(', ')}.`);
    }
  }

  if (verdict !== 'acertou' && fb.causes?.length) {
    lines.push(`Causas que você marcou: ${fb.causes.map(causeLabel).join('; ')}. ${verdict === 'subestimou' ? 'Isso explica por que passou do previsto.' : 'Isso explica por que ficou abaixo do previsto.'}`);
  }
  if (fb.snackSales || fb.ticketSales) {
    lines.push(`Venda avulsa registrada (ingresso: ${fb.ticketSales ?? '—'}, bomboniere: ${fb.snackSales ?? '—'}) — entra no histórico desse horário.`);
  }
  return { verdict, peakHit, lines };
}

/** Taxa de acerto do horário do pico, entre os feedbacks que informaram horários. */
export function peakAccuracy(feedback: StressFeedback[]): { total: number; hits: number } {
  let total = 0;
  let hits = 0;
  for (const f of feedback) {
    if (!f.peakHours?.length || f.predictedPeak == null) continue;
    total++;
    if (f.peakHours.some((h) => Math.abs(h - (f.predictedPeak as number)) <= 1)) hits++;
  }
  return { total, hits };
}
