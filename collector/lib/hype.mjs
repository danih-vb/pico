// Expectativa de público ("hype", 0..1) a partir de sinais públicos.
// Cada sinal é normalizado para 0..1; só entram os sinais disponíveis (pesos renormalizados).
import { normTitle } from './titles.mjs';

const WEIGHTS = { popularity: 0.3, trending: 0.15, news: 0.25, trailer: 0.15, acclaim: 0.15 };
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const DAY = 86_400_000;

const dayDiff = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / DAY);

/** Estreia = lançada nos últimos 10 dias ou nos próximos 3. */
export function isPremiere(releaseDate, today) {
  if (!releaseDate) return false;
  const d = dayDiff(today, releaseDate); // dias desde o lançamento
  return d >= -3 && d <= 10;
}

/**
 * films: [{ title, tmdb?: {popularity, voteAverage, voteCount, releaseDate, trending (bool)},
 *           news?: {mentions}, yt?: {views} }]
 * Retorna Map(normTitle -> { hype, premiere, signals, parts })
 */
export function computeHype(films, today) {
  const pops = films.map((f) => f.tmdb?.popularity).filter((p) => typeof p === 'number');
  const maxNews = Math.max(10, ...films.map((f) => f.news?.mentions ?? 0));
  const out = new Map();

  for (const f of films) {
    const parts = {};

    if (f.tmdb && typeof f.tmdb.popularity === 'number') {
      const pct = pops.length >= 4 ? pops.filter((p) => p <= f.tmdb.popularity).length / pops.length : null;
      const abs = f.tmdb.popularity / (f.tmdb.popularity + 80);
      parts.popularity = pct === null ? abs : 0.5 * pct + 0.5 * abs;
      parts.trending = f.tmdb.trending ? 1 : 0;
      if ((f.tmdb.voteCount ?? 0) >= 150) parts.acclaim = clamp(((f.tmdb.voteAverage ?? 6) - 6) / 3);
    }
    if (f.news) parts.news = clamp(Math.log1p(f.news.mentions) / Math.log1p(maxNews));
    if (f.yt && f.yt.views > 0) parts.trailer = clamp(Math.log10(f.yt.views + 1) / 7);

    let wsum = 0;
    let acc = 0;
    for (const [k, v] of Object.entries(parts)) {
      wsum += WEIGHTS[k];
      acc += WEIGHTS[k] * v;
    }
    const premiere = isPremiere(f.tmdb?.releaseDate, today);
    let hype = wsum > 0 ? acc / wsum : 0.3; // sem nenhum sinal: valor neutro
    if (premiere) hype = clamp(hype + 0.15);

    out.set(normTitle(f.title), {
      hype: Math.round(hype * 100) / 100,
      premiere,
      parts,
      hasSignals: wsum > 0,
    });
  }
  return out;
}
