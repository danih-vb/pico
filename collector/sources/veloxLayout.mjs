// Mapa de poltronas de uma sessão na Velox ("somente para consulta"): lotação da sala e situação de cada lugar.
// O HTML traz `seats: [...]` com {id, pos, kind, status}. Só leitura.

/** Extrai o array JSON que vem depois de `seats:` (contando colchetes, respeitando strings). */
function extractArray(html, key) {
  const k = html.indexOf(`${key}:`);
  if (k < 0) return null;
  const start = html.indexOf('[', k);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return JSON.parse(html.slice(start, i + 1));
  }
  return null;
}

export function parseLayout(html) {
  const seats = extractArray(html, 'seats');
  if (!Array.isArray(seats) || seats.length === 0) throw new Error('mapa de poltronas não encontrado (o layout do site pode ter mudado)');
  const by = {};
  for (const s of seats) by[s.status] = (by[s.status] ?? 0) + 1;
  const kinds = seats.filter((s) => s.kind).length;
  return {
    capacity: seats.length,
    free: by.VAGO ?? 0,
    sold: by.OCUPADO ?? 0,
    blocked: (by.BLOQUEADO ?? 0) + (by.ESPACOSEG ?? 0) + (by.OUTROSETOR ?? 0),
    special: kinds, // cadeirante/obeso (continuam à venda; só marcados)
    rows: Math.max(...seats.map((s) => s.pos?.[0] ?? 0)),
    cols: Math.max(...seats.map((s) => s.pos?.[1] ?? 0)),
  };
}

/**
 * Lê o mapa das sessões dos próximos `days` dias e preenche capacity/sold/blocked (valores exatos do site).
 * Devolve também a lotação de cada sala (a maior vista). Para após 3 falhas seguidas ou bloqueio do robots.txt.
 */
export async function collectLayouts({ sessions, http, urlTemplate, days = 3, today, limit = 250 }) {
  const lastDate = new Date(`${today}T12:00:00Z`);
  lastDate.setUTCDate(lastDate.getUTCDate() + days);
  const end = lastDate.toISOString().slice(0, 10);
  const targets = sessions.filter((s) => s.vsid && s.date >= today && s.date < end).slice(0, limit);
  const rooms = new Map();
  let ok = 0;
  let streak = 0;
  const errors = [];
  for (const s of targets) {
    try {
      const html = await http.text(urlTemplate.replace('{id}', s.vsid), { fixtureName: 'velox-layout.html', headers: { 'x-requested-with': 'XMLHttpRequest' } });
      const l = parseLayout(html);
      s.capacity = l.capacity;
      s.sold = l.sold;
      s.blocked = l.blocked;
      s.available = l.free;
      s.estimated = false;
      const prev = rooms.get(s.room);
      if (!prev) rooms.set(s.room, { name: s.room, capacity: l.capacity, blocked: l.blocked, rows: l.rows, cols: l.cols });
      else rooms.set(s.room, { ...prev, capacity: Math.max(prev.capacity, l.capacity), blocked: Math.min(prev.blocked, l.blocked) });
      ok++;
      streak = 0;
    } catch (e) {
      errors.push(`${s.date} ${s.time}: ${e.message}`);
      if (/robots/.test(e.message) || ++streak >= 3) break;
    }
  }
  if (targets.length > 0 && ok === 0) throw new Error(errors[0] ?? 'nenhum mapa lido');
  return { ok, total: targets.length, rooms: [...rooms.values()], errors };
}

/**
 * Estende o que o mapa mostrou para as sessões que ele não cobriu (dias mais distantes):
 * lotação e bloqueados vêm da sala; com "lugares livres" (passo `detalhes`) os vendidos saem da conta
 * lugares − bloqueados − livres. Sessões já lidas pelo mapa não mudam.
 */
export function applyRoomLayouts(sessions, rooms) {
  const byName = new Map(rooms.map((r) => [r.name, r]));
  let filled = 0;
  for (const s of sessions) {
    const r = byName.get(s.room);
    if (!r || (s.capacity > 0 && s.estimated === false)) continue;
    s.capacity = r.capacity;
    s.blocked = r.blocked;
    s.estimated = false;
    if (s.available !== undefined && s.available !== null) s.sold = Math.max(0, Math.min(r.capacity, r.capacity - r.blocked - s.available));
    filled++;
  }
  return filled;
}
