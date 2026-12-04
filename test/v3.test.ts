import { describe, expect, it } from 'vitest';
import { checkMonth, requestSwap, decideSwap, buyOff, unbuyOff, setMonthOffs } from '../src/domain/scheduleRules';
import { statusFor } from '../src/domain/schedule';
import { analyzeDay, defaultClockConfig } from '../src/domain/timeclock';
import { genreKey } from '../src/domain/recommend';
import { findByLogin } from '../src/domain/auth';
import type { ScheduleConfig } from '../src/domain/types';

const dez = ['01', '03', '07', '13', '15', '19', '24', '25', '29'].map((d) => `2026-12-${d}`);
const base = (): ScheduleConfig => setMonthOffs({ work: 5, off: 2, anchorOff: '2026-12-24', overrides: {}, configured: true } as ScheduleConfig, '2026-12', dez, 'papel');

describe('escala mensal 5x2', () => {
  it('dezembro de 2026 do papel não gera avisos', () => expect(checkMonth(dez, '2026-12')).toEqual([]));
  it('avisa 3 folgas na semana e falta de domingo', () => {
    expect(checkMonth(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12').length).toBeGreaterThan(0);
  });
  it('o mês manual vale sobre o ciclo', () => {
    const c = base();
    expect(statusFor('2026-12-13', c)).toBe('off');
    expect(statusFor('2026-12-02', c)).toBe('work');
  });
  it('folga comprada vira trabalho e pode ser desfeita', () => {
    const c = buyOff(base(), '2026-12-03');
    expect(statusFor('2026-12-03', c)).toBe('work');
    expect(statusFor('2026-12-03', unbuyOff(c, '2026-12-03'))).toBe('off');
    expect(buyOff(base(), '2026-12-02').bought ?? []).toEqual([]);
  });
});

describe('troca com autorização', () => {
  const ask = () => requestSwap(base(), { id: 's1', today: '2026-12-04', toWork: '2026-12-03', toOff: '2026-12-04' });
  it('pedido não muda a escala', () => {
    const r = ask();
    expect(r.error).toBeUndefined();
    expect(statusFor('2026-12-03', r.cfg)).toBe('off');
  });
  it('autorizada aplica; negada não', () => {
    const ok = decideSwap(ask().cfg, 's1', 'autorizada', 'Gerência', '2026-12-04');
    expect(statusFor('2026-12-03', ok)).toBe('work');
    expect(statusFor('2026-12-04', ok)).toBe('off');
    const no = decideSwap(ask().cfg, 's1', 'negada', 'Gerência', '2026-12-04');
    expect(statusFor('2026-12-03', no)).toBe('off');
  });
  it('recusa dias inválidos', () => {
    expect(requestSwap(base(), { id: 'x', today: '2026-12-04', toWork: '2026-12-02', toOff: '2026-12-04' }).error).toBeTruthy();
  });
});

describe('ponto em 4 batidas', () => {
  const cfg = defaultClockConfig();
  it('dia incompleto não entra no saldo', () => {
    const a = analyzeDay('2026-11-22', { punches: [{ id: 'a', slot: 1, time: '16:01' }, { id: 'b', slot: 2, time: '17:02' }, { id: 'c', slot: 3, time: '22:20' }] } as never, 'work', cfg, '2026-12-04');
    expect(a.status).toBe('incompleto');
    expect(a.balanceMin).toBe(0);
  });
  it('dia completo de 14/11 fecha 7h40', () => {
    const a = analyzeDay('2026-11-14', { punches: [['13:30', 0], ['17:09', 1], ['18:09', 2], ['22:21', 3]].map(([t, s], i) => ({ id: String(i), slot: s, time: t })) } as never, 'work', cfg, '2026-12-04');
    expect(a.workedMin).toBe(8 * 60 + 51 - 60);
  });
});

describe('preferências e usuário', () => {
  it('genreKey ignora acento e caixa', () => expect(genreKey('Animação')).toBe(genreKey('animacao')));
  it('usuário digitado é achado por nome', () => expect(findByLogin([{ id: 'danih', name: 'Daniel' }], ' DANIH ')?.id).toBe('danih'));
});
