import { describe, expect, it } from 'vitest';
import { QUESTIONS, CARDS } from '../src/data/treino';
import { DAILY_GOAL, answerQuestion, buildDaily, emptyTraining, levelInfo, liveStreak, shuffledOptions } from '../src/domain/training';
import { archivePast, historyCSV, sessionsFromHistory } from '../src/domain/history';
import { applyFeedback, emptyModel, peakRate, scoreSession, moviesIndex } from '../src/domain/stress';
import { explainFeedback, makeFeedback, peakAccuracy } from '../src/domain/feedback';
import type { Session } from '../src/domain/types';

const mk = (date: string, time: string, sold: number | null, extra: Partial<Session> = {}): Session =>
  ({ id: `${date}-${time}`, date, time, movie: 'Filme X', room: 'Sala 1', capacity: 100, sold, durationMin: 100, ...extra }) as Session;

describe('conteúdo dos manuais', () => {
  it('perguntas válidas e ids únicos', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) {
      expect(q.opcoes).toHaveLength(4);
      expect(new Set(q.opcoes).size).toBe(4);
      expect(q.correta).toBeGreaterThanOrEqual(0);
      expect(q.correta).toBeLessThan(4);
      expect(q.fonte).toBeTruthy();
    }
    expect(CARDS.length).toBeGreaterThan(20);
  });
  it('embaralha mantendo a resposta correta identificável', () => {
    const q = QUESTIONS[0];
    const o = shuffledOptions(q, '2026-11-16');
    expect(o.map((x) => x.original).sort()).toEqual([0, 1, 2, 3]);
    expect(o.find((x) => x.original === q.correta)!.text).toBe(q.opcoes[q.correta]);
    expect(shuffledOptions(q, '2026-11-16')).toEqual(o);
  });
});

describe('treino diário', () => {
  it('monta 10 perguntas estáveis no dia', () => {
    const t = emptyTraining();
    const a = buildDaily(QUESTIONS, t, '2026-11-16');
    expect(a).toHaveLength(DAILY_GOAL);
    expect(buildDaily(QUESTIONS, t, '2026-11-16').map((q) => q.id)).toEqual(a.map((q) => q.id));
  });
  it('XP, meta, sequência e revisão espaçada', () => {
    let t = emptyTraining();
    const day = buildDaily(QUESTIONS, t, '2026-11-16');
    let goal = false;
    day.forEach((q, i) => {
      const r = answerQuestion(t, q, i === 0 ? (q.correta + 1) % 4 : q.correta, '2026-11-16');
      t = r.state;
      goal = goal || r.goalReached;
    });
    expect(goal).toBe(true);
    expect(t.streak).toBe(1);
    expect(t.totalAnswered).toBe(10);
    expect(t.xp).toBe(2 + 9 * 10 + 25);
    // errada volta amanhã; certa só depois
    expect(t.boxes[day[0].id].due).toBe('2026-11-17');
    expect(t.boxes[day[1].id].due).toBe('2026-11-17');
    // não farma XP respondendo de novo
    const again = answerQuestion(t, day[1], day[1].correta, '2026-11-16');
    expect(again.xpGained).toBe(0);
    // dia seguinte: sequência aumenta e a errada vem primeiro
    expect(liveStreak(t, '2026-11-17')).toBe(1);
    expect(liveStreak(t, '2026-11-19')).toBe(0);
    expect(buildDaily(QUESTIONS, t, '2026-11-17').slice(0, 10).map((q) => q.id)).toContain(day[0].id);
    for (const q of buildDaily(QUESTIONS, t, '2026-11-17')) t = answerQuestion(t, q, q.correta, '2026-11-17').state;
    expect(t.streak).toBe(2);
  });
  it('níveis', () => {
    expect(levelInfo(0).name).toBe('Trainee');
    expect(levelInfo(150).index).toBe(1);
    expect(levelInfo(99999).progress).toBe(1);
  });
});

describe('histórico permanente', () => {
  it('arquiva só dias passados, mantém vendas e exporta CSV', () => {
    const s = [mk('2026-11-10', '19:00', 80), mk('2026-11-16', '19:00', 10)];
    const h = archivePast({}, s, [], emptyModel(), '2026-11-16');
    expect(Object.keys(h)).toEqual(['2026-11-10']);
    expect(h['2026-11-10'].s[0]).toEqual(['19:00', 'Filme X', 'Sala 1', 80, 100, 100]);
    // reimportação sem vendas não apaga o que já foi arquivado
    const h2 = archivePast(h, [mk('2026-11-10', '19:00', null)], [], emptyModel(), '2026-11-16');
    expect(h2['2026-11-10'].s[0][3]).toBe(80);
    expect(historyCSV(h)).toContain('2026-11-10;2;19:00;Filme X;Sala 1;100;80;0.80');
    expect(sessionsFromHistory('2026-11-10', h['2026-11-10'])[0].sold).toBe(80);
  });
});

describe('padrão de pico e feedback explicado', () => {
  const sessions = [mk('2026-11-12', '19:00', 90), mk('2026-11-12', '15:00', 20)];
  it('aprende horas de pico por dia da semana e passa a pesar', () => {
    let m = emptyModel();
    const day = '2026-11-05'; // quinta
    expect(peakRate(day, 19, m)).toBeNull();
    for (const d of ['2026-11-05', '2026-11-12', '2026-11-19']) {
      const fb = { date: d, predicted: 50, actual: 50, peakHours: [19], reward: 1 };
      m = applyFeedback(m, fb, [], new Map());
    }
    expect(peakRate('2026-11-26', 19, m)!).toBeGreaterThan(0.7);
    expect(peakRate('2026-11-26', 15, m)!).toBeLessThan(0.2);
    const idx = moviesIndex([]);
    const withP = scoreSession(sessions[0], sessions, idx, m).score;
    const without = scoreSession(sessions[0], sessions, idx, emptyModel()).score;
    expect(withP).toBeGreaterThan(without);
  });
  it('ocupação continua sendo o componente que mais pesa', () => {
    const idx = moviesIndex([]);
    const full = scoreSession(mk('2026-11-12', '15:00', 100), [], idx, emptyModel()).score;
    const empty = scoreSession(mk('2026-11-12', '15:00', 5), [], idx, emptyModel()).score;
    expect(full - empty).toBeGreaterThanOrEqual(30);
  });
  it('explica acerto/erro do dia e do pico', () => {
    const m = emptyModel();
    const fb = makeFeedback({ date: '2026-11-12', actual: 90, peakHours: [21], causes: ['estreia_lotou'] }, sessions, [], m);
    const ex = explainFeedback(fb, sessions, [], m);
    expect(ex.verdict).toBe('subestimou');
    expect(ex.peakHit).toBe(false);
    expect(ex.lines.join(' ')).toContain('Errei o horário do pico');
    expect(ex.lines.join(' ')).toContain('Estreia');
    expect(peakAccuracy([fb])).toEqual({ total: 1, hits: 0 });
  });
});
