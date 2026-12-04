import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeHype, isPremiere } from '../collector/lib/hype.mjs';
import { robotsAllows } from '../collector/lib/http.mjs';
import { normTitle, sameTitle } from '../collector/lib/titles.mjs';
import { parseAdoroCinema, toAppSessions } from '../collector/sources/adorocinema.mjs';
import { parseMoviecom } from '../collector/sources/moviecom.mjs';
import { parseRss } from '../collector/sources/news.mjs';
import { normTitle as appNorm, sameTitle as appSame } from '../src/domain/titles';

const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');

describe('títulos', () => {
  it('normaliza acentos, artigos e parênteses', () => {
    expect(normTitle('O Gatola da Cartola')).toBe('gatola da cartola');
    expect(normTitle('Velozes e Furiosos (Aniversário de 25 Anos)')).toBe('velozes e furiosos');
    expect(sameTitle('Cara-De-Barro', 'Cara de Barro')).toBe(true);
    expect(sameTitle('Lago dos Ossos', 'Os Farofeiros 3')).toBe(false);
  });
  it('cópia do app se comporta igual à do coletor', () => {
    for (const t of ['A Virada: Ignição da Alma', 'Os Farofeiros 3', 'Velozes e Furiosos (X)']) expect(appNorm(t)).toBe(normTitle(t));
    expect(appSame('Cara-De-Barro', 'Cara de Barro')).toBe(true);
  });
});

describe('parser AdoroCinema (fixture sintética)', () => {
  const r = parseAdoroCinema(fx('adorocinema.html'));
  it('acha filmes e remove horários repetidos', () => {
    expect(r.films).toEqual(['Ebenezer e os Fantasmas do Natal', 'Como Roubar Um Banco', 'Os Farofeiros 3']);
    const eb = r.sessions.filter((s: { movie: string }) => s.movie.startsWith('Ebenezer'));
    expect(eb.map((s: { time: string }) => s.time)).toEqual(['14:10', '16:30', '18:50', '21:10']);
  });
  it('liga data e versão a cada horário (inclusive quando vêm em elementos separados)', () => {
    const banco = r.sessions.filter((s: { movie: string }) => s.movie === 'Como Roubar Um Banco');
    expect(banco).toEqual([
      { date: '2026-11-13', time: '16:50', movie: 'Como Roubar Um Banco', version: 'Dublado' },
      { date: '2026-11-13', time: '19:20', movie: 'Como Roubar Um Banco', version: 'Dublado' },
      { date: '2026-11-13', time: '21:20', movie: 'Como Roubar Um Banco', version: 'Versão original/legendado' },
    ]);
  });
  it('normaliza hora com 1 dígito e ignora horário dentro de frase', () => {
    const times = r.sessions.filter((s: { movie: string }) => s.movie === 'Os Farofeiros 3').map((s: { time: string }) => s.time);
    expect(times).toEqual(['17:20', '19:30', '09:05']);
  });
  it('converte para o formato do app com estimativas marcadas', () => {
    const app = toAppSessions(r, { defaultCapacity: 90 });
    expect(app[0]).toMatchObject({ capacity: 90, sold: null, estimated: true, room: '—' });
    expect(new Set(app.map((s: { id: string }) => s.id)).size).toBe(app.length);
  });
});

describe('parser Moviecom (fixture sintética)', () => {
  const films = parseMoviecom(fx('moviecom.html'), 'https://moviecom.com.br/cinema/araraquara-jaragua/');
  it('lista filmes, id e classificação', () => {
    expect(films).toEqual([
      { title: 'Velozes e Furiosos (Aniversário de 25 Anos)', id: '555', rating: '14' },
      { title: 'Galinha Pintadinha – O Filme', id: '556', rating: 'Livre' },
      { title: 'Lago dos Ossos', id: '557', rating: '18' },
      { title: 'Filme So Botao', id: '558', rating: '12' },
    ]);
  });
});

describe('notícias RSS', () => {
  it('lê itens e datas', () => {
    const items = parseRss(fx('news-none.xml'));
    expect(items).toHaveLength(3);
    expect(items[0].title).toContain('Lago dos Ossos');
    expect(items[2].pubDate).toBeLessThan(items[0].pubDate);
  });
});

describe('expectativa de público (hype)', () => {
  const films = [
    { title: 'Grande Estreia', tmdb: { popularity: 400, voteAverage: 8, voteCount: 900, releaseDate: '2026-11-12', trending: true }, news: { mentions: 40 }, yt: { views: 8_000_000 } },
    { title: 'Médio', tmdb: { popularity: 60, voteAverage: 6.8, voteCount: 300, releaseDate: '2026-09-01', trending: false }, news: { mentions: 6 } },
    { title: 'Fraquinho', tmdb: { popularity: 8, voteAverage: 5.9, voteCount: 50, releaseDate: '2026-08-01', trending: false }, news: { mentions: 0 } },
    { title: 'Outro', tmdb: { popularity: 20, voteAverage: 6, voteCount: 200, releaseDate: '2026-07-01', trending: false }, news: { mentions: 1 } },
    { title: 'Sem sinais' },
  ];
  const h = computeHype(films, '2026-11-13');
  it('ordena do mais esperado ao menos esperado e respeita 0..1', () => {
    const g = (t: string) => h.get(normTitle(t)).hype;
    expect(g('Grande Estreia')).toBeGreaterThan(g('Médio'));
    expect(g('Médio')).toBeGreaterThan(g('Fraquinho'));
    for (const v of h.values()) expect(v.hype).toBeGreaterThanOrEqual(0), expect(v.hype).toBeLessThanOrEqual(1);
  });
  it('marca estreia e usa valor neutro sem sinais', () => {
    expect(h.get(normTitle('Grande Estreia')).premiere).toBe(true);
    expect(h.get(normTitle('Médio')).premiere).toBe(false);
    expect(h.get(normTitle('Sem sinais'))).toMatchObject({ hype: 0.3, hasSignals: false });
    expect(isPremiere('2026-11-20', '2026-11-13')).toBe(false);
  });
});

describe('robots.txt', () => {
  const txt = 'User-agent: *\nDisallow: /privado\nAllow: /privado/publico\n';
  it('segue Disallow/Allow pelo prefixo mais longo', () => {
    expect(robotsAllows(txt, '/filmes')).toBe(true);
    expect(robotsAllows(txt, '/privado/x')).toBe(false);
    expect(robotsAllows(txt, '/privado/publico/a')).toBe(true);
  });
});

describe('velox (sistema de venda do Moviecom)', () => {
  it('lê sessões reais: sala, versão, etiquetas', async () => {
    const { parseVelox, roomName } = await import('../collector/sources/velox.mjs');
    const txt = readFileSync(new URL('./fixtures/velox.json', import.meta.url), 'utf8');
    const r = parseVelox(txt, '2026-11-15');
    expect(r.movies.length).toBe(12);
    expect(r.sessions.length).toBe(20);
    const s = r.sessions.find((x: { movie: string; time: string }) => x.movie === '100 Dias' && x.time === '14:15');
    expect(s).toMatchObject({ room: 'Sala 2', date: '2026-11-15', sold: null, estimated: true });
    expect(s?.tags).toContain('Poltrona Numerada');
    expect(r.sessions.some((x: { tags: string[] }) => x.tags.includes('Infinity Vision'))).toBe(true);
    expect(roomName('Moviecom Araraquara - Sala 02')).toBe('Sala 2');
  });
});
