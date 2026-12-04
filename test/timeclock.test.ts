import { describe, expect, it } from 'vitest';
import { adjustMessage, analyzeDay, cinemaWeek, defaultClockConfig, fmtDur, monthRange, periodTotals, workedMinutes } from '../src/domain/timeclock';
import type { DayClock, Punch } from '../src/domain/timeclock';

const P = (...t: string[]): Punch[] => t.map((time, i) => ({ id: String(i), time }));
const cfg = defaultClockConfig();

describe('ponto', () => {
  it('soma pares de batidas', () => {
    expect(workedMinutes(P('14:00', '18:00', '19:00', '22:20'))).toBe(240 + 200);
    expect(fmtDur(440)).toBe('7h20');
  });
  it('batida sobrando não conta e dia incompleto alerta', () => {
    const a = analyzeDay('2026-11-10', { punches: P('14:00', '18:00', '19:00') }, 'work', cfg, '2026-11-19');
    expect(a.status).toBe('incompleto');
    expect(a.alerts.length).toBe(1);
    expect(a.workedMin).toBe(240);
  });
  it('folga se justifica; falta pede justificativa', () => {
    expect(analyzeDay('2026-11-10', undefined, 'off', cfg, '2026-11-19').status).toBe('folga');
    expect(analyzeDay('2026-11-10', { punches: [], kind: 'falta' }, 'work', cfg, '2026-11-19').status).toBe('falta');
    expect(analyzeDay('2026-11-10', { punches: [], kind: 'falta', justification: { reason: 'Atestado médico' } }, 'work', cfg, '2026-11-19').status).toBe('falta_justificada');
  });
  it('esqueceu de bater gera alerta até a gerência ajustar', () => {
    const dc: DayClock = { punches: [...P('14:00', '18:00', '19:00'), { id: 'x', time: '', noReceipt: 'esqueceu_bater' }] };
    expect(analyzeDay('2026-11-10', dc, 'work', cfg, '2026-11-19').alerts.some((x) => /gerência/.test(x))).toBe(true);
    dc.adjust = { done: true };
    expect(analyzeDay('2026-11-10', dc, 'work', cfg, '2026-11-19').alerts.some((x) => /esqueceu/i.test(x))).toBe(false);
  });
  it('totais de semana (qui–qua) e mês', () => {
    expect(cinemaWeek('2026-11-19')).toEqual({ from: '2026-11-19', to: '2026-11-25' });
    expect(monthRange('2026-11-19')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    const clock = { '2026-11-10': { punches: P('14:00', '18:00', '19:00', '22:20') } };
    const t = periodTotals(clock, '2026-11-09', '2026-11-11', () => 'work', cfg, '2026-11-19');
    expect(t.workedMin).toBe(440);
    expect(t.faltas + t.incompletos).toBe(2);
  });
  it('mensagem de ajuste', () => {
    expect(adjustMessage('2026-11-10', { punches: P('14:00') })).toContain('10/11/2026');
  });
});

import { ratingNum, sortMovies, sortSessions } from '../src/domain/sorting';
import type { Movie, Session } from '../src/domain/types';
describe('ordenação', () => {
  const S = (time: string, movie: string): Session => ({ id: time + movie, date: '2026-11-19', time, movie, room: 'Sala 1', capacity: 100, sold: 0, durationMin: 100 });
  const M = (title: string, rating: string): Movie => ({ title, synopsis: '', genres: [], rating, premiere: false, hype: 0.3 });
  it('sessões por horário asc/desc', () => {
    const l = [S('19:00', 'B'), S('14:00', 'A'), S('21:30', 'C')];
    expect(sortSessions(l, 'hora').map((x) => x.time)).toEqual(['14:00', '19:00', '21:30']);
    expect(sortSessions(l, 'hora-desc').map((x) => x.time)).toEqual(['21:30', '19:00', '14:00']);
  });
  it('filmes por horário, A–Z e faixa etária', () => {
    const ms = [M('Zebra', '14'), M('Ágata', 'L'), M('Mar', '18')];
    expect(ratingNum('L')).toBe(0);
    expect(sortMovies(ms, 'az').map((m) => m.title)).toEqual(['Ágata', 'Mar', 'Zebra']);
    expect(sortMovies(ms, 'faixa').map((m) => m.rating)).toEqual(['L', '14', '18']);
    expect(sortMovies(ms, 'faixa-desc').map((m) => m.rating)).toEqual(['18', '14', 'L']);
    expect(sortMovies(ms, 'horario', [S('20:00', 'Mar'), S('15:00', 'Zebra')]).map((m) => m.title)).toEqual(['Zebra', 'Mar', 'Ágata']);
  });
});

import { panorama } from '../src/domain/panorama';
describe('panorama', () => {
  it('soma vendidos por dia/horário e estima sessões sem dado', () => {
    const S = (date: string, time: string, sold: number | null): Session => ({ id: date + time, date, time, movie: 'X', room: 'Sala 1', capacity: 100, sold, durationMin: 100 });
    const p = panorama([S('2026-11-19', '14:00', 50), S('2026-11-19', '19:00', 100), S('2026-11-20', '19:00', null)], '2026-11-19', '2026-11-25');
    expect(p.days[0].flow.people).toBe(150);
    expect(p.days[0].bands).toEqual([0, 50, 100, 0]);
    expect(p.days[1].flow.people).toBe(75); // 100 × 75% de ocupação média
    expect(p.estimated).toBe(1);
  });
});
