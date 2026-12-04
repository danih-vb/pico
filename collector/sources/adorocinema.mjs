// Fonte: programação pública do cinema no AdoroCinema (horários por data e versão).
// Não traz sala, lotação nem vendas. O parser percorre o HTML em ordem de documento
// (título do filme → data/versão → horários), então não depende de nomes de classes CSS.
import * as cheerio from 'cheerio';
import { slug } from '../lib/titles.mjs';

const MONTHS = { janeiro: 1, fevereiro: 2, março: 3, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
const VERSION = /^(dublado|legendado|vers[aã]o original(?:\/legendado)?)$/i;
const pad = (n) => String(n).padStart(2, '0');

export function parseAdoroCinema(html) {
  const $ = cheerio.load(html);
  const sessions = [];
  const films = [];
  const seen = new Set();
  let film = '';
  let date = '';
  let version = '';

  $('body *').each((_, el) => {
    const $el = $(el);
    const own = $el
      .contents()
      .filter((__, n) => n.type === 'text')
      .text()
      .replace(/\s+/g, ' ')
      .trim();

    if (el.name === 'a' && /\/filmes\/filme-\d+/.test($el.attr('href') ?? '')) {
      const t = $el.text().replace(/\s+/g, ' ').trim();
      if (t && !/^(comprar|trailer|ver)/i.test(t)) {
        film = t;
        version = '';
        if (!films.includes(t)) films.push(t);
      }
      return;
    }
    if (!own) return;

    const d = own.match(/(\d{1,2}) de ([a-zçã]+) de (\d{4})/i);
    if (d && MONTHS[d[2].toLowerCase()]) {
      date = `${d[3]}-${pad(MONTHS[d[2].toLowerCase()])}-${pad(d[1])}`;
      const v = own.split('-').slice(1).join('-').trim();
      version = VERSION.test(v) ? v : '';
      return;
    }
    if (VERSION.test(own)) {
      version = own;
      return;
    }
    const t = own.match(/^(\d{1,2}):(\d{2})$/);
    if (t && film && date) {
      const time = `${pad(t[1])}:${t[2]}`;
      const key = `${date}|${time}|${film}|${version}`;
      if (seen.has(key)) return; // o site repete cada horário (mobile/desktop)
      seen.add(key);
      sessions.push({ date, time, movie: film, version });
    }
  });
  return { sessions, films };
}

/** Converte para o formato do app. Sala e lotação ficam "desconhecidas" (0) até você lançar no app. */
export function toAppSessions(parsed, { defaultCapacity = 0, defaultRoom = '—', durationByTitle = {} } = {}) {
  return parsed.sessions.map((s) => ({
    id: `${s.date}-${s.time}-${slug(s.movie)}`,
    date: s.date,
    time: s.time,
    movie: s.movie,
    room: defaultRoom,
    capacity: defaultCapacity,
    sold: null,
    durationMin: durationByTitle[s.movie] ?? 120,
    version: s.version || undefined,
    estimated: true,
  }));
}

export async function collectAdoroCinema({ url, http, dateUrlTemplate, days = 7, today }) {
  const pages = [];
  if (dateUrlTemplate) {
    for (let i = 0; i < days; i++) {
      const d = new Date(Date.parse(today) + i * 86_400_000).toISOString().slice(0, 10);
      pages.push({ url: dateUrlTemplate.replace('{url}', url).replace('{date}', d), fixture: 'adorocinema.html' });
    }
  } else {
    pages.push({ url, fixture: 'adorocinema.html' });
  }
  const all = { sessions: [], films: [], html: [] };
  const seen = new Set();
  for (const p of pages) {
    const html = await http.text(p.url, { fixtureName: p.fixture });
    all.html.push(html);
    const parsed = parseAdoroCinema(html);
    for (const s of parsed.sessions) {
      const k = `${s.date}|${s.time}|${s.movie}|${s.version}`;
      if (!seen.has(k)) {
        seen.add(k);
        all.sessions.push(s);
      }
    }
    parsed.films.forEach((f) => !all.films.includes(f) && all.films.push(f));
    if (!dateUrlTemplate) break;
  }
  if (all.sessions.length === 0) throw new Error('nenhuma sessão encontrada (o layout pode ter mudado — rode com --probe)');
  return all;
}
