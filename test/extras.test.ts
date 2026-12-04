import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBomboniere } from '../collector/sources/bomboniere.mjs';
import { backoffMs, canOpen, hasOwner, hashPin, makeProfile, validPin, verifyPin } from '../src/domain/auth';
import { defaultPopcorn, avgPopcornPrice, learnPopcorn, normalizePopcorn, popcornPlan } from '../src/domain/popcorn';
import { mergePlans, seedPlans } from '../src/domain/plans';
import type { PriceItem, Session } from '../src/domain/types';

const mk = (time: string, sold: number | null, cap = 100): Session => ({ id: time, date: '2026-11-19', time, movie: 'Filme', room: 'Sala 1', capacity: cap, sold, durationMin: 100 }) as Session;

describe('bomboniere', () => {
  it('lê todas as categorias, inclusive REFRIG POST MIX', () => {
    const items = parseBomboniere(readFileSync('test/fixtures/bomboniere.html', 'utf8')) as { group: string }[];
    const groups = new Set(items.map((i) => i.group));
    expect(groups.has('REFRIG POST MIX')).toBe(true);
    expect(groups.size).toBeGreaterThanOrEqual(12);
  });
});

describe('pipoca', () => {
  const base = () => ({ ...defaultPopcorn().config, avgTicket: 20 });
  it('só manda estourar 10 min DEPOIS do início da entrada, separando doce e salgada', () => {
    const plan = popcornPlan([mk('14:00', 100), mk('15:00', 10)], '2026-11-19', [], base());
    // 100 pessoas × 0,30 = 30 porções; 25% doce → 22,5 salgadas no intervalo 13:30
    const slot = plan.slots.find((s) => s.time === '13:30')!;
    expect(slot.portions).toBe(23);
    expect(slot.startAt).toBe('13:40');
    expect(plan.slots.every((s) => !s.startAt || s.startAt > s.time)).toBe(true);
    expect(plan.sweet.portions).toBe(8);
    expect(plan.sweet.batches).toBe(1);
    expect(plan.totalPortions).toBe(plan.slots.reduce((a, x) => a + x.portions, 0) + plan.sweet.portions);
  });
  it('não faz panela para demanda pequena e reaproveita o estoque do intervalo anterior', () => {
    const plan = popcornPlan([mk('14:00', 12)], '2026-11-19', [], base());
    expect(plan.slots[0].batches).toBe(0); // ~3 porções: nada de panela inteira
    const heavy = popcornPlan([mk('14:00', 200), mk('14:30', 200)], '2026-11-19', [], base());
    const sum = heavy.slots.reduce((a, x) => a + x.batches, 0);
    expect(sum).toBeLessThanOrEqual(Math.ceil(heavy.slots.reduce((a, x) => a + x.portions, 0) / 16) + 1);
  });
  it('um dia cheio não passa de um número razoável de panelas', () => {
    const day = ['10:00', '12:30', '14:00', '16:30', '19:00', '21:30'].map((t) => mk(t, 40));
    const plan = popcornPlan(day, '2026-11-19', [], base());
    expect(plan.totalBatches + plan.sweet.batches).toBeLessThanOrEqual(8);
  });
  it('aprende: faltou aumenta, sobrou diminui; panelas feitas e vendidos reais prevalecem', () => {
    const s = [mk('19:00', 100)];
    const st = defaultPopcorn();
    const plan = popcornPlan(s, '2026-11-19', [], base());
    const a0 = st.config.attach;
    expect(learnPopcorn(st, { date: '2026-11-19', leftover: 'faltou' }, plan, s).state.config.attach).toBeGreaterThan(a0);
    expect(learnPopcorn(st, { date: '2026-11-19', leftover: 'sobrou' }, plan, s).state.config.attach).toBeLessThan(a0);
    const real = learnPopcorn(st, { date: '2026-11-19', leftover: 'ok', portionsSold: plan.totalPortions * 2 }, plan, s).state;
    expect(real.config.attach).toBeCloseTo(a0 * Math.sqrt(2), 2);
    expect(real.config.bucket['4-noite']).toBeGreaterThan(1);
    const again = popcornPlan(s, '2026-11-19', [], { ...real.config, avgTicket: 20 });
    expect(again.totalPortions).toBeGreaterThan(plan.totalPortions);
    // fez bem menos panelas do que o plano → o app reduz
    const few = learnPopcorn(st, { date: '2026-11-19', leftover: 'ok', batchesMade: 1 }, plan, s).state;
    expect(few.config.attach).toBeLessThan(a0);
  });
  it('mistura doce × salgada aprende com o feedback por tipo', () => {
    const s = [mk('19:00', 100)];
    const st = defaultPopcorn();
    const plan = popcornPlan(s, '2026-11-19', [], base());
    const out = learnPopcorn(st, { date: '2026-11-19', leftover: 'ok', sweetLeft: 'sobrou', saltyLeft: 'faltou' }, plan, s).state;
    expect(out.config.sweetShare).toBeCloseTo(0.25 - 0.06, 5);
  });
  it('troca os valores iniciais antigos (v1.9) se você nunca ensinou', () => {
    const old = normalizePopcorn({ config: { ...defaultPopcorn().config, attach: 0.45, portionsPerBatch: 24 }, feedback: [] });
    expect(old.config.attach).toBe(0.3);
    expect(old.config.portionsPerBatch).toBe(16);
    const mine = normalizePopcorn({ config: { ...defaultPopcorn().config, attach: 0.45, portionsPerBatch: 24, samples: 3 }, feedback: [] });
    expect(mine.config.attach).toBe(0.45);
  });
  it('preço médio ignora combos/refil e separa doce de salgada', () => {
    const p = (id: string, name: string, price: number): PriceItem => ({ id, name, category: 'bomboniere', price });
    const list = [p('a', 'Pipoca salgada grande', 20), p('b', 'Pipoca salgada média', 10), p('c', 'Refil de pipoca', 5), p('d', 'Combo 1', 99), p('e', 'Pipoca doce grande', 30)];
    expect(avgPopcornPrice(list, 'salgada')).toBe(15);
    expect(avgPopcornPrice(list, 'doce')).toBe(30);
    expect(avgPopcornPrice([])).toBe(18);
  });
});

describe('perfis e PIN', () => {
  it('valida, verifica e bloqueia por tentativas', async () => {
    expect(validPin('1234')).toBe(true);
    expect(validPin('12a4')).toBe(true); // senha pode ter letras
    expect(validPin('a'.repeat(33))).toBe(false);
    expect(validPin('123')).toBe(false);
    const p = await makeProfile('x', 'Danih', 'admin', '4821');
    expect(p.hash).not.toContain('4821');
    expect(await verifyPin(p, '4821')).toBe(true);
    expect(await verifyPin(p, '4822')).toBe(false);
    expect(await hashPin('4821', p.salt)).toBe(p.hash);
    await expect(makeProfile('y', 'a', 'admin', '1')).rejects.toThrow();
    expect(backoffMs(4)).toBe(0);
    expect(backoffMs(5)).toBe(30_000);
    expect(backoffMs(30)).toBe(600_000);
  });
  it('permissões por perfil', () => {
    expect(canOpen('admin', 'notas')).toBe(true);
    expect(canOpen('gerente', 'relatorios')).toBe(true);
    expect(canOpen('gerente', 'estoque')).toBe(true);
    expect(canOpen('equipe', 'relatorios')).toBe(false);
    expect(hasOwner([{ id: '1', name: 'a', role: 'gerente', salt: '', hash: '' }])).toBe(false);
  });
});

describe('planos', () => {
  it('troca o exemplo pelos planos do manual e preserva os seus', () => {
    const seed = seedPlans([{ nome: 'Blue', como_atingir: '8 estrelas', beneficios: ['x'] }]);
    const out = mergePlans([{ id: 'pl1', name: 'Plano de fidelização', description: 'Preencha com as regras do plano' }, { id: 'meu', name: 'Meu', description: 'k' }], seed);
    expect(out.map((p) => p.id)).toEqual(['meu', 'mm-blue']);
    expect(out[1].description).toContain('CPF');
  });
});

import { parseDetail, collectDetails } from '../collector/sources/veloxDetail.mjs';
import { capacityHints, soldFromAvailable, updateRoomEverywhere, DEFAULT_ROOMS } from '../src/domain/rooms';
import { parseVelox } from '../collector/sources/velox.mjs';

describe('detalhe da sessão (Velox)', () => {
  const html = readFileSync('test/fixtures/velox-detail.html', 'utf8');
  it('lê preços por tipo de ingresso e lugares livres', () => {
    const d = parseDetail(html);
    expect(d.available).toBe(200);
    expect(d.tickets.find((t) => t.name === 'Inteira')!.price).toBe(33);
    expect(d.tickets.find((t) => t.name === 'Meia')!.price).toBe(16.5);
    expect(d.tickets.find((t) => t.name === 'MMais Black')!.price).toBe(17);
    expect(d.tickets.find((t) => t.name.includes('Pacote'))!.note).toContain('4 ingressos');
  });
  it('anexa às sessões e guarda o id da Velox', async () => {
    const parsed = parseVelox(readFileSync('test/fixtures/velox.json', 'utf8'), '2026-11-15') as { sessions: { vsid?: string; available?: number }[] };
    expect(parsed.sessions.every((s) => s.vsid === undefined || typeof s.vsid === 'string')).toBe(true);
    const sessions = [{ vsid: 'abc', date: '2026-11-17', time: '10:00' } as { vsid: string; date: string; time: string; available?: number }];
    const http = { text: async () => html };
    const r = await collectDetails({ sessions, http, urlTemplate: 'x/{id}', days: 7, today: '2026-11-17' });
    expect(r.ok).toBe(1);
    expect(sessions[0].available).toBe(200);
  });
});

describe('lugares do site → vendidos', () => {
  const s = { id: '1', date: '2026-11-17', time: '19:00', movie: 'X', room: 'Sala 2', capacity: 225, sold: null, durationMin: 100, available: 108 } as Session;
  it('calcula vendidos e sugere a lotação', () => {
    expect(soldFromAvailable(s).sold).toBe(117);
    expect(soldFromAvailable({ ...s, blocked: 5 }).sold).toBe(112);
    expect(soldFromAvailable({ ...s, capacity: 0 }).sold).toBeNull();
    expect(capacityHints([s, { ...s, id: '2', available: 225 }])).toEqual([{ room: 'Sala 2', seats: 225, n: 2 }]);
  });
  it('ao informar os lugares da sala, os vendidos aparecem', () => {
    const rooms = DEFAULT_ROOMS.map((r) => (r.name === 'Sala 2' ? { ...r } : r));
    const out = updateRoomEverywhere(rooms, [{ ...s, capacity: 0 }], 'r2', { capacity: 225 }, '2026-11-17');
    expect(out.sessions[0].sold).toBe(117);
  });
});

import { parseLayout } from '../collector/sources/veloxLayout.mjs';

describe('mapa de poltronas (Velox)', () => {
  it('lê lotação, livres e bloqueados do mapa real de uma sessão', () => {
    const l = parseLayout(readFileSync('test/fixtures/velox-layout.html', 'utf8'));
    expect(l.capacity).toBe(116);
    expect(l.free).toBe(108);
    expect(l.blocked).toBe(8);
    expect(l.sold).toBe(0);
    expect(l.rows).toBe(8);
  });
  it('rejeita página sem mapa', () => {
    expect(() => parseLayout('<html>nada</html>')).toThrow(/mapa/);
  });
  it('sugere a lotação exata do site com prioridade', () => {
    const hints = capacityHints([], { 'Sala 2': 116 });
    expect(hints).toEqual([{ room: 'Sala 2', seats: 116, n: 0, exact: true }]);
  });
});

import { applyRoomLayouts } from '../collector/sources/veloxLayout.mjs';

describe('completar sessões pela sala', () => {
  it('lotação, bloqueados e vendidos (com lugares livres) para dias sem mapa', () => {
    const rooms = [{ name: 'Sala 2', capacity: 116, blocked: 8 }];
    const a = { room: 'Sala 2', capacity: 0, sold: null, available: 100, estimated: true } as { room: string; capacity: number; sold: number | null; available?: number; estimated: boolean; blocked?: number };
    const b = { room: 'Sala 2', capacity: 0, sold: null, estimated: true } as typeof a;
    const done = { room: 'Sala 2', capacity: 116, sold: 5, blocked: 8, available: 103, estimated: false } as typeof a;
    expect(applyRoomLayouts([a, b, done], rooms)).toBe(2);
    expect(a).toMatchObject({ capacity: 116, blocked: 8, sold: 8, estimated: false }); // 116 − 8 − 100
    expect(b.sold).toBeNull();
    expect(b.capacity).toBe(116);
    expect(done.sold).toBe(5);
  });
});
