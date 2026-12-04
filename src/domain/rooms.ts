import { normTitle, sameTitle } from './titles';
import type { ISODate } from './dates';
import type { Room, Session } from './types';

/** Preset: 5 salas (Moviecom Jaraguá). Os lugares de cada uma você preenche uma vez só. */
/** Lugares fixos das salas já conferidas no mapa de poltronas do site. As outras vêm do coletor (siteRooms). */
export const FIXED_ROOM_SEATS: Record<string, number> = { 'Sala 2': 116, 'Sala 3': 187, 'Sala 4': 233 };

export const DEFAULT_ROOMS: Room[] = Array.from({ length: 5 }, (_, i) => ({ id: `r${i + 1}`, name: `Sala ${i + 1}`, capacity: FIXED_ROOM_SEATS[`Sala ${i + 1}`] ?? 0 }));

/** Todas as salas têm lugares informados? */
export const roomsConfigured = (rooms: Room[]) => rooms.length > 0 && rooms.every((r) => r.capacity > 0);

/** Coloca a sessão em uma sala (e traz os lugares dela, se já informados). */
export function assignRoom(s: Session, room: Room): Session {
  const known = room.capacity > 0;
  return { ...s, room: room.name, capacity: known ? room.capacity : s.capacity, estimated: known ? false : s.estimated };
}

/** Lugares vendáveis = lugares − bloqueados. */
export const sellableSeats = (s: Pick<Session, 'capacity' | 'blocked'>) => Math.max(0, s.capacity - (s.blocked ?? 0));

/** Assentos livres; null se ainda não dá para saber (sem lugares ou sem vendidos). */
export function freeSeats(s: Session): number | null {
  if (s.capacity <= 0 || s.sold === null) return null;
  return sellableSeats(s) - s.sold;
}

/** Passou da lotação? (vendidos + bloqueados > lugares) */
export const overbooked = (s: Session) => s.capacity > 0 && (s.sold ?? 0) + (s.blocked ?? 0) > s.capacity;

/** Sala mais provável para a sessão: a última usada para o mesmo filme (de preferência no mesmo dia). */
export function suggestRoom(sessions: Session[], rooms: Room[], s: Session): Room | null {
  const byName = new Map(rooms.map((r) => [r.name, r]));
  const same = sessions
    .filter((o) => o.id !== s.id && normTitle(o.movie) === normTitle(s.movie) && byName.has(o.room))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const pick = same.find((o) => o.date === s.date) ?? same.find((o) => o.date <= s.date) ?? same[0];
  return pick ? byName.get(pick.room)! : null;
}

/** Usa a mesma sala em todas as sessões do filme naquele dia. */
export function applyRoomToMovie(sessions: Session[], date: ISODate, movie: string, room: Room): Session[] {
  return sessions.map((x) => (x.date === date && sameTitle(x.movie, movie) ? assignRoom(x, room) : x));
}

/** Atualiza uma sala e propaga nome/lugares para as sessões de hoje em diante. */
export function updateRoomEverywhere(
  rooms: Room[],
  sessions: Session[],
  id: string,
  patch: Partial<Room>,
  today: ISODate,
): { rooms: Room[]; sessions: Session[] } {
  const old = rooms.find((r) => r.id === id);
  if (!old) return { rooms, sessions };
  const next = { ...old, ...patch };
  return {
    rooms: rooms.map((r) => (r.id === id ? next : r)),
    sessions: sessions.map((x) =>
      x.room === old.name && x.date >= today
        ? soldFromAvailable({ ...x, room: next.name, capacity: next.capacity > 0 ? next.capacity : x.capacity, estimated: next.capacity > 0 ? false : x.estimated })
        : x,
    ),
  };
}

/** Vendidos = lugares − bloqueados − disponíveis (lido do site). Sem lugares da sala, não dá para saber. */
export function soldFromAvailable(s: Session): Session {
  if (s.available === null || s.available === undefined || s.capacity <= 0) return s;
  return { ...s, sold: Math.max(0, Math.min(s.capacity, s.capacity - (s.blocked ?? 0) - s.available)) };
}

export interface CapacityHint {
  room: string;
  /** maior número de lugares disponíveis visto numa sessão dessa sala (≈ lotação total, se alguma sessão estava vazia) */
  seats: number;
  /** quantas sessões foram olhadas */
  n: number;
  /** veio do mapa de poltronas (lotação exata) */
  exact?: boolean;
}

/** Sugere os lugares de cada sala a partir do site: o maior "lugares disponíveis" observado. */
export function capacityHints(sessions: Session[], siteRooms: Record<string, number> = {}): CapacityHint[] {
  const m = new Map<string, CapacityHint>();
  for (const s of sessions) {
    if (s.available === null || s.available === undefined) continue;
    const h = m.get(s.room) ?? { room: s.room, seats: 0, n: 0 };
    h.seats = Math.max(h.seats, s.available);
    h.n += 1;
    m.set(s.room, h);
  }
  for (const [room, seats] of Object.entries(siteRooms)) m.set(room, { room, seats, n: m.get(room)?.n ?? 0, exact: true });
  return [...m.values()].sort((a, b) => a.room.localeCompare(b.room, 'pt-BR', { numeric: true }));
}
