import type { Movie, WatchEntry } from './types';

/** Gêneros preferidos de partida (Danih): fantasia, animação, terror. */
export const DEFAULT_LIKED_GENRES = ['Fantasia', 'Animação', 'Terror'];

const SYN: Record<string, string> = { horror: 'terror', fantasy: 'fantasia', animation: 'animacao', anime: 'animacao', desenho: 'animacao' };
/** Sem acento/maiúscula e com sinônimos comuns, para "Animação" casar com "animacao" ou "Animation". */
export const genreKey = (g: string) => {
  const k = g.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return SYN[k] ?? k;
};

/**
 * Recomendação simples por gênero: pontua cada filme em cartaz pelos gêneros que
 * você gosta (explícitos) e pelos gêneros dos filmes que você já avaliou bem.
 * Filmes que você já assistiu saem da lista.
 */
export function recommend(
  movies: Movie[],
  watched: WatchEntry[],
  likedGenres: string[],
  limit = 5,
): { movie: Movie; score: number }[] {
  const seen = new Set(watched.map((w) => w.title.trim().toLowerCase()));
  const weight = new Map<string, number>();
  const bump = (g: string, v: number) => weight.set(genreKey(g), (weight.get(genreKey(g)) ?? 0) + v);

  likedGenres.forEach((g) => bump(g, 2));
  const byTitle = new Map(movies.map((m) => [m.title.trim().toLowerCase(), m]));
  for (const w of watched) {
    const m = byTitle.get(w.title.trim().toLowerCase());
    if (!m || !w.score) continue;
    m.genres.forEach((g) => bump(g, (w.score as number) - 3)); // 4–5 sobe, 1–2 desce
  }

  return movies
    .filter((m) => !seen.has(m.title.trim().toLowerCase()))
    .map((m) => ({ movie: m, score: m.genres.reduce((a, g) => a + (weight.get(genreKey(g)) ?? 0), 0) + m.hype }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
