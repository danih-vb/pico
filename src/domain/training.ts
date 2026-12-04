import { addDays, diffDays } from './dates';
import type { ISODate } from './dates';

/** Pergunta de múltipla escolha extraída dos manuais (POPs, conduta, boas práticas). */
export interface Question {
  id: string;
  tema: string;
  pergunta: string;
  opcoes: string[];
  correta: number;
  explicacao: string;
  fonte: string;
}

export interface StudyCard {
  tema: string;
  titulo: string;
  pontos: string[];
  fonte: string;
}

/** Caixa de repetição espaçada de uma pergunta (Leitner): 0 = errou/nova … 4 = dominada. */
export interface QBox {
  box: number;
  due: ISODate;
  seen: number;
  right: number;
}

export interface TrainingState {
  xp: number;
  /** dias seguidos cumprindo a meta */
  streak: number;
  bestStreak: number;
  /** último dia em que a meta diária foi cumprida */
  lastGoalDay: ISODate | null;
  /** respostas do dia atual */
  today: { date: ISODate; done: string[]; right: number; goalPaid: boolean };
  boxes: Record<string, QBox>;
  /** resumo por dia (últimos 90) */
  days: { date: ISODate; answered: number; right: number }[];
  totalAnswered: number;
  totalRight: number;
}

export const DAILY_GOAL = 10;
export const BOX_DAYS = [0, 1, 3, 7, 14];
export const XP_RIGHT = 10;
export const XP_WRONG = 2;
export const XP_GOAL = 25;

export const emptyTraining = (): TrainingState => ({
  xp: 0,
  streak: 0,
  bestStreak: 0,
  lastGoalDay: null,
  today: { date: '', done: [], right: 0, goalPaid: false },
  boxes: {},
  days: [],
  totalAnswered: 0,
  totalRight: 0,
});

export function normalizeTraining(t?: Partial<TrainingState> | null): TrainingState {
  const b = emptyTraining();
  return { ...b, ...(t ?? {}), today: { ...b.today, ...(t?.today ?? {}) }, boxes: { ...(t?.boxes ?? {}) }, days: [...(t?.days ?? [])] };
}

/* ---------- Nível ---------- */
export const LEVELS = ['Trainee', 'Operadora', 'Caixa Pro', 'Referência do turno', 'Mestre do Pico'];
/** XP necessário para o nível n (0-based): 0, 150, 450, 900, 1500. */
export const levelThreshold = (n: number) => 150 * ((n * (n + 1)) / 2) * 1;

export function levelInfo(xp: number) {
  let n = 0;
  while (n < LEVELS.length - 1 && xp >= levelThreshold(n + 1)) n++;
  const from = levelThreshold(n);
  const to = n < LEVELS.length - 1 ? levelThreshold(n + 1) : null;
  return { index: n, name: LEVELS[n], from, to, progress: to === null ? 1 : (xp - from) / (to - from) };
}

/* ---------- Sorteio determinístico ---------- */
function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const rnd = (seed: string) => hash(seed) / 4294967296;

/** Embaralha as alternativas de forma estável por (pergunta, dia) — para não decorar a posição. */
export function shuffledOptions(q: Question, date: ISODate): { text: string; original: number }[] {
  return q.opcoes
    .map((text, original) => ({ text, original, r: rnd(`${q.id}|${date}|${original}`) }))
    .sort((a, b) => a.r - b.r)
    .map(({ text, original }) => ({ text, original }));
}

/* ---------- Quiz do dia ---------- */
/**
 * Escolhe as perguntas do dia: 1º as vencidas para revisão (erradas ou no prazo), 2º as novas,
 * 3º o resto menos dominado. Mistura temas e é estável durante o dia.
 */
export function buildDaily(questions: Question[], t: TrainingState, date: ISODate, n = DAILY_GOAL): Question[] {
  const due: Question[] = [];
  const fresh: Question[] = [];
  const rest: Question[] = [];
  for (const q of questions) {
    const b = t.boxes[q.id];
    if (!b) fresh.push(q);
    else if (b.due <= date) due.push(q);
    else rest.push(q);
  }
  const key = (q: Question) => rnd(`${date}|${q.id}`);
  const byBox = (a: Question, b: Question) => (t.boxes[a.id]?.box ?? 0) - (t.boxes[b.id]?.box ?? 0) || key(a) - key(b);
  due.sort(byBox);
  fresh.sort((a, b) => key(a) - key(b));
  rest.sort(byBox);

  // até 4 revisões + novas; completa com o que faltar
  const pick: Question[] = [...due.slice(0, 4)];
  for (const q of [...fresh, ...due.slice(4), ...rest]) {
    if (pick.length >= n) break;
    if (!pick.includes(q)) pick.push(q);
  }
  // espalha temas: ordenação estável por hash do dia (não agrupa tudo do mesmo assunto)
  return pick.sort((a, b) => key(a) - key(b));
}

/** Perguntas ainda não respondidas hoje (mantém a ordem do dia). */
export function remainingToday(daily: Question[], t: TrainingState, date: ISODate): Question[] {
  const done = new Set(t.today.date === date ? t.today.done : []);
  return daily.filter((q) => !done.has(q.id));
}

/* ---------- Responder ---------- */
export interface AnswerResult {
  state: TrainingState;
  correct: boolean;
  xpGained: number;
  goalReached: boolean;
  levelUp: boolean;
}

export function answerQuestion(state: TrainingState, q: Question, picked: number, date: ISODate): AnswerResult {
  const t = normalizeTraining(state);
  const before = levelInfo(t.xp).index;
  if (t.today.date !== date) t.today = { date, done: [], right: 0, goalPaid: false };
  // já respondida hoje: não conta de novo (evita farmar XP)
  if (t.today.done.includes(q.id)) return { state: t, correct: picked === q.correta, xpGained: 0, goalReached: false, levelUp: false };

  const correct = picked === q.correta;
  const prev = t.boxes[q.id] ?? { box: 0, due: date, seen: 0, right: 0 };
  const box = correct ? Math.min(BOX_DAYS.length - 1, prev.box + 1) : 0;
  t.boxes = { ...t.boxes, [q.id]: { box, due: addDays(date, correct ? BOX_DAYS[box] : 1), seen: prev.seen + 1, right: prev.right + (correct ? 1 : 0) } };

  let gained = correct ? XP_RIGHT : XP_WRONG;
  t.today = { ...t.today, done: [...t.today.done, q.id], right: t.today.right + (correct ? 1 : 0) };
  t.totalAnswered += 1;
  t.totalRight += correct ? 1 : 0;

  const day = t.days.find((d) => d.date === date);
  t.days = day
    ? t.days.map((d) => (d.date === date ? { ...d, answered: d.answered + 1, right: d.right + (correct ? 1 : 0) } : d))
    : [...t.days, { date, answered: 1, right: correct ? 1 : 0 }].slice(-90);

  let goalReached = false;
  if (!t.today.goalPaid && t.today.done.length >= DAILY_GOAL) {
    goalReached = true;
    t.today = { ...t.today, goalPaid: true };
    t.streak = t.lastGoalDay && diffDays(date, t.lastGoalDay) === 1 ? t.streak + 1 : t.lastGoalDay === date ? t.streak : 1;
    t.bestStreak = Math.max(t.bestStreak, t.streak);
    t.lastGoalDay = date;
    gained += XP_GOAL + Math.min(25, (t.streak - 1) * 5); // bônus por dias seguidos
  }
  t.xp += gained;
  return { state: t, correct, xpGained: gained, goalReached, levelUp: levelInfo(t.xp).index > before };
}

/** Sequência "viva": se passou mais de 1 dia sem cumprir a meta, ela zera ao exibir. */
export function liveStreak(t: TrainingState, date: ISODate): number {
  if (!t.lastGoalDay) return 0;
  return diffDays(date, t.lastGoalDay) <= 1 ? t.streak : 0;
}

/* ---------- Estatísticas ---------- */
export function weakThemes(questions: Question[], t: TrainingState): { tema: string; seen: number; rate: number }[] {
  const acc = new Map<string, { seen: number; right: number }>();
  for (const q of questions) {
    const b = t.boxes[q.id];
    if (!b) continue;
    const a = acc.get(q.tema) ?? { seen: 0, right: 0 };
    acc.set(q.tema, { seen: a.seen + b.seen, right: a.right + b.right });
  }
  return [...acc.entries()]
    .map(([tema, a]) => ({ tema, seen: a.seen, rate: a.right / a.seen }))
    .filter((x) => x.seen >= 3)
    .sort((a, b) => a.rate - b.rate);
}

export const mastered = (t: TrainingState) => Object.values(t.boxes).filter((b) => b.box >= 3).length;

export interface Badge { id: string; label: string; hint: string; earned: boolean }

export function badges(t: TrainingState, total: number): Badge[] {
  const rate = t.totalAnswered ? t.totalRight / t.totalAnswered : 0;
  return [
    { id: 'first', label: 'Primeira resposta', hint: 'Responda 1 pergunta', earned: t.totalAnswered >= 1 },
    { id: 's3', label: '3 dias seguidos', hint: 'Cumpra a meta 3 dias seguidos', earned: t.bestStreak >= 3 },
    { id: 's7', label: 'Semana perfeita', hint: '7 dias seguidos', earned: t.bestStreak >= 7 },
    { id: 's30', label: 'Mês de ferro', hint: '30 dias seguidos', earned: t.bestStreak >= 30 },
    { id: 'a100', label: '100 respostas', hint: 'Responda 100 perguntas', earned: t.totalAnswered >= 100 },
    { id: 'pro', label: 'Mira certa', hint: '85% de acerto (mín. 50 respostas)', earned: t.totalAnswered >= 50 && rate >= 0.85 },
    { id: 'm25', label: 'Um quarto dominado', hint: 'Domine 25% das perguntas', earned: total > 0 && mastered(t) >= total * 0.25 },
    { id: 'm50', label: 'Metade dominada', hint: 'Domine 50% das perguntas', earned: total > 0 && mastered(t) >= total * 0.5 },
  ];
}
