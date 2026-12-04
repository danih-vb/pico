// Fonte: TMDB (API oficial e gratuita, exige chave: https://www.themoviedb.org/settings/api).
// Dá sinopse em pt-BR, gêneros, duração, data de estreia, popularidade, nota e "trending".
// Variáveis de ambiente: TMDB_API_KEY (chave v3) ou TMDB_TOKEN (token v4 "Bearer").
import { sameTitle, normTitle } from '../lib/titles.mjs';

const BASE = 'https://api.themoviedb.org/3';

function api(http, env) {
  const token = env.TMDB_TOKEN;
  const key = env.TMDB_API_KEY;
  if (!token && !key) throw new Error('defina TMDB_API_KEY (ou TMDB_TOKEN) para ativar esta fonte');
  return (path, params = {}) => {
    const q = new URLSearchParams({ language: 'pt-BR', ...params });
    if (!token) q.set('api_key', key);
    return http.json(`${BASE}${path}?${q}`, token ? { headers: { authorization: `Bearer ${token}` } } : {});
  };
}

const toInfo = (m, genreMap, extra = {}) => ({
  tmdbId: m.id,
  title: m.title,
  overview: m.overview ?? '',
  genres: (m.genres ? m.genres.map((g) => g.name) : (m.genre_ids ?? []).map((id) => genreMap.get(id)).filter(Boolean)),
  releaseDate: m.release_date || undefined,
  popularity: m.popularity,
  voteAverage: m.vote_average,
  voteCount: m.vote_count,
  runtime: m.runtime || undefined,
  ...extra,
});

export async function collectTmdb({ titles, http, env, today }) {
  const get = api(http, env);

  const genresRes = await get('/genre/movie/list');
  const genreMap = new Map((genresRes.genres ?? []).map((g) => [g.id, g.name]));

  const trending = (await get('/trending/movie/week')).results ?? [];
  const trendingIds = new Set(trending.map((m) => m.id));

  const byTitle = new Map();
  for (const title of titles) {
    try {
      const search = await get('/search/movie', { query: title.replace(/\(.*?\)/g, '').trim(), region: 'BR' });
      const hit = (search.results ?? []).find((m) => sameTitle(m.title, title) || sameTitle(m.original_title, title));
      if (!hit) continue;
      const details = await get(`/movie/${hit.id}`);
      byTitle.set(normTitle(title), toInfo(details, genreMap, { trending: trendingIds.has(hit.id), popularity: hit.popularity, voteAverage: details.vote_average, voteCount: details.vote_count }));
    } catch (e) {
      console.warn(`  TMDB: falha em "${title}": ${e.message}`);
    }
  }

  // "Vem aí": estreias do Brasil nos próximos ~45 dias que ainda não estão em cartaz.
  const upcomingRes = (await get('/movie/upcoming', { region: 'BR' })).results ?? [];
  const limit = new Date(Date.parse(today) + 45 * 86_400_000).toISOString().slice(0, 10);
  const upcoming = upcomingRes
    .filter((m) => m.release_date && m.release_date >= today && m.release_date <= limit)
    .filter((m) => !titles.some((t) => sameTitle(t, m.title)))
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 12)
    .map((m) => toInfo(m, genreMap, { trending: trendingIds.has(m.id) }));

  return { byTitle, upcoming };
}
