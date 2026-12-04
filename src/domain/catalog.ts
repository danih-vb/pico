import { addDays, diffDays, timeToMin } from './dates';
import type { ISODate } from './dates';
import type { Movie, Session, PriceItem } from './types';
import { normTitle } from './titles';

/** Identidade de uma sessão independente do id (fontes diferentes geram ids diferentes). */
export const sessionKey = (s: Pick<Session, 'date' | 'time' | 'movie'>) => `${s.date}|${s.time}|${normTitle(s.movie)}`;

/**
 * Junta sessões novas (coletor/importação) às que você já tem, sem apagar o que você digitou:
 *  - "vendidos" e "bloqueados" nunca são apagados por um valor desconhecido;
 *  - sala/lugares que você confirmou (estimated=false) não são trocados por estimativa do coletor.
 */
export function mergeSessions(existing: Session[], incoming: Session[]): Session[] {
  const map = new Map(existing.map((s) => [sessionKey(s), s]));
  for (const inc of incoming) {
    const key = sessionKey(inc);
    const old = map.get(key);
    if (!old) {
      map.set(key, inc);
      continue;
    }
    const keepManual = old.estimated === false && inc.estimated === true;
    map.set(key, {
      ...inc,
      id: old.id,
      sold: inc.sold ?? old.sold,
      blocked: inc.blocked ?? old.blocked,
      tickets: inc.tickets ?? old.tickets,
      updatedAt: old.updatedAt,
      room: keepManual ? old.room : inc.room,
      capacity: keepManual ? old.capacity : inc.capacity,
      estimated: keepManual ? false : inc.estimated,
    });
  }
  return [...map.values()];
}

/** Junta filmes; o hype que você ajustou na mão não é sobrescrito. */
export function mergeMovies(existing: Movie[], incoming: Movie[]): Movie[] {
  const map = new Map(existing.map((m) => [normTitle(m.title), m]));
  for (const inc of incoming) {
    const key = normTitle(inc.title);
    const old = map.get(key);
    if (!old) {
      map.set(key, inc);
      continue;
    }
    map.set(key, {
      ...old,
      ...inc,
      synopsis: old.synopsisManual ? old.synopsis : inc.synopsis || old.synopsis,
      synopsisManual: old.synopsisManual,
      genres: inc.genres.length ? inc.genres : old.genres,
      hype: old.hypeManual ? old.hype : inc.hype,
      hypeManual: old.hypeManual,
    });
  }
  return [...map.values()];
}

/** Mantém só as sessões recentes (evita encher o armazenamento do navegador). */
export function pruneSessions(sessions: Session[], today: ISODate, keepDays = 60): Session[] {
  const limit = addDays(today, -keepDays);
  return sessions.filter((s) => diffDays(s.date, limit) >= 0);
}

/** Estreias (por data de lançamento) entre `from` e `from + days`. */
export function upcomingPremieres(movies: Movie[], from: ISODate, days = 7): Movie[] {
  return movies
    .filter((m) => m.releaseDate && diffDays(m.releaseDate, from) >= -2 && diffDays(m.releaseDate, from) <= days)
    .sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? ''));
}

export { timeToMin };

/** Junta os produtos do site com os seus: edições manuais ficam; os itens de exemplo (a preencher) saem. */
export function mergeProducts(current: PriceItem[], incoming: PriceItem[]): PriceItem[] {
  if (incoming.length === 0) return current;
  const mine = new Map(current.map((p) => [p.id, p]));
  const isPlaceholder = (p: PriceItem) => /^(b-pd-|b-refri|c-combo)/.test(p.id) && !p.manual;
  const kept = current.filter((p) => !isPlaceholder(p) && !(p.source === 'site' && !incoming.some((i) => i.id === p.id) && !p.manual));
  const keptIds = new Set(kept.map((p) => p.id));
  const out = kept.map((p) => {
    const inc = incoming.find((i) => i.id === p.id);
    return inc && !p.manual ? { ...inc } : p;
  });
  for (const inc of incoming) if (!keptIds.has(inc.id)) out.push(mine.get(inc.id)?.manual ? (mine.get(inc.id) as PriceItem) : { ...inc });
  return out;
}
