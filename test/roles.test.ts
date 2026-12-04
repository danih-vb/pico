import { describe, expect, it } from 'vitest';
import { PRIMARY_BY_ROLE, ROLE_TABS, can, canOpen, normalizeRole, verifyPin, withSeeds } from '../src/domain/auth';
import type { Profile, Role } from '../src/domain/auth';
import { SEED_USERS } from '../src/domain/seedUsers';
import { needsRestock, orderText, defaultStock } from '../src/domain/stock';
import { NEXT_ACTION, setLens, setStage, stageOf } from '../src/domain/portaria';
import { defaultVouchers, moviesOfDay, sessionsOfMovie, voucherStatus } from '../src/domain/vouchers';
import type { Session, WatchEntry } from '../src/domain/types';

describe('perfis e permissões', () => {
  it('versão pessoal: um login inicial (admin) com senha temporária', () => {
    const p = withSeeds([], SEED_USERS);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ id: 'danih', name: 'Daniel', role: 'admin', mustChange: true });
  });
  it('perfil antigo "dona" vira admin e o admin inicial não duplica', () => {
    const old = { id: 'x', name: 'Danih', role: 'dona', salt: 's', hash: 'h' } as unknown as Profile;
    const p = withSeeds([old], SEED_USERS);
    expect(p).toHaveLength(1);
    expect(p.filter((x) => x.role === 'admin')).toHaveLength(1);
    expect(normalizeRole('dona')).toBe('admin');
    expect(p.find((x) => x.id === 'x')?.mustChange).toBeUndefined();
  });
  it('só a líder (e o admin) altera estoque; só a portaria altera lente', () => {
    const roles = Object.keys(ROLE_TABS) as Role[];
    expect(roles.filter((r) => can(r, 'stockEdit')).sort()).toEqual(['admin', 'lider']);
    expect(roles.filter((r) => can(r, 'portariaEdit')).sort()).toEqual(['admin', 'portaria']);
    expect(can('equipe', 'editSessions')).toBe(false);
    expect(can('gerente', 'editSessions')).toBe(true);
    expect(can('gerente', 'editRooms')).toBe(false);
    expect(can('portaria', 'enterSales')).toBe(false);
  });
  it('portaria não vê vendas/preços; equipe não vê estoque; gerência vê estoque', () => {
    expect(canOpen('portaria', 'lancar')).toBe(false);
    expect(canOpen('portaria', 'portaria')).toBe(true);
    expect(canOpen('equipe', 'estoque')).toBe(false);
    expect(canOpen('subop', 'estoque')).toBe(true);
    for (const r of Object.keys(PRIMARY_BY_ROLE) as Role[]) expect(PRIMARY_BY_ROLE[r].every((t) => canOpen(r, t))).toBe(true);
  });
  it('hash do seed não é um PIN óbvio', async () => {
    const p = SEED_USERS[0] as unknown as Profile;
    for (const pin of ['0000', '1234', '123456', '000000']) expect(await verifyPin(p, pin)).toBe(false);
  });
});

describe('estoque e portaria', () => {
  it('lista de reposição só com baixo/acabou e texto do pedido', () => {
    const st = defaultStock();
    expect(needsRestock(st)).toHaveLength(0);
    st[0].level = 'falta'; st[1].level = 'baixo'; st[1].note = 'sobra 1';
    expect(needsRestock(st).map((i) => i.id)).toEqual(['co2', 'bib']);
    expect(orderText(st)).toContain('CO₂');
    st[0].ordered = true;
    expect(orderText(st)).not.toContain('CO₂');
  });
  it('fluxo de portaria avança estágio a estágio e registra', () => {
    let d = setLens(undefined, 'Sala 2', true, 'Nelson');
    expect(d.lens['Sala 2'].on).toBe(true);
    let st = stageOf(d, 's1');
    const seq = [] as string[];
    for (let n = NEXT_ACTION[st]; n; n = NEXT_ACTION[st]) { d = setStage(d, 's1', 'Sala 2 19:00', n.to, 'Nelson'); st = stageOf(d, 's1'); seq.push(st); }
    expect(seq).toEqual(['entrada', 'sessao', 'saida', 'vazia']);
    expect(d.log.length).toBe(5);
  });
});

describe('vouchers 1 ou 2 e combos', () => {
  const W = (date: string, vouchers?: 1 | 2): WatchEntry => ({ id: date + vouchers, date, title: 'X', kind: 'voucher', vouchers });
  it('conta os vouchers usados, 2 numa sessão só', () => {
    const cfg = { perMonth: 2, weeklyDow: 3, weeklyOverrides: {}, alertDays: 7 };
    expect(voucherStatus([W('2026-11-19', 2)], cfg, '2026-11-20').remaining).toBe(0);
    expect(voucherStatus([W('2026-11-19')], cfg, '2026-11-20').remaining).toBe(1);
    expect(defaultVouchers('acompanhante')).toBe(2);
    expect(defaultVouchers('presente')).toBe(1);
  });
  it('filme → horários', () => {
    const S = (id: string, time: string, movie: string): Session => ({ id, date: '2026-11-20', time, movie, room: 'Sala 3', capacity: 187, sold: 0, durationMin: 100 });
    const l = [S('a', '21:00', 'B'), S('b', '14:00', 'B'), S('c', '16:00', 'A')];
    expect(moviesOfDay(l, '2026-11-20')).toEqual(['A', 'B']);
    expect(sessionsOfMovie(l, '2026-11-20', 'B').map((x) => x.time)).toEqual(['14:00', '21:00']);
  });
});

import { findByLogin, hashPin, loginKey } from '../src/domain/auth';
import { pbkdf2Sha256 } from '../src/domain/pbkdf2';

describe('login por usuário e PIN', () => {
  it('cálculo em JS dá o mesmo hash do crypto do navegador (login em http/IP da rede)', async () => {
    const salt = btoa(String.fromCharCode(...Array.from({ length: 16 }, (_, i) => i * 7 + 3)));
    const a = await hashPin('482915', salt);
    const b = await hashPin('482915', salt, true);
    expect(b).toBe(a);
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('0000'), 'PBKDF2', false, ['deriveBits']);
    const ref = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(16), iterations: 1000 }, key, 256));
    expect(Array.from(pbkdf2Sha256(new TextEncoder().encode('0000'), new Uint8Array(16), 1000))).toEqual(Array.from(ref));
  });
  it('seeds reais validam pelo cálculo em JS', async () => {
    // PIN desconhecido: só confere que o hash do JS tem o mesmo formato e muda com o PIN
    const s = SEED_USERS[0];
    const h = await hashPin('111222', s.salt, true);
    expect(h).not.toBe(s.hash);
    expect(h).toHaveLength(s.hash.length);
  });
  it('acha o usuário por id, nome completo ou primeiro nome único', () => {
    const mk = (id: string, name: string, role: Role) => ({ id, name, role, salt: '', hash: '' }) as Profile;
    const p = [mk('danih', 'Daniel', 'admin'), mk('ana-carolina', 'Ana Carolina', 'gerente'), mk('ana', 'Ana', 'equipe'), mk('barbara', 'Bárbara', 'equipe'), mk('eduarda-viana', 'Eduarda Viana', 'subop')];
    expect(loginKey('Ana  Carolina')).toBe('anacarolina');
    expect(findByLogin(p, 'danih')?.role).toBe('admin');
    expect(findByLogin(p, 'DANIEL')?.id).toBe('danih');
    expect(findByLogin(p, 'Ana Carolina')?.role).toBe('gerente');
    expect(findByLogin(p, 'ana.carolina')?.role).toBe('gerente');
    expect(findByLogin(p, 'ana')?.role).toBe('equipe'); // a Ana, não a gerente
    expect(findByLogin(p, 'BÁRBARA')?.name).toBe('Bárbara');
    expect(findByLogin(p, 'eduarda')?.role).toBe('subop');
    expect(findByLogin(p, 'fulano')).toBeUndefined();
  });
});
