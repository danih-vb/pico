import { addDays, weekStart } from './dates';
import type { ISODate } from './dates';
import type { Session } from './types';

/** Gente esperada = ingressos vendidos; sessão sem vendidos usa a ocupação média das que têm (ou 30%). */
export interface Flow {
  people: number;
  /** quantas sessões entraram por estimativa */
  estimatedSessions: number;
  sessions: number;
}

const BANDS = [
  { id: 'manha', label: 'Até 14h', from: 0, to: 14 },
  { id: 'tarde', label: '14h–18h', from: 14, to: 18 },
  { id: 'noite', label: '18h–21h', from: 18, to: 21 },
  { id: 'madrugada', label: 'Depois das 21h', from: 21, to: 30 },
] as const;
export const BAND_LABELS = BANDS.map((b) => b.label);

export function fillRate(sessions: Session[]): number {
  const known = sessions.filter((s) => s.sold != null && s.capacity > 0);
  const cap = known.reduce((a, s) => a + s.capacity - (s.blocked ?? 0), 0);
  return cap > 0 ? known.reduce((a, s) => a + (s.sold ?? 0), 0) / cap : 0.3;
}

export function peopleOf(s: Session, rate: number): { n: number; est: boolean } {
  if (s.sold != null) return { n: s.sold, est: false };
  return { n: Math.round(Math.max(0, s.capacity - (s.blocked ?? 0)) * rate), est: true };
}

export const hourOf = (t: string) => Number(t.slice(0, 2));

export function flowOf(sessions: Session[], rate = fillRate(sessions)): Flow {
  let people = 0, est = 0;
  for (const s of sessions) { const p = peopleOf(s, rate); people += p.n; if (p.est) est++; }
  return { people, estimatedSessions: est, sessions: sessions.length };
}

export interface PanoramaDay { date: ISODate; flow: Flow; bands: number[]; byHour: Record<number, number> }

export function panorama(sessions: Session[], from: ISODate, to: ISODate) {
  const rate = fillRate(sessions.filter((s) => s.date >= from && s.date <= to));
  const days: PanoramaDay[] = [];
  const byHourTotal: Record<number, number> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const ss = sessions.filter((s) => s.date === d);
    const bands = BANDS.map(() => 0);
    const byHour: Record<number, number> = {};
    for (const s of ss) {
      const h = hourOf(s.time);
      const n = peopleOf(s, rate).n;
      byHour[h] = (byHour[h] ?? 0) + n;
      byHourTotal[h] = (byHourTotal[h] ?? 0) + n;
      const bi = BANDS.findIndex((b) => h >= b.from && h < b.to);
      bands[bi < 0 ? 3 : bi] += n;
    }
    days.push({ date: d, flow: flowOf(ss, rate), bands, byHour });
  }
  const total = days.reduce((a, x) => a + x.flow.people, 0);
  const withSessions = days.filter((x) => x.flow.sessions > 0);
  const avg = withSessions.length ? total / withSessions.length : 0;
  const busiest = withSessions.length ? withSessions.reduce((a, b) => (b.flow.people > a.flow.people ? b : a)) : null;
  const bandTotals = BANDS.map((_, i) => days.reduce((a, x) => a + x.bands[i], 0));
  return { days, total, avg, busiest, bandTotals, byHourTotal, estimated: days.reduce((a, x) => a + x.flow.estimatedSessions, 0), rate };
}

export const weekOf = (d: ISODate) => { const from = weekStart(d); return { from, to: addDays(from, 6) }; };

/** Checklist de reabastecimento. `heavy` = dia pesado (acima de 120% da média) pede reforço. */
export interface RestockItem { id: string; label: string; hint: string; when: 'abrir' | 'meio' | 'fechar' }
export const RESTOCK_ITEMS: RestockItem[] = [
  { id: 'co2', label: 'CO₂ da máquina de refri', hint: 'Veja o manômetro; troque o cilindro antes de zerar.', when: 'abrir' },
  { id: 'xarope', label: 'Refis de xarope (BIB)', hint: 'Confira cada sabor; tenha um reserva ao lado.', when: 'abrir' },
  { id: 'gelo', label: 'Gelo e copos', hint: 'Dia cheio gasta mais copos e tampas.', when: 'abrir' },
  { id: 'geladeira', label: 'Geladeiras (águas, sucos, energéticos)', hint: 'Reponha de trás para frente (o mais antigo na frente).', when: 'abrir' },
  { id: 'snacks', label: 'Snacks e doces (balas, chocolates)', hint: 'Complete as prateleiras antes da primeira sessão.', when: 'abrir' },
  { id: 'embalagens', label: 'Embalagens de pipoca e canudos', hint: 'Baldes, copos de pipoca, guardanapos.', when: 'abrir' },
  { id: 'meio', label: 'Reposição do meio do dia', hint: 'Passe de novo nas geladeiras e no gelo entre as sessões.', when: 'meio' },
  { id: 'fechar', label: 'Anotar o que faltou para amanhã', hint: 'Lista rápida para a gerência/estoque.', when: 'fechar' },
];
