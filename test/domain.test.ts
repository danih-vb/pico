import { describe, expect, it } from 'vitest';
import { addDays, endOfMonth, weekStart, dow } from '../src/domain/dates';
import { baseStatus, monthSummary, nextDayOff, setOverride, statusFor, swapDays } from '../src/domain/schedule';
import { voucherStatus, weeklyDate, weeklyStatus } from '../src/domain/vouchers';
import { applyFeedback, accuracy, dayStress, emptyModel, levelOf, moviesIndex, rewardOf, scoreSession, verdictOf } from '../src/domain/stress';
import { mergeMovies, mergeSessions, pruneSessions } from '../src/domain/catalog';
import { DEFAULT_ROOMS, applyRoomToMovie, assignRoom, freeSeats, overbooked, roomsConfigured, suggestRoom, updateRoomEverywhere } from '../src/domain/rooms';
import { projectedOccupancy } from '../src/domain/stress';
import { makeFeedback, causeCounts } from '../src/domain/feedback';
import { buildDailyReport, buildWeeklyReport, dailyReportText, peakWindows, weeklyReportText } from '../src/domain/report';
import { cartTotals } from '../src/domain/pricing';
import { recommend } from '../src/domain/recommend';
import type { Movie, ScheduleConfig, Session, VoucherConfig, WatchEntry } from '../src/domain/types';

const cfg: ScheduleConfig = { work: 5, off: 1, anchorOff: '2026-11-01', overrides: {}, configured: true };

describe('datas', () => {
  it('calcula fim do mês e início da semana', () => {
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28');
    expect(endOfMonth('2024-02-10')).toBe('2024-02-29');
    expect(weekStart('2026-11-13')).toBe('2026-11-12'); // sexta -> quinta (semana do cinema)
    expect(weekStart('2026-11-12')).toBe('2026-11-12');
    expect(weekStart('2026-11-18')).toBe('2026-11-12'); // quarta fecha a semana
    expect(weekStart('2026-11-13', 1)).toBe('2026-11-09');
    expect(dow('2026-11-13')).toBe(5);
  });
});

describe('escala 5x1', () => {
  it('folga a cada 6 dias a partir da âncora', () => {
    expect(baseStatus('2026-11-01', cfg)).toBe('off');
    expect(baseStatus('2026-11-02', cfg)).toBe('work');
    expect(baseStatus('2026-11-06', cfg)).toBe('work');
    expect(baseStatus('2026-11-07', cfg)).toBe('off');
    expect(baseStatus('2026-10-26', cfg)).toBe('off'); // antes da âncora também funciona
  });
  it('acha próxima folga', () => {
    expect(nextDayOff('2026-11-02', cfg)).toBe('2026-11-07');
    expect(nextDayOff('2026-11-07', cfg)).toBe('2026-11-07');
  });
  it('troca e ajuste sobrescrevem o automático', () => {
    const swapped = swapDays(cfg, '2026-11-04', '2026-11-07');
    expect(statusFor('2026-11-04', swapped)).toBe('off');
    expect(statusFor('2026-11-07', swapped)).toBe('work');
    expect(nextDayOff('2026-11-02', swapped)).toBe('2026-11-04');
  });
  it('setOverride remove ajuste redundante', () => {
    const a = setOverride(cfg, '2026-11-03', 'off');
    expect(a.overrides['2026-11-03']).toBe('off');
    const b = setOverride(a, '2026-11-03', 'work');
    expect(b.overrides['2026-11-03']).toBeUndefined();
  });
  it('resume o mês', () => {
    const s = monthSummary('2026-11-15', cfg);
    expect(s.workDays + s.offDays).toBe(30);
    expect(s.offDays).toBe(5); // 1, 7, 13, 19, 25
  });
});

describe('vouchers', () => {
  const v: VoucherConfig = { perMonth: 2, weeklyDow: 3, weeklyOverrides: {}, alertDays: 7 };
  const used = (date: string): WatchEntry => ({ id: date, date, title: 'x', kind: 'voucher' });

  it('não acumula entre meses', () => {
    const st = voucherStatus([used('2026-10-10'), used('2026-10-12')], v, '2026-11-05');
    expect(st.used).toBe(0);
    expect(st.remaining).toBe(2);
  });
  it('avisa no fim do mês se sobrou voucher', () => {
    expect(voucherStatus([used('2026-11-02')], v, '2026-11-25').alert).toBe(true);
    expect(voucherStatus([used('2026-11-02')], v, '2026-11-10').alert).toBe(false);
    expect(voucherStatus([used('2026-11-02'), used('2026-11-03')], v, '2026-11-29').alert).toBe(false);
  });
  it('filme semanal respeita dia e ajuste da semana', () => {
    expect(weeklyDate('2026-11-13', v)).toBe('2026-11-18'); // quarta que fecha a semana quinta→quarta
    const o: VoucherConfig = { ...v, weeklyOverrides: { '2026-11-12': '2026-11-14' } };
    expect(weeklyDate('2026-11-13', o)).toBe('2026-11-14');
  });
  it('sugere folga quando o dia do filme é dia de trabalho', () => {
    const st = weeklyStatus([], v, cfg, '2026-11-13');
    expect(st.conflictsWithWork).toBe(true); // 11/11 é trabalho
    expect(st.suggestion).toBe('2026-11-13'); // folga mais próxima da semana
    expect(st.done).toBe(false);
  });
});

describe('estresse', () => {
  const movies: Movie[] = [
    { title: 'Estreia', synopsis: '', genres: ['Ação'], rating: '12', premiere: true, hype: 0.9 },
    { title: 'Quieto', synopsis: '', genres: ['Drama'], rating: '14', premiere: false, hype: 0.1 },
  ];
  const idx = moviesIndex(movies);
  const mk = (id: string, time: string, movie: string, sold: number): Session => ({
    id, date: '2026-11-14', time, movie, room: 'S', capacity: 100, sold, durationMin: 120,
  });

  it('níveis', () => {
    expect(levelOf(10)).toBe('baixo');
    expect(levelOf(40)).toBe('moderado');
    expect(levelOf(70)).toBe('alto');
    expect(levelOf(90)).toBe('critico');
  });
  it('sessão cheia de estreia pesa mais que sessão vazia de drama', () => {
    const day = [mk('a', '19:00', 'Estreia', 95), mk('b', '15:00', 'Quieto', 5)];
    const a = scoreSession(day[0], day, idx);
    const b = scoreSession(day[1], day, idx);
    expect(a.score).toBeGreaterThan(b.score);
    expect(a.score).toBeLessThanOrEqual(100);
  });
  it('sessões simultâneas aumentam a pressão', () => {
    const alone = [mk('a', '19:00', 'Quieto', 50)];
    const together = [mk('a', '19:00', 'Quieto', 50), mk('b', '19:05', 'Quieto', 50), mk('c', '19:10', 'Quieto', 50)];
    expect(scoreSession(together[0], together, idx).score).toBeGreaterThan(scoreSession(alone[0], alone, idx).score);
  });
  it('dia sem sessões = 0', () => {
    expect(dayStress([], '2026-11-14', idx).score).toBe(0);
  });
  it('feedback ajusta o viés na direção do erro e respeita o limite', () => {
    const sessions = [mk('a', '19:00', 'Quieto', 50)];
    const m1 = applyFeedback(emptyModel(), { date: '2026-11-14', predicted: 40, actual: 80 }, sessions, idx);
    const key = Object.keys(m1.bias)[0];
    expect(m1.bias[key]).toBeCloseTo(6); // 0,15 × erro 40
    let m = m1;
    for (let i = 0; i < 80; i++) m = applyFeedback(m, { date: '2026-11-14', predicted: 0, actual: 100 }, sessions, idx);
    expect(m.bias[key]).toBe(25);
  });
  it('acurácia', () => {
    const a = accuracy([
      { date: 'x', predicted: 50, actual: 55 },
      { date: 'y', predicted: 50, actual: 90 },
    ]);
    expect(a).toMatchObject({ total: 2, hits: 1, meanAbsError: 23 });
  });
});

describe('preços', () => {
  const items = [
    { id: 'i', name: 'Ingresso', category: 'ingresso' as const, price: 40 },
    { id: 'c', name: 'Combo', category: 'combo' as const, price: 30 },
  ];
  it('meia = 50% só em ingresso', () => {
    const t = cartTotals([{ itemId: 'i', qty: 2, meia: 1 }, { itemId: 'c', qty: 1, meia: 1 }], items);
    expect(t.subtotal).toBe(40 + 20 + 30);
  });
  it('desconto percentual', () => {
    expect(cartTotals([{ itemId: 'c', qty: 2 }], items, 10).total).toBe(54);
  });
});

describe('recomendação', () => {
  it('prioriza gêneros curtidos e esconde assistidos', () => {
    const movies: Movie[] = [
      { title: 'A', synopsis: '', genres: ['Terror'], rating: '16', premiere: false, hype: 0.2 },
      { title: 'B', synopsis: '', genres: ['Comédia'], rating: 'L', premiere: false, hype: 0.2 },
      { title: 'C', synopsis: '', genres: ['Terror'], rating: '16', premiere: false, hype: 0.2 },
    ];
    const r = recommend(movies, [{ id: '1', date: '2026-11-01', title: 'C', kind: 'semanal', score: 5 }], ['Terror']);
    expect(r.map((x) => x.movie.title)).toEqual(['A', 'B']);
  });
});

describe('addDays', () => {
  it('atravessa virada de mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});


describe('aprendizado por recompensa', () => {
  const movies: Movie[] = [{ title: 'Estreia', synopsis: '', genres: [], rating: '12', premiere: true, hype: 0.9 }];
  const idx = moviesIndex(movies);
  const sessions: Session[] = [
    { id: 'a', date: '2026-11-14', time: '19:00', movie: 'Estreia', room: 'S', capacity: 100, sold: 60, durationMin: 120 },
    { id: 'b', date: '2026-11-14', time: '19:05', movie: 'Estreia', room: 'S2', capacity: 100, sold: 60, durationMin: 120 },
  ];

  it('recompensa e veredito', () => {
    expect(rewardOf(50, 60)).toBe(1);
    expect(rewardOf(0, 100)).toBe(-1);
    expect(rewardOf(50, 85)).toBeCloseTo(-0.571, 2);
    expect(verdictOf(40, 80)).toBe('subestimou');
    expect(verdictOf(80, 40)).toBe('superestimou');
    expect(verdictOf(50, 60)).toBe('acertou');
  });

  it('repetir o mesmo erro faz a previsão convergir para a realidade', () => {
    let model = emptyModel();
    const before = dayStress(sessions, '2026-11-14', idx, model).score;
    for (let i = 0; i < 12; i++) {
      const predicted = dayStress(sessions, '2026-11-14', idx, model).score;
      model = applyFeedback(model, { date: '2026-11-14', predicted, actual: 95 }, sessions, idx);
    }
    const after = dayStress(sessions, '2026-11-14', idx, model).score;
    expect(Math.abs(95 - after)).toBeLessThan(Math.abs(95 - before));
    for (const v of Object.values(model.mult)) expect(v).toBeGreaterThanOrEqual(0.4), expect(v).toBeLessThanOrEqual(2);
  });

  it('venda avulsa informada vira histórico por horário e passa a pesar', () => {
    let model = emptyModel();
    const base = scoreSession(sessions[0], sessions, idx, model).score;
    for (let i = 0; i < 3; i++) {
      model = applyFeedback(model, makeFeedback({ date: '2026-11-14', actual: 70, ticketSales: 'alta', snackSales: 'alta' }, sessions, movies, model), sessions, idx);
    }
    const bucket = Object.keys(model.walkIn)[0];
    expect(model.walkIn[bucket].n).toBe(3);
    expect(scoreSession(sessions[0], sessions, idx, model).reasons.join(' ')).toContain('venda avulsa');
    expect(scoreSession(sessions[0], sessions, idx, model).score).not.toBe(base);
  });

  it('feedback guarda previsão, recompensa e causas', () => {
    const fb = makeFeedback({ date: '2026-11-14', actual: 90, causes: ['fila', 'bomboniere'], peakHours: [20, 19] }, sessions, movies, emptyModel());
    expect(fb.peakHours).toEqual([19, 20]);
    expect(fb.reward).toBeLessThanOrEqual(1);
    expect(causeCounts([fb, { ...fb, date: '2026-11-15', causes: ['fila'] }])[0]).toMatchObject({ id: 'fila', count: 2 });
  });

  it('tendência de recompensa', () => {
    const mk2 = (d: number, reward: number) => ({ date: `2026-11-${String(d).padStart(2, '0')}`, predicted: 50, actual: 50, reward });
    const fb = [...[1, 2, 3, 4, 5, 6, 7].map((d) => mk2(d, -0.5)), ...[8, 9, 10, 11, 12, 13, 14].map((d) => mk2(d, 1))];
    expect(accuracy(fb).trend).toBe('melhorando');
  });
});

describe('catálogo (mesclagem segura)', () => {
  const base: Session = { id: 'x', date: '2026-11-14', time: '19:00', movie: 'Lago dos Ossos', room: 'Sala 3', capacity: 80, sold: 40, durationMin: 120, estimated: false };
  const fromCollector: Session = { id: 'c', date: '2026-11-14', time: '19:00', movie: 'lago dos ossos', room: '—', capacity: 100, sold: null, durationMin: 105, estimated: true, version: 'Dublado' };

  it('não apaga vendidos nem sala/lugares confirmados por você', () => {
    const merged = mergeSessions([base], [fromCollector]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: 'x', sold: 40, room: 'Sala 3', capacity: 80, estimated: false, durationMin: 105, version: 'Dublado' });
  });
  it('sessões novas entram e antigas ficam', () => {
    const merged = mergeSessions([base], [{ ...fromCollector, time: '21:30' }]);
    expect(merged).toHaveLength(2);
  });
  it('hype manual não é sobrescrito; sinopse vazia não apaga a existente', () => {
    const m = mergeMovies(
      [{ title: 'A', synopsis: 'minha sinopse', genres: ['Drama'], rating: '12', premiere: false, hype: 0.9, hypeManual: true }],
      [{ title: 'A', synopsis: '', genres: [], rating: '14', premiere: true, hype: 0.2 }],
    );
    expect(m[0]).toMatchObject({ hype: 0.9, hypeManual: true, synopsis: 'minha sinopse', genres: ['Drama'], rating: '14', premiere: true });
  });
  it('remove sessões muito antigas', () => {
    const old = { ...base, id: 'o', date: '2026-08-01' };
    expect(pruneSessions([old, base], '2026-11-14', 60).map((s) => s.id)).toEqual(['x']);
  });
});

describe('relatórios', () => {
  const movies: Movie[] = [
    { title: 'Estreia', synopsis: '', genres: [], rating: '12', premiere: true, hype: 0.9, releaseDate: '2026-11-14' },
    { title: 'Quieto', synopsis: '', genres: [], rating: '14', premiere: false, hype: 0.1 },
  ];
  const cfg: ScheduleConfig = { work: 5, off: 1, anchorOff: '2026-11-15', overrides: {}, configured: true };
  const sess = (date: string, time: string, movie: string, sold: number, id: string): Session => ({ id, date, time, movie, room: 'S', capacity: 100, sold, durationMin: 120 });
  const sessions: Session[] = [
    sess('2026-11-14', '14:00', 'Quieto', 5, 'a'),
    sess('2026-11-14', '19:00', 'Estreia', 95, 'b'),
    sess('2026-11-14', '19:10', 'Estreia', 90, 'c'),
    sess('2026-11-14', '19:15', 'Quieto', 60, 'd'),
    sess('2026-11-13', '19:00', 'Estreia', 90, 'e'),
    sess('2026-11-13', '19:10', 'Estreia', 90, 'f'),
  ];
  const ctx = { sessions, movies: moviesIndex(movies), movieList: movies, model: emptyModel(), schedule: cfg, assignments: {}, feedback: [] };

  it('agrupa horas consecutivas em janelas de pico e ignora o resto', () => {
    const w = peakWindows(
      [{ hour: 17, score: 40, sessions: 1 }, { hour: 18, score: 70, sessions: 2 }, { hour: 19, score: 85, sessions: 2 }, { hour: 20, score: 20, sessions: 1 }, { hour: 21, score: 65, sessions: 1 }],
      [],
    );
    expect(w.map((x) => [x.startHour, x.endHour, x.score])).toEqual([[18, 20, 85], [21, 22, 65]]);
  });
  it('relatório diário aponta pico da noite e sessões que mais pesam', () => {
    const r = buildDailyReport('2026-11-14', ctx);
    expect(r.peaks.length).toBeGreaterThan(0);
    expect(r.peaks[0].startHour).toBeGreaterThanOrEqual(19);
    expect(r.topSessions[0].session.movie).toBe('Estreia');
    expect(r.premieres.map((m) => m.title)).toEqual(['Estreia']);
    expect(dailyReportText(r)).toContain('Picos:');
  });
  it('relatório semanal resume dias, horários repetidos e estreias', () => {
    const r = buildWeeklyReport('2026-11-09', ctx);
    expect(r.days).toHaveLength(7);
    expect(r.days.find((d) => d.date === '2026-11-15')?.off).toBe(true);
    expect(r.hardest).not.toBeNull();
    expect(r.recurring[0]).toMatchObject({ hour: 19, days: 2 });
    expect(r.premieres.map((m) => m.title)).toEqual(['Estreia']);
    expect(weeklyReportText(r)).toContain('RELATÓRIO DA SEMANA');
  });
});


describe('salas e lançamento rápido', () => {
  const rooms = DEFAULT_ROOMS.map((r, i) => ({ ...r, capacity: [120, 100, 100, 80, 90][i], tag: i === 3 ? '3D' : undefined }));
  const mkS = (id: string, time: string, movie: string, extra: Partial<Session> = {}): Session => ({ id, date: '2026-11-14', time, movie, room: '—', capacity: 0, sold: null, durationMin: 120, estimated: true, ...extra });

  it('preset tem 5 salas com lugares ainda não informados', () => {
    expect(DEFAULT_ROOMS.map((r) => r.name)).toEqual(['Sala 1', 'Sala 2', 'Sala 3', 'Sala 4', 'Sala 5']);
    expect(roomsConfigured(DEFAULT_ROOMS)).toBe(false);
    expect(roomsConfigured(rooms)).toBe(true);
  });
  it('escolher a sala traz o nome e os lugares e confirma a sessão', () => {
    const s = assignRoom(mkS('a', '19:00', 'X'), rooms[3]);
    expect(s).toMatchObject({ room: 'Sala 4', capacity: 80, estimated: false });
    // sala sem lugares informados: só troca o nome
    expect(assignRoom(mkS('b', '19:00', 'X'), DEFAULT_ROOMS[0])).toMatchObject({ room: 'Sala 1', capacity: 0, estimated: true });
  });
  it('livres = lugares − bloqueados − vendidos; null se não dá para saber', () => {
    expect(freeSeats(mkS('a', '19:00', 'X', { capacity: 100, sold: 60, blocked: 10 }))).toBe(30);
    expect(freeSeats(mkS('a', '19:00', 'X', { capacity: 100, sold: null }))).toBeNull();
    expect(freeSeats(mkS('a', '19:00', 'X', { capacity: 0, sold: 5 }))).toBeNull();
    expect(overbooked(mkS('a', '19:00', 'X', { capacity: 100, sold: 95, blocked: 10 }))).toBe(true);
    expect(overbooked(mkS('a', '19:00', 'X', { capacity: 100, sold: 90, blocked: 10 }))).toBe(false);
  });
  it('bloqueados reduzem a lotação vendável (mesmos vendidos pesam mais)', () => {
    const base = mkS('a', '19:00', 'X', { capacity: 100, sold: 50 });
    expect(projectedOccupancy({ ...base, blocked: 50 })).toBeGreaterThan(projectedOccupancy(base));
    // sem lugares conhecidos usa o valor inicial, sem quebrar
    expect(projectedOccupancy(mkS('b', '19:00', 'X', { capacity: 0, sold: 10 }))).toBeGreaterThan(0);
  });
  it('sugere a última sala usada pelo mesmo filme', () => {
    const sessions = [
      mkS('o1', '16:00', 'Lago dos Ossos', { date: '2026-11-13', room: 'Sala 3', capacity: 100, estimated: false }),
      mkS('n1', '21:00', 'Lago dos Ossos'),
      mkS('n2', '21:10', 'Outro Filme'),
    ];
    expect(suggestRoom(sessions, rooms, sessions[1])?.name).toBe('Sala 3');
    expect(suggestRoom(sessions, rooms, sessions[2])).toBeNull();
  });
  it('aplica a mesma sala às sessões do filme no dia', () => {
    const sessions = [mkS('a', '14:00', 'Lago dos Ossos'), mkS('b', '21:00', 'Lago dos Ossos'), mkS('c', '21:00', 'Outro')];
    const out = applyRoomToMovie(sessions, '2026-11-14', 'lago dos ossos', rooms[2]);
    expect(out.map((x) => x.room)).toEqual(['Sala 3', 'Sala 3', '—']);
  });
  it('mudar lugares/nome da sala propaga para sessões de hoje em diante, não para o passado', () => {
    const sessions = [
      mkS('p', '19:00', 'X', { date: '2026-11-10', room: 'Sala 2', capacity: 100, estimated: false }),
      mkS('f', '19:00', 'X', { date: '2026-11-14', room: 'Sala 2', capacity: 100, estimated: false }),
    ];
    const r = updateRoomEverywhere(rooms, sessions, 'r2', { capacity: 110, name: 'Sala 2 VIP' }, '2026-11-14');
    expect(r.rooms[1]).toMatchObject({ name: 'Sala 2 VIP', capacity: 110 });
    expect(r.sessions[0]).toMatchObject({ room: 'Sala 2', capacity: 100 });
    expect(r.sessions[1]).toMatchObject({ room: 'Sala 2 VIP', capacity: 110 });
  });
  it('coleta nova não apaga bloqueados, vendidos nem a sala escolhida', () => {
    const mine = mkS('m', '19:00', 'Lago dos Ossos', { room: 'Sala 3', capacity: 100, sold: 40, blocked: 6, estimated: false, updatedAt: '2026-11-14T22:00:00Z' });
    const col = mkS('c', '19:00', 'Lago dos Ossos', { version: 'Dublado' });
    const m = mergeSessions([mine], [col]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ id: 'm', room: 'Sala 3', capacity: 100, sold: 40, blocked: 6, estimated: false, updatedAt: '2026-11-14T22:00:00Z', version: 'Dublado' });
  });
});

describe('tabela de ingressos', () => {
  it('preço por dia da semana e tecnologia', async () => {
    const { ticketPrices, dayGroup } = await import('../src/domain/tickets');
    expect(ticketPrices('2026-11-14').inteira).toBe(36); // sábado 2D
    expect(ticketPrices('2026-11-14').meia).toBe(18);
    expect(ticketPrices('2026-11-16').inteira).toBe(27); // segunda 2D
    expect(ticketPrices('2026-11-16', '3D').meia).toBe(15); // segunda 3D
    expect(ticketPrices('2026-11-12').inteira).toBe(33); // quinta 2D
    expect(ticketPrices('2026-11-17', '2D').black).toBe(14); // terça Moviecom+ Black
    expect(ticketPrices('2026-11-14').prime).toBe(18); // Prime 50% (visto na tela de compra)
    expect(dayGroup('2026-11-18', true)).toBe('fds'); // feriado = preço de fim de semana
  });
});

describe('bomboniere', () => {
  it('pipoca doce lida do site entra na lista inicial', async () => {
    const { seedPriceItems } = await import('../src/domain/tickets');
    const it = seedPriceItems().find((x) => x.id === 'b-pd-mega');
    expect(it?.price).toBe(31);
  });
});

describe('sinais do sistema de venda', () => {
  it('"Últimos lugares" e "Esgotada" elevam a ocupação mesmo sem vendidos', async () => {
    const { projectedOccupancy } = await import('../src/domain/stress');
    const base = { id: 'x', date: '2026-11-17', time: '19:00', movie: 'F', room: 'Sala 1', capacity: 0, sold: null, durationMin: 100 } as never;
    const a = projectedOccupancy(base);
    const b = projectedOccupancy({ ...(base as object), tags: ['Últimos lugares'] } as never);
    const c = projectedOccupancy({ ...(base as object), tags: ['Esgotada'] } as never);
    expect(b).toBeGreaterThan(a + 0.5);
    expect(c).toBe(1);
  });
});

describe('escala semanal da equipe', () => {
  it('lê o texto do papel e acha a função e a folga do Daniel', async () => {
    const { parseRosterText, myDay, staffOnDuty, deriveFromRoster, sundayOff } = await import('../src/domain/roster');
    const { statusFor: statusForTest } = await import('../src/domain/schedule');
    const { ROSTER_SAMPLE } = await import('../src/domain/rosterSample');
    const { days, errors } = parseRosterText(ROSTER_SAMPLE, 2026);
    expect(errors).toEqual([]);
    expect(Object.keys(days)).toHaveLength(7);
    expect(myDay(days['2026-11-13'], 'daniel')).toEqual({ kind: 'off' }); // "Barbara / Daniel"
    expect(myDay(days['2026-11-14'], 'Daniel')).toEqual({ kind: 'cx', caixa: 'Cx03' });
    expect(myDay(days['2026-11-18'], 'Daniel')).toEqual({ kind: 'cx', caixa: 'Cx01' });
    expect(myDay(days['2026-11-12'], 'Daniel')).toEqual({ kind: 'absent' });
    expect(staffOnDuty(days['2026-11-14'])).toBe(5); // Isack, Barbara, Daniel + apoio Pedro, Amanda
    expect(staffOnDuty(days['2026-11-12'])).toBe(4); // equipe enxuta na quinta

    const cfg = { work: 5, off: 1, anchorOff: '2026-01-01', overrides: {}, configured: false };
    const r = deriveFromRoster(days, 'Daniel', cfg, {});
    expect(r.schedule.anchorOff).toBe('2026-11-13'); // primeira folga real vira âncora do 5x1
    expect(r.schedule.configured).toBe(true);
    expect(r.assignments['2026-11-14']).toMatchObject({ role: 'caixa', caixa: 'Cx03' });
    expect(statusForTest('2026-11-19', r.schedule)).toBe('off'); // 5x1 prevê a próxima folga
    expect(statusForTest('2026-11-18', r.schedule)).toBe('work');
    const dom = sundayOff('2026-11', r.schedule, '2026-11-15');
    expect(dom.has).toBe(true); // 01/11 cai em folga do ciclo
  });
});

describe('intervalo', () => {
  it('sugere o horário conforme o objetivo', async () => {
    const { adviseBreak } = await import('../src/domain/breaks');
    const opts = [{ start: 16, label: '16h–17h', score: 40, level: 'moderado' as const }, { start: 17, label: '17h–18h', score: 70, level: 'alto' as const }];
    expect(adviseBreak(opts, 'evitar').pick.start).toBe(17); // sai no mais puxado
    expect(adviseBreak(opts, 'apoio').pick.start).toBe(16); // sai no mais calmo, fica no pico
    expect(adviseBreak([opts[0], { ...opts[1], score: 43 }], 'evitar').tie).toBe(true);
  });
  it('domingo de folga: sugere quando o mês não tem', async () => {
    const { sundayOff } = await import('../src/domain/roster');
    // ciclo com folgas em dias que nunca caem em domingo de dez/2026 (âncora quarta 02/12, ciclo 7)
    const cfg = { work: 6, off: 1, anchorOff: '2026-12-02', overrides: {}, configured: true };
    const r = sundayOff('2026-12', cfg, '2026-12-01');
    expect(r.has).toBe(false);
    expect(r.suggestion).toMatch(/^2026-12-/);
    expect(new Date(`${r.suggestion}T12:00:00Z`).getUTCDay()).toBe(0);
  });
});
