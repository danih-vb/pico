// Fonte principal: Velox Tickets, o sistema de venda embutido no site do Moviecom.
// Endereço descoberto com `npm run explore`: devolve, para um dia, os filmes em cartaz com sala, versão,
// etiquetas (3D, Infinity Vision, poltrona numerada) e horários, incluindo "Últimos lugares" e "Esgotada".
// É a mesma consulta que a página faz ao escolher a data; aqui só lemos (nunca entramos no fluxo de compra).
// Não traz assentos vendidos, só os sinais "últimos lugares" e "esgotada".
import { slug } from '../lib/titles.mjs';

const pad = (n) => String(n).padStart(2, '0');
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** "Moviecom Araraquara - Sala 02" → "Sala 2" (igual ao preset de salas do app). */
export function roomName(raw) {
  const m = /sala\s*0*(\d+)/i.exec(raw ?? '');
  return m ? `Sala ${Number(m[1])}` : (raw ?? '—').trim();
}

const VERSION = /^(dublado|legendado|nacional)$/i;

/** A resposta vem como JSON dentro de uma string (dupla codificação). */
export function parseVelox(text, date) {
  let data = JSON.parse(text);
  if (typeof data === 'string') data = JSON.parse(data);
  if (!Array.isArray(data)) throw new Error('resposta da Velox em formato inesperado');
  const movies = new Map();
  const sessions = [];
  for (const item of data) {
    const ev = item.event ?? {};
    const title = (ev.eventTitle ?? '').trim();
    if (!title) continue;
    if (!movies.has(title)) {
      movies.set(title, {
        title,
        genre: ev.genre ?? '',
        rating: ev.typeRating ? String(ev.typeRating) : undefined,
        durationMin: ev.duration || undefined,
        releaseDate: ev.releaseDate ? String(ev.releaseDate).slice(0, 10) : undefined,
        grade: ev.gradeAverage || undefined,
        gradeCount: ev.gradeCount || undefined,
        distributor: ev.distributor || undefined,
      });
    }
    for (const room of item.rooms ?? []) {
      const filters = (room.filters ?? []).map((f) => f.fCapt).filter(Boolean);
      const version = filters.find((c) => VERSION.test(c));
      const baseTags = filters.filter((c) => !VERSION.test(c));
      for (const sc of room.schedules ?? []) {
        if (!sc.startTime || sc.disable) continue;
        const tags = [...baseTags];
        if (sc.isLastSeats) tags.push('Últimos lugares');
        if (sc.isSoldOut) tags.push('Esgotada');
        sessions.push({
          vsid: String(sc.url ?? '').split('/').filter(Boolean).pop() || undefined,
          id: `${date}-${sc.startTime}-${slug(title)}`,
          date,
          time: sc.startTime,
          movie: title,
          room: roomName(room.roomName),
          capacity: 0,
          sold: null,
          durationMin: ev.duration || 120,
          version,
          tags,
          estimated: true,
        });
      }
    }
  }
  return { movies: [...movies.values()], sessions };
}

export async function collectVelox({ urlTemplate, http, days = 7, today }) {
  const all = { movies: new Map(), sessions: [] };
  const errors = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    try {
      const text = await http.text(urlTemplate.replace('{date}', date), { fixtureName: 'velox.json', headers: { accept: 'application/json, text/plain, */*', 'x-requested-with': 'XMLHttpRequest' } });
      const r = parseVelox(text, date);
      r.movies.forEach((m) => all.movies.set(m.title, { ...all.movies.get(m.title), ...m }));
      all.sessions.push(...r.sessions);
    } catch (e) {
      errors.push(`${date}: ${e.message}`);
      if (/robots/.test(e.message) || i === 0) break; // bloqueado ou fora do ar: não insiste
    }
  }
  if (all.sessions.length === 0) throw new Error(errors[0] ?? 'nenhuma sessão retornada');
  return { movies: [...all.movies.values()], sessions: all.sessions, errors };
}
