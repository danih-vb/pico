// Valida e normaliza o que os adaptadores devolvem, para o app nunca receber lixo.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

export function normalizeSession(raw, warn = console.warn) {
  const s = {
    id: String(raw.id ?? `${raw.date}-${raw.time}-${raw.room}`),
    date: String(raw.date ?? ''),
    time: String(raw.time ?? ''),
    movie: String(raw.movie ?? '').trim(),
    room: String(raw.room ?? '').trim(),
    capacity: Number(raw.capacity),
    sold: raw.sold === null || raw.sold === undefined || raw.sold === '' ? null : Number(raw.sold),
    durationMin: Number(raw.durationMin ?? 120),
  };
  const problems = [];
  if (!DATE.test(s.date)) problems.push('date');
  if (!TIME.test(s.time)) problems.push('time');
  if (!s.movie) problems.push('movie');
  if (!Number.isFinite(s.capacity) || s.capacity <= 0) problems.push('capacity');
  if (s.sold !== null && (!Number.isFinite(s.sold) || s.sold < 0)) problems.push('sold');
  if (!Number.isFinite(s.durationMin) || s.durationMin < 30) s.durationMin = 120;
  if (problems.length) {
    warn(`Sessão descartada (${problems.join(', ')}):`, JSON.stringify(raw));
    return null;
  }
  if (s.sold !== null && s.sold > s.capacity) s.sold = s.capacity;
  return s;
}

export function normalizeMovie(raw) {
  const title = String(raw.title ?? '').trim();
  if (!title) return null;
  return {
    title,
    synopsis: String(raw.synopsis ?? ''),
    genres: Array.isArray(raw.genres) ? raw.genres.map(String) : String(raw.genres ?? '').split(',').map((g) => g.trim()).filter(Boolean),
    rating: String(raw.rating ?? 'L'),
    premiere: Boolean(raw.premiere),
    hype: Math.min(1, Math.max(0, Number(raw.hype ?? 0.3))),
  };
}
