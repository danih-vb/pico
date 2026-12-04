#!/usr/bin/env node
// Coletor automático. Roda FORA do app (Node 18+) e gera public/data/sessions.json.
//
//   npm run collect                         coleta tudo que estiver ativo em collector/config.json
//   npm run collect -- --near               só os próximos dias (rápido; use no dia a dia). Sem isso varre ~75 dias
//   npm run collect -- --probe              salva o HTML cru em collector/debug/ e mostra o que foi entendido
//   npm run collect -- --fixtures <pasta>   modo offline (testes): lê HTML de arquivos locais
//
// Chaves opcionais (variáveis de ambiente): TMDB_API_KEY | TMDB_TOKEN, YOUTUBE_API_KEY
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHttp } from './lib/http.mjs';
import { computeHype } from './lib/hype.mjs';
import { normTitle, sameTitle, uniqueTitles } from './lib/titles.mjs';
import { collectAdoroCinema, toAppSessions } from './sources/adorocinema.mjs';
import { collectMoviecom } from './sources/moviecom.mjs';
import { collectBomboniere } from './sources/bomboniere.mjs';
import { collectVelox } from './sources/velox.mjs';
import { collectDetails } from './sources/veloxDetail.mjs';
import { applyRoomLayouts, collectLayouts } from './sources/veloxLayout.mjs';
import { collectNews } from './sources/news.mjs';
import { collectTmdb } from './sources/tmdb.mjs';
import { collectYoutube } from './sources/youtube.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);

const today = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10); // data em Brasília (UTC-3)
const TODAY_ONLY = flag('--today'); // atualização rápida: só hoje (sessões, vendidos, mapa de lugares)
const OUT = resolve(root, opt('--out') ?? (TODAY_ONLY ? 'public/data/hoje.json' : 'public/data/sessions.json'));

async function step(name, enabled, fn, status) {
  if (!enabled) return null;
  try {
    const r = await fn();
    status[name] = { ok: true, ...(r.meta ?? {}) };
    console.log(`✔ ${name}${r.meta?.note ? ` — ${r.meta.note}` : ''}`);
    return r.value;
  } catch (e) {
    status[name] = { ok: false, error: e.message };
    console.warn(`✘ ${name}: ${e.message}`);
    return null;
  }
}

async function main() {
  const cfg = JSON.parse(await readFile(resolve(here, 'config.json'), 'utf8'));
  if (TODAY_ONLY) {
    Object.assign(cfg, { days: 1, scanDays: 1, detailDays: 1, layoutDays: 1 });
    for (const k of Object.keys(cfg.sources)) if (!['velox', 'details', 'layouts'].includes(k)) cfg.sources[k] = false;
  }
  const http = createHttp({ fixturesDir: opt('--fixtures') ? resolve(opt('--fixtures')) : null });
  const status = {};
  const probe = flag('--probe');
  const debugDir = resolve(here, 'debug');
  if (probe) await mkdir(debugDir, { recursive: true });

  // 0) Velox Tickets (sistema de venda do Moviecom): filmes, sala, versão, etiquetas e horários dos próximos dias
  const vx = await step('velox', cfg.sources.velox && cfg.cinema.veloxSessionsUrl, async () => {
    const r = await collectVelox({ urlTemplate: cfg.cinema.veloxSessionsUrl, http, days: flag('--near') ? cfg.days : (cfg.scanDays ?? cfg.days), today });
    const dates = [...new Set(r.sessions.map((x) => x.date))].sort();
    r.errors.forEach((e) => console.warn(`  velox: ${e}`));
    return { value: r, meta: { note: `${r.movies.length} filmes, ${r.sessions.length} sessões em ${dates.length} dia(s) com programação (${dates[0]}…${dates.at(-1)})` } };
  }, status);

  // 0b) Detalhe de cada sessão (preços por tipo de ingresso e lugares disponíveis) — próximos dias
  await step('detalhes', cfg.sources.details && vx && cfg.cinema.veloxDetailUrl, async () => {
    const r = await collectDetails({ sessions: vx.sessions, http, urlTemplate: cfg.cinema.veloxDetailUrl, days: cfg.detailDays ?? 7, today });
    r.errors.slice(0, 3).forEach((e) => console.warn(`  detalhes: ${e}`));
    return { value: r, meta: { note: `${r.ok}/${r.total} sessões com preço e lugares livres` } };
  }, status);

  // 0c) Mapa de poltronas (exato): lotação da sala, vendidos e bloqueados — próximos dias (vale por cima do passo anterior)
  const layouts = await step('mapa', cfg.sources.layouts && vx && cfg.cinema.veloxLayoutUrl, async () => {
    const r = await collectLayouts({ sessions: vx.sessions, http, urlTemplate: cfg.cinema.veloxLayoutUrl, days: cfg.layoutDays ?? 3, today });
    r.errors.slice(0, 3).forEach((e) => console.warn(`  mapa: ${e}`));
    const extra = applyRoomLayouts(vx.sessions, r.rooms);
    return { value: r, meta: { note: `${r.ok}/${r.total} sessões lidas; +${extra} completadas pela sala; salas: ${r.rooms.map((x) => `${x.name} ${x.capacity} (${x.blocked} bloq.)`).join(', ')}` } };
  }, status);

  const products = await step('bomboniere', cfg.sources.bomboniere && cfg.cinema.veloxBomboniereUrl, async () => {
    const r = await collectBomboniere({ url: cfg.cinema.veloxBomboniereUrl, http });
    return { value: r, meta: { note: `${r.length} produtos` } };
  }, status);

  // 1) Filmes em cartaz (site oficial) e 2) horários (AdoroCinema; reserva quando a Velox falha)
  const mc = await step('moviecom', cfg.sources.moviecom, async () => {
    const r = await collectMoviecom({ url: cfg.cinema.moviecomUrl, http });
    if (probe) await writeFile(resolve(debugDir, 'moviecom.html'), r.html);
    return { value: r.films, meta: { note: `${r.films.length} filmes em cartaz` } };
  }, status);

  const ac = await step('adorocinema', cfg.sources.adorocinema && !vx, async () => {
    const r = await collectAdoroCinema({ url: cfg.cinema.adorocinemaUrl, http, dateUrlTemplate: cfg.cinema.adorocinemaDateUrlTemplate, days: cfg.days, today });
    if (probe) r.html.forEach((h, i) => writeFile(resolve(debugDir, `adorocinema-${i}.html`), h));
    const dates = [...new Set(r.sessions.map((s) => s.date))].sort();
    return { value: r, meta: { note: `${r.sessions.length} sessões em ${dates.length} dia(s) (${dates[0]}…${dates.at(-1)})` } };
  }, status);

  if (!mc && !ac && !vx) throw new Error('nenhuma fonte de filmes/sessões respondeu — nada a atualizar');

  const cartaz = uniqueTitles([...(vx?.movies ?? []).map((f) => f.title), ...(mc ?? []).map((f) => f.title), ...(ac?.films ?? [])]);

  // 3) Sinais de expectativa de público
  const tm = await step('tmdb', cfg.sources.tmdb, async () => {
    const r = await collectTmdb({ titles: cartaz, http, env: process.env, today });
    return { value: r, meta: { note: `${r.byTitle.size}/${cartaz.length} filmes encontrados, ${r.upcoming.length} estreias a caminho` } };
  }, status);

  const upcomingTitles = (tm?.upcoming ?? []).map((u) => u.title);
  const newsRes = await step('news', cfg.sources.news && ((cfg.newsFeeds ?? []).length > 0 || cfg.newsGoogle === true), async () => {
    const r = await collectNews({ titles: [...cartaz, ...upcomingTitles.slice(0, 6)], http, feeds: cfg.newsFeeds, google: cfg.newsGoogle === true });
    r.notes.forEach((n) => console.warn(`  notícias: ${n}`));
    const total = [...r.byTitle.values()].reduce((a, b) => a + b.mentions, 0);
    if (total === 0 && r.notes.length) throw new Error(r.notes[0]);
    return { value: r.byTitle, meta: { note: `${total} menções` } };
  }, status);

  const yt = await step('youtube', cfg.sources.youtube, async () => {
    const r = await collectYoutube({ titles: cartaz, http, env: process.env });
    return { value: r, meta: { note: `${r.size} trailers` } };
  }, status);

  // 4) Monta filmes (cartaz + vem aí) com hype
  const films = cartaz.map((title) => ({
    title,
    tmdb: tm?.byTitle.get(normTitle(title)) && { ...tm.byTitle.get(normTitle(title)) },
    news: newsRes?.get(normTitle(title)),
    yt: yt?.get(normTitle(title)),
  }));
  const hype = computeHype(films, today);

  const movies = films.map((f) => {
    const h = hype.get(normTitle(f.title));
    const mcFilm = (mc ?? []).find((m) => sameTitle(m.title, f.title));
    const vxFilm = (vx?.movies ?? []).find((m) => sameTitle(m.title, f.title));
    return {
      title: f.title,
      synopsis: f.tmdb?.overview ?? '',
      genres: f.tmdb?.genres?.length ? f.tmdb.genres : vxFilm?.genre ? [vxFilm.genre] : [],
      rating: vxFilm?.rating ?? mcFilm?.rating ?? 'L',
      premiere: h.premiere,
      hype: h.hype,
      releaseDate: f.tmdb?.releaseDate ?? vxFilm?.releaseDate,
      durationMin: f.tmdb?.runtime ?? vxFilm?.durationMin,
      signals: {
        popularity: f.tmdb?.popularity,
        voteAverage: f.tmdb?.voteAverage,
        trending: f.tmdb?.trending,
        news: f.news?.mentions,
        trailerViews: f.yt?.views,
      },
    };
  });

  const upcomingFilms = (tm?.upcoming ?? []).map((u) => ({ title: u.title, tmdb: u, news: newsRes?.get(normTitle(u.title)) }));
  const upHype = computeHype([...films, ...upcomingFilms], today);
  for (const u of upcomingFilms) {
    const h = upHype.get(normTitle(u.title));
    movies.push({
      title: u.title, synopsis: u.tmdb.overview, genres: u.tmdb.genres, rating: 'L', premiere: true, hype: h.hype,
      releaseDate: u.tmdb.releaseDate, upcoming: true,
      signals: { popularity: u.tmdb.popularity, trending: u.tmdb.trending, news: u.news?.mentions },
    });
  }

  const durationByTitle = Object.fromEntries(movies.filter((m) => m.durationMin).map((m) => [m.title, m.durationMin]));
  const sessions = vx
    ? vx.sessions
    : ac
    ? toAppSessions(ac, { defaultCapacity: cfg.cinema.defaultCapacity, defaultRoom: cfg.cinema.defaultRoom, durationByTitle: Object.fromEntries(cartaz.map((c) => [c, durationByTitle[c]]).filter(([, v]) => v)) })
    : [];

  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), cinema: cfg.cinema.name, sources: status, movies, sessions, rooms: layouts?.rooms ?? [], products: products ?? [] }, null, 2));
  console.log(`\nOK → ${OUT}\n  ${movies.length} filmes, ${sessions.length} sessões`);
  if (!tm) console.log('  Dica: sem TMDB_API_KEY a expectativa de público fica neutra (0.30) até você ajustar manualmente.');
  console.log('  Mapa de poltronas, preços e lugares livres vêm do site (próximos dias). Confirme as salas no app (aba Lançar).');
}

main().catch((e) => {
  console.error('Falha na coleta:', e.message);
  process.exit(1);
});
