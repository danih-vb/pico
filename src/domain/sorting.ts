import type { Movie, Session } from './types';

export type SessionSort = 'hora' | 'hora-desc' | 'filme' | 'sala' | 'vendidos' | 'estresse';
export type MovieSort = 'horario' | 'az' | 'za' | 'faixa' | 'faixa-desc' | 'hype';

export const SESSION_SORT_LABEL: Record<SessionSort, string> = {
  hora: 'Horário ↑ (cedo → tarde)', 'hora-desc': 'Horário ↓ (tarde → cedo)', filme: 'Filme A–Z', sala: 'Sala', vendidos: 'Mais vendidos', estresse: 'Mais estressantes',
};
export const MOVIE_SORT_LABEL: Record<MovieSort, string> = {
  horario: 'Primeiro horário', az: 'A–Z', za: 'Z–A', faixa: 'Faixa etária ↑ (L → 18)', 'faixa-desc': 'Faixa etária ↓ (18 → L)', hype: 'Expectativa de público',
};

/** Classificação indicativa → número (L = 0). Desconhecida vai para o fim. */
export function ratingNum(r: string | undefined): number {
  if (!r) return 99;
  const t = r.trim().toUpperCase();
  if (t === 'L' || t === 'LIVRE') return 0;
  const n = parseInt(t.replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : 99;
}

const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });

export interface SessionFilter { movie?: string; room?: string; version?: string }

export function filterSessions<T extends Session>(list: T[], f: SessionFilter): T[] {
  return list.filter((s) => (!f.movie || s.movie === f.movie) && (!f.room || s.room === f.room) && (!f.version || (s.version ?? '') === f.version));
}

export function sortSessions<T extends Session>(list: T[], by: SessionSort, scoreOf: (s: T) => number = () => 0): T[] {
  const out = [...list];
  const time = (a: T, b: T) => a.time.localeCompare(b.time) || byText(a.movie, b.movie);
  switch (by) {
    case 'hora': return out.sort(time);
    case 'hora-desc': return out.sort((a, b) => time(b, a));
    case 'filme': return out.sort((a, b) => byText(a.movie, b.movie) || a.time.localeCompare(b.time));
    case 'sala': return out.sort((a, b) => byText(a.room, b.room) || a.time.localeCompare(b.time));
    case 'vendidos': return out.sort((a, b) => (b.sold ?? -1) - (a.sold ?? -1) || time(a, b));
    case 'estresse': return out.sort((a, b) => scoreOf(b) - scoreOf(a) || time(a, b));
  }
}

export function sortMovies(list: Movie[], by: MovieSort, sessions: Session[] = []): Movie[] {
  const first = new Map<string, string>();
  for (const s of sessions) {
    const cur = first.get(s.movie);
    if (cur === undefined || s.time < cur) first.set(s.movie, s.time);
  }
  const out = [...list];
  switch (by) {
    case 'az': return out.sort((a, b) => byText(a.title, b.title));
    case 'za': return out.sort((a, b) => byText(b.title, a.title));
    case 'faixa': return out.sort((a, b) => ratingNum(a.rating) - ratingNum(b.rating) || byText(a.title, b.title));
    case 'faixa-desc': return out.sort((a, b) => ratingNum(b.rating) - ratingNum(a.rating) || byText(a.title, b.title));
    case 'hype': return out.sort((a, b) => b.hype - a.hype || byText(a.title, b.title));
    case 'horario': return out.sort((a, b) => (first.get(a.title) ?? '99:99').localeCompare(first.get(b.title) ?? '99:99') || byText(a.title, b.title));
  }
}
