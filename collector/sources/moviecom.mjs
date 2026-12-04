// Fonte: página pública do cinema no site oficial (filmes em cartaz + classificação).
// A página lista os filmes, mas NÃO traz horários/salas/assentos (isso fica na programação
// dinâmica e no fluxo de compra, que não são coletados).
import * as cheerio from 'cheerio';

// Textos de botão/ação que NÃO são título de filme.
const BUTTONS = /^(comprar|compre|hor[aá]rios?|trailer|ingressos?|detalhes?|saiba|mais|ver|veja|assista|sinopse|programa[cç][aã]o|clique|reservar|assistir|info)\b/i;

const clean = (t) => t.replace(/\s+/g, ' ').trim();
const slugOf = (href) => {
  const m = /[?&]filmes=([^&#]+)/.exec(href ?? '');
  return m ? decodeURIComponent(m[1]).toLowerCase() : null;
};
const humanize = (slug) => slug.replace(/[-_]+/g, ' ').replace(/\b\p{L}/gu, (c) => c.toUpperCase());

export function parseMoviecom(html, baseUrl) {
  const $ = cheerio.load(html);

  // Agrupa todas as âncoras "?filmes=slug" por slug (título e botões "DETALHES" apontam para o mesmo filme).
  const groups = new Map();
  $('a[href*="filmes="]').each((_, a) => {
    const slug = slugOf($(a).attr('href'));
    if (!slug) return;
    if (!groups.has(slug)) groups.set(slug, []);
    groups.get(slug).push(a);
  });

  const films = [];
  const seen = new Set();
  for (const [slug, anchors] of groups) {
    // Título = maior texto que não seja botão; sem nenhum, usa o slug "humanizado".
    const texts = anchors.map((a) => clean($(a).text())).filter((t) => t.length > 1 && !BUTTONS.test(t));
    const title = texts.sort((x, y) => y.length - x.length)[0] ?? humanize(slug);
    if (seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());

    // Sobe até o maior ancestral que ainda contém só este filme (nenhum outro slug).
    let card = $(anchors[0]);
    while (card.parent().length && !card.parent().is('body, html')) {
      const others = card.parent().find('a[href*="filmes="]').filter((_, x) => slugOf($(x).attr('href')) !== slug);
      if (others.length > 0) break;
      card = card.parent();
    }

    let id;
    const buy = card.find('a[href*="vendafilme"]').first().attr('href');
    if (buy) {
      try {
        id = new URL(buy, baseUrl).searchParams.get('idfilme') ?? undefined;
      } catch {
        /* link relativo estranho: ignora */
      }
    }

    const m = clean(card.text()).match(/\b(Livre|L|10|12|14|16|18)\b/);
    films.push({ title, id, rating: m ? (m[1] === 'L' ? 'Livre' : m[1]) : undefined });
  }
  return films;
}

export async function collectMoviecom({ url, http }) {
  const html = await http.text(url, { fixtureName: 'moviecom.html' });
  const films = parseMoviecom(html, url);
  if (films.length === 0) throw new Error('nenhum filme encontrado (o layout do site pode ter mudado — rode com --probe)');
  return { films, html };
}
