import { hourlyProfile, levelOf } from './stress';
import type { StressLevel } from './stress';
import type { ISODate } from './dates';
import type { ModelState, Movie, Session } from './types';

export interface BreakOption {
  start: number;
  label: string;
  score: number;
  level: StressLevel;
}

/** Intervalo de 1h: 16h–17h ou 17h–18h. Compara o estresse previsto de cada hora. */
export function breakOptions(sessions: Session[], date: ISODate, movies: Map<string, Movie>, model: ModelState, starts = [16, 17]): BreakOption[] {
  const hourly = hourlyProfile(sessions, date, movies, model);
  return starts.map((h) => {
    const score = hourly.find((x) => x.hour === h)?.score ?? 0;
    return { start: h, label: `${h}h–${h + 1}h`, score, level: levelOf(score) };
  });
}

export interface BreakAdvice {
  pick: BreakOption;
  other: BreakOption;
  tie: boolean;
  why: string;
}

/**
 * goal 'evitar': sair no horário mais puxado (fica longe do estresse).
 * goal 'apoio': sair no mais calmo (você fica para ajudar a equipe no pico).
 */
export function adviseBreak(opts: BreakOption[], goal: 'evitar' | 'apoio'): BreakAdvice {
  const [a, b] = opts;
  const hi = a.score >= b.score ? a : b;
  const lo = hi === a ? b : a;
  const tie = Math.abs(a.score - b.score) < 5;
  if (tie) return { pick: a, other: b, tie, why: 'Os dois horários estão parecidos: escolha pelo que for melhor para a equipe.' };
  return goal === 'evitar'
    ? { pick: hi, other: lo, tie, why: `${hi.label} é o mais puxado (${hi.score} vs ${lo.score}): você descansa justo no pico.` }
    : { pick: lo, other: hi, tie, why: `${lo.label} é o mais calmo (${lo.score} vs ${hi.score}): você fica disponível no pico para apoiar a equipe.` };
}
