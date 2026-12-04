import { addDays, dow, endOfMonth, monthKey, startOfMonth } from './dates';
import type { ISODate } from './dates';
import { baseStatus, statusFor, swapDays } from './schedule';
import type { ScheduleConfig, SwapRequest, SwapStatus } from './types';

/**
 * Regras da escala 5x2 (Moviecom): 2 folgas por semana (segunda a domingo), pelo menos 1 domingo de folga no mês.
 * Folga pode ser comprada (você trabalha e recebe). Troca só vale com pedido e autorização.
 */
export const WEEKLY_OFFS = 2;
export const SUNDAYS_OFF_MIN = 1;

const isSunday = (d: ISODate) => dow(d) === 0;
const weekMonday = (d: ISODate) => addDays(d, -((dow(d) + 6) % 7));

/** Avisos da escala de um mês. Semana cortada pelo mês só avisa se passar de 2. */
export function checkMonth(offs: ISODate[], month: string): string[] {
  const first = `${month}-01`;
  const last = endOfMonth(first);
  const inMonth = offs.filter((d) => monthKey(d) === month);
  const warns: string[] = [];
  const seen = new Set<ISODate>();
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const mon = weekMonday(d);
    if (seen.has(mon)) continue;
    seen.add(mon);
    const sun = addDays(mon, 6);
    const count = inMonth.filter((x) => x >= mon && x <= sun).length;
    const full = mon >= first && sun <= last;
    const label = `${mon.slice(8)}/${mon.slice(5, 7)} a ${sun.slice(8)}/${sun.slice(5, 7)}`;
    if (count > WEEKLY_OFFS) warns.push(`Semana ${label}: ${count} folgas (o combinado são ${WEEKLY_OFFS}).`);
    else if (full && count < WEEKLY_OFFS) warns.push(`Semana ${label}: só ${count} folga(s); o combinado são ${WEEKLY_OFFS}.`);
  }
  if (inMonth.filter(isSunday).length < SUNDAYS_OFF_MIN) warns.push('Nenhum domingo de folga neste mês (o combinado é 1 por mês).');
  return warns;
}

/** Marca/desmarca uma folga na escala do mês (cria o mês a partir do que já aparece no calendário). */
export function toggleMonthOff(cfg: ScheduleConfig, date: ISODate): ScheduleConfig {
  const key = monthKey(date);
  const cur = cfg.monthly?.[key];
  let off: ISODate[];
  if (cur) off = cur.off;
  else {
    off = [];
    for (let d = startOfMonth(date); monthKey(d) === key; d = addDays(d, 1)) if (baseStatus(d, cfg) === 'off') off.push(d);
  }
  const next = off.includes(date) ? off.filter((d) => d !== date) : [...off, date].sort();
  return { ...cfg, configured: true, monthly: { ...(cfg.monthly ?? {}), [key]: { off: next, source: 'papel' } } };
}

export function setMonthOffs(cfg: ScheduleConfig, month: string, off: ISODate[], source: 'papel' | 'inferido'): ScheduleConfig {
  return { ...cfg, configured: true, monthly: { ...(cfg.monthly ?? {}), [month]: { off: [...off].sort(), source } } };
}

/* ---------- Folga comprada ---------- */
export function buyOff(cfg: ScheduleConfig, date: ISODate): ScheduleConfig {
  if (baseStatus(date, cfg) !== 'off' && cfg.overrides[date] !== 'off') return cfg; // só se for folga
  return { ...cfg, bought: [...new Set([...(cfg.bought ?? []), date])].sort() };
}
export const unbuyOff = (cfg: ScheduleConfig, date: ISODate): ScheduleConfig => ({ ...cfg, bought: (cfg.bought ?? []).filter((d) => d !== date) });
export const isBought = (cfg: ScheduleConfig, date: ISODate) => !!cfg.bought?.includes(date);

/* ---------- Troca com pedido e autorização ---------- */
export function requestSwap(cfg: ScheduleConfig, r: { id: string; today: ISODate; toWork: ISODate; toOff: ISODate; withWho?: string; reason?: string }): { cfg: ScheduleConfig; error?: string } {
  if (r.toWork === r.toOff) return { cfg, error: 'Escolha dois dias diferentes.' };
  if (statusFor(r.toWork, cfg) !== 'off') return { cfg, error: `${fmt(r.toWork)} não é folga: é o dia que você passaria a trabalhar.` };
  if (statusFor(r.toOff, cfg) !== 'work') return { cfg, error: `${fmt(r.toOff)} não é dia de trabalho: é o dia que viraria folga.` };
  if ((cfg.swaps ?? []).some((s) => s.status === 'pedida' && (s.toWork === r.toWork || s.toOff === r.toOff || s.toWork === r.toOff || s.toOff === r.toWork))) return { cfg, error: 'Já existe um pedido aberto para um desses dias.' };
  const req: SwapRequest = { id: r.id, createdAt: r.today, toWork: r.toWork, toOff: r.toOff, withWho: r.withWho?.trim() || undefined, reason: r.reason?.trim() || undefined, status: 'pedida' };
  return { cfg: { ...cfg, swaps: [...(cfg.swaps ?? []), req] } };
}

/** A troca só muda a escala quando autorizada; negar/cancelar não mexe em nada. */
export function decideSwap(cfg: ScheduleConfig, id: string, status: Exclude<SwapStatus, 'pedida'>, by: string, today: ISODate): ScheduleConfig {
  const req = (cfg.swaps ?? []).find((s) => s.id === id);
  if (!req || req.status !== 'pedida') return cfg;
  let next = cfg;
  if (status === 'autorizada') next = swapDays(cfg, req.toOff, req.toWork);
  return { ...next, swaps: (next.swaps ?? []).map((s) => (s.id === id ? { ...s, status, decidedAt: today, decidedBy: by || undefined } : s)) };
}

const fmt = (d: ISODate) => `${d.slice(8)}/${d.slice(5, 7)}`;
const wd = (d: ISODate) => ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][dow(d)];

/** Texto pronto para pedir a troca à gerência. */
export function swapMessage(r: SwapRequest, name = ''): string {
  return `Olá! ${name ? `Aqui é ${name}. ` : ''}Gostaria de solicitar uma troca de folga, com a sua autorização:\n• Minha folga do dia ${fmt(r.toWork)} (${wd(r.toWork)}) passa para o dia ${fmt(r.toOff)} (${wd(r.toOff)}); eu trabalho no dia ${fmt(r.toWork)}.\n${r.withWho ? `Troca combinada com: ${r.withWho}.\n` : ''}${r.reason ? `Motivo: ${r.reason}.\n` : ''}Posso confirmar o que for preciso. Obrigada!`;
}

export const swapNeedsApproval = true;
