import { WEEK_START_DOW, addDays, weekStart } from './dates';
import type { ISODate } from './dates';

/**
 * Ponto: batidas do dia (entrada, ida ao intervalo, volta, saída), comprovantes, justificativas, ajustes pedidos à
 * gerência e totais de horas por dia, semana, mês e período. As imagens ficam à parte (IndexedDB); aqui só o id.
 */
export type NoReceiptReason = 'sem_papel' | 'perdeu_papel' | 'esqueceu_pegar' | 'esqueceu_bater';

export const NO_RECEIPT_LABEL: Record<NoReceiptReason, string> = {
  sem_papel: 'Acabou o papel da impressora',
  perdeu_papel: 'Perdi o comprovante',
  esqueceu_pegar: 'Esqueci de pegar o comprovante',
  esqueceu_bater: 'Esqueci de bater o ponto',
};

export interface Punch {
  id: string;
  /** posição no dia: 0 entrada, 1 ida ao intervalo, 2 volta, 3 saída (permite lançar só as que existem) */
  slot?: 0 | 1 | 2 | 3;
  /** HH:MM; vazio quando esqueceu de bater e ainda não sabe a hora */
  time: string;
  imageId?: string;
  noReceipt?: NoReceiptReason;
  note?: string;
}

export type DayKind = 'trabalho' | 'folga' | 'falta';

export const FALTA_REASONS = ['Atestado médico', 'Consulta/exame', 'Motivo familiar', 'Trabalho/estudo (FATEC)', 'Transporte', 'Outro'] as const;

export interface Justification {
  reason: string;
  text?: string;
  imageId?: string;
}

export interface Adjustment {
  /** quando você pediu o ajuste à gerência */
  requestedAt?: ISODate;
  /** a gerência já ajustou */
  done?: boolean;
  doneAt?: ISODate;
}

export interface DayClock {
  punches: Punch[];
  /** só quando difere da escala (ex.: trabalhou na folga, faltou) */
  kind?: DayKind;
  justification?: Justification;
  adjust?: Adjustment;
}

export interface ClockConfig {
  /** carga diária em minutos (padrão 7h20 = 44h ÷ 6 dias; ajuste ao seu contrato) */
  dailyMin: number;
  /** intervalo padrão em minutos */
  breakMin: number;
  /** primeiro dia com registros (dias antes não geram pendência) */
  startDate?: ISODate;
}

export const defaultClockConfig = (): ClockConfig => ({ dailyMin: 440, breakMin: 60 });

export const PUNCH_LABELS = ['Entrada', 'Ida ao intervalo', 'Volta do intervalo', 'Saída'];

/* ---------- Horas ---------- */
export const toMin = (t: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h > 23 || mi > 59 ? null : h * 60 + mi;
};

export function fmtDur(min: number): string {
  const sign = min < 0 ? '-' : '';
  const a = Math.abs(Math.round(min));
  return `${sign}${Math.floor(a / 60)}h${String(a % 60).padStart(2, '0')}`;
}

/** Horários preenchidos, em ordem; vira o dia se uma batida for menor que a anterior (turno que passa da meia-noite). */
export function sortedTimes(punches: Punch[]): number[] {
  const out: number[] = [];
  for (const p of punches) {
    const m = toMin(p.time);
    if (m === null) continue;
    out.push(m);
  }
  const sorted = [...out].sort((a, b) => a - b);
  return sorted;
}

/** Garante as 4 posições do dia. Registros antigos (sem posição) são distribuídos em ordem de horário. */
export function normalizeSlots(punches: Punch[]): Punch[] {
  const slots: (Punch | undefined)[] = [undefined, undefined, undefined, undefined];
  if (punches.some((p) => p.slot !== undefined)) {
    for (const p of punches) if (p.slot !== undefined && !slots[p.slot]) slots[p.slot] = p;
  } else {
    const ordered = [...punches].sort((a, b) => (toMin(a.time) ?? 9999) - (toMin(b.time) ?? 9999));
    ordered.slice(0, 4).forEach((p, i) => { slots[i] = p; });
  }
  return slots.map((p, i) => ({ id: `s${i}`, time: '', ...p, slot: i as 0 | 1 | 2 | 3 }));
}

/** Minutos trabalhados: entrada→ida e volta→saída. Trecho com batida faltando não conta (total parcial). */
export function workedMinutes(punches: Punch[]): number {
  if (!punches.some((p) => p.slot !== undefined)) {
    // registros antigos: pares em ordem de horário (batida sobrando no fim não conta)
    const t = sortedTimes(punches);
    let total = 0;
    for (let i = 0; i + 1 < t.length; i += 2) total += t[i + 1] - t[i];
    return total;
  }
  const t = normalizeSlots(punches).map((p) => toMin(p.time));
  const seg = (a: number | null, b: number | null) => (a !== null && b !== null && b > a ? b - a : 0);
  return seg(t[0], t[1]) + seg(t[2], t[3]);
}

/** Nomes das batidas que faltam. */
export function missingPunches(punches: Punch[]): string[] {
  return normalizeSlots(punches).filter((p) => toMin(p.time) === null).map((p) => PUNCH_LABELS[p.slot!]);
}

/* ---------- Análise do dia ---------- */
export type DayStatus = 'ok' | 'incompleto' | 'sem_registro' | 'folga' | 'folga_trabalhada' | 'folga_comprada' | 'falta_justificada' | 'falta' | 'futuro' | 'em_andamento' | 'antes';

export interface DayAnalysis {
  date: ISODate;
  kind: DayKind;
  status: DayStatus;
  workedMin: number;
  targetMin: number;
  balanceMin: number;
  /** quantas das 4 batidas têm horário */
  filled: number;
  alerts: string[];
}

export function analyzeDay(date: ISODate, dc: DayClock | undefined, scheduled: 'work' | 'off', cfg: ClockConfig, today: ISODate, bought = false): DayAnalysis {
  const kind: DayKind = dc?.kind ?? (scheduled === 'off' ? 'folga' : 'trabalho');
  const punches = dc?.punches ?? [];
  const filled = punches.filter((p) => toMin(p.time) !== null).length;
  const worked = workedMinutes(punches);
  const alerts: string[] = [];
  const base = { date, kind, workedMin: worked, filled, alerts };
  if (cfg.startDate && date < cfg.startDate) return { ...base, alerts: [], status: 'antes', targetMin: 0, balanceMin: 0 };

  // pendência de ajuste: esqueceu de bater e a gerência ainda não ajustou
  const forgot = punches.filter((p) => p.noReceipt === 'esqueceu_bater');
  if (forgot.length && !dc?.adjust?.done) alerts.push(`Esqueceu de bater o ponto (${forgot.length}x): ${dc?.adjust?.requestedAt ? 'aguardando a gerência ajustar' : 'peça o ajuste à gerência'}.`);

  // folga comprada: você trabalha na folga e recebe; tudo conta como extra
  if (bought) {
    if (date > today || (date === today && filled < 4)) return { ...base, status: date > today ? 'futuro' : 'em_andamento', targetMin: 0, balanceMin: 0 };
    if (filled === 0) alerts.push('Folga comprada sem batidas: lance os horários ou justifique.');
    else if (filled < 4) alerts.push(`Folga comprada com batidas faltando (${missingPunches(punches).join(', ')}). Peça o ajuste à gerência.`);
    return { ...base, status: 'folga_comprada', targetMin: 0, balanceMin: worked };
  }
  if (kind === 'folga') {
    if (filled === 0) return { ...base, status: 'folga', targetMin: 0, balanceMin: 0 };
    return { ...base, status: 'folga_trabalhada', targetMin: 0, balanceMin: worked };
  }
  if (kind === 'falta') {
    if (dc?.justification?.reason) return { ...base, status: 'falta_justificada', targetMin: 0, balanceMin: 0 };
    alerts.push('Falta sem justificativa: informe o motivo e anexe o documento.');
    return { ...base, status: 'falta', targetMin: cfg.dailyMin, balanceMin: -cfg.dailyMin };
  }
  // dia de trabalho
  if (date > today) return { ...base, status: 'futuro', targetMin: 0, balanceMin: 0 };
  if (date === today && filled < 4) return { ...base, status: 'em_andamento', targetMin: 0, balanceMin: 0 };
  if (filled === 0) {
    alerts.push('Nenhuma batida registrada neste dia de trabalho: lance os horários, justifique ou peça ajuste.');
    return { ...base, status: 'sem_registro', targetMin: 0, balanceMin: 0 }; // pendente: não entra no saldo até resolver
  }
  if (filled < 4) {
    alerts.push(`Faltam ${4 - filled} de 4 batidas (${missingPunches(punches).join(', ')}). Peça o ajuste à gerência: o total do dia está parcial.`);
    return { ...base, status: 'incompleto', targetMin: 0, balanceMin: 0 }; // parcial: não entra no saldo até a gerência ajustar
  }
  return { ...base, status: 'ok', targetMin: cfg.dailyMin, balanceMin: worked - cfg.dailyMin };
}

/* ---------- Períodos ---------- */
export interface PeriodTotals {
  from: ISODate;
  to: ISODate;
  days: DayAnalysis[];
  workedMin: number;
  targetMin: number;
  balanceMin: number;
  daysWorked: number;
  folgas: number;
  faltas: number;
  faltasJustificadas: number;
  incompletos: number;
  alerts: { date: ISODate; text: string }[];
}

export function periodTotals(clock: Record<ISODate, DayClock>, from: ISODate, to: ISODate, scheduledOf: (d: ISODate) => 'work' | 'off', cfg: ClockConfig, today: ISODate, boughtOf: (d: ISODate) => boolean = () => false): PeriodTotals {
  const days: DayAnalysis[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(analyzeDay(d, clock[d], boughtOf(d) ? 'off' : scheduledOf(d), cfg, today, boughtOf(d)));
  const sum = (f: (x: DayAnalysis) => number) => days.reduce((a, x) => a + f(x), 0);
  return {
    from,
    to,
    days,
    workedMin: sum((x) => x.workedMin),
    targetMin: sum((x) => x.targetMin),
    balanceMin: sum((x) => x.balanceMin),
    daysWorked: days.filter((x) => x.workedMin > 0).length,
    folgas: days.filter((x) => x.status === 'folga').length,
    faltas: days.filter((x) => x.status === 'falta').length,
    faltasJustificadas: days.filter((x) => x.status === 'falta_justificada').length,
    incompletos: days.filter((x) => x.status === 'incompleto' || x.status === 'sem_registro').length,
    alerts: days.flatMap((x) => x.alerts.map((text) => ({ date: x.date, text }))),
  };
}

/** Semana do cinema (quinta a quarta) que contém `date`. */
export function cinemaWeek(date: ISODate): { from: ISODate; to: ISODate } {
  const from = weekStart(date, WEEK_START_DOW);
  return { from, to: addDays(from, 6) };
}

export function monthRange(date: ISODate): { from: ISODate; to: ISODate } {
  const from = `${date.slice(0, 7)}-01`;
  const next = new Date(`${from}T12:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  next.setUTCDate(0);
  return { from, to: next.toISOString().slice(0, 10) };
}

/** Pendências abertas nos últimos `lookback` dias (para o aviso no topo e em Hoje). */
export function openAlerts(clock: Record<ISODate, DayClock>, scheduledOf: (d: ISODate) => 'work' | 'off', cfg: ClockConfig, today: ISODate, lookback = 45, boughtOf: (d: ISODate) => boolean = () => false) {
  return periodTotals(clock, addDays(today, -lookback), today, scheduledOf, cfg, today, boughtOf).alerts.filter((a) => !/^Nenhuma batida/.test(a.text) || a.date < today);
}

/** Texto pronto para pedir o ajuste à gerência. */
export function adjustMessage(date: ISODate, dc: DayClock | undefined, name = ''): string {
  const labels = PUNCH_LABELS;
  const punches = [...(dc?.punches ?? [])].sort((a, b) => (toMin(a.time) ?? 9999) - (toMin(b.time) ?? 9999));
  const lines = labels.map((l, i) => `${l}: ${punches[i] && punches[i].time ? punches[i].time : '— (não registrou)'}`);
  const why = (dc?.punches ?? []).filter((p) => p.noReceipt).map((p) => NO_RECEIPT_LABEL[p.noReceipt as NoReceiptReason].toLowerCase());
  const [y, m, d] = date.split('-');
  return `Olá! ${name ? `Aqui é ${name}. ` : ''}Preciso pedir o ajuste do ponto do dia ${d}/${m}/${y}.\\n${lines.join('\\n')}\\n${why.length ? `Motivo: ${[...new Set(why)].join('; ')}.` : ''}\\nPosso trazer o que for preciso. Obrigada!`.replace(/\\n/g, '\n');
}
