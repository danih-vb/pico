// Fonte: notícias públicas via RSS (Google Notícias + feeds de sites de cinema que você configurar).
// Mede "burburinho": quantas matérias recentes citam o filme. Não lê redes sociais (ver docs).
import * as cheerio from 'cheerio';
import { normTitle } from '../lib/titles.mjs';

export function parseRss(xml) {
  const $ = cheerio.load(xml, { xmlMode: true });
  return $('item')
    .map((_, it) => ({
      title: $(it).find('title').first().text().trim(),
      pubDate: Date.parse($(it).find('pubDate').first().text()) || 0,
      link: $(it).find('link').first().text().trim(),
    }))
    .get();
}

const googleUrl = (title, days) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(`"${title.replace(/\(.*?\)/g, '').trim()}" filme when:${days}d`)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;

export async function collectNews({ titles, http, feeds = [], days = 7, now = Date.now(), google = false }) {
  const cutoff = now - days * 86_400_000;
  const out = new Map(titles.map((t) => [normTitle(t), { mentions: 0, links: [] }]));
  const notes = [];

  // 1) busca por título no Google Notícias (RSS)
  for (const t of google ? titles : []) {
    try {
      const items = parseRss(await http.text(googleUrl(t, days), { fixtureName: 'news-none.xml' })).filter((i) => !i.pubDate || i.pubDate >= cutoff);
      const e = out.get(normTitle(t));
      e.mentions += items.length;
      e.links.push(...items.slice(0, 3).map((i) => i.link).filter(Boolean));
    } catch (e) {
      notes.push(`Google Notícias "${t}": ${e.message}`);
      if (/robots/.test(e.message)) break; // bloqueado: não insiste nos outros títulos
    }
  }

  // 2) feeds RSS configurados (ex.: sites de cinema): conta títulos de matérias que citam o filme
  for (const url of feeds) {
    try {
      const items = parseRss(await http.text(url, { fixtureName: 'news-none.xml' })).filter((i) => !i.pubDate || i.pubDate >= cutoff);
      for (const t of titles) {
        const key = normTitle(t);
        if (key.length < 4) continue;
        const hits = items.filter((i) => ` ${normTitle(i.title)} `.includes(` ${key} `));
        const e = out.get(key);
        e.mentions += hits.length;
        e.links.push(...hits.slice(0, 2).map((i) => i.link).filter(Boolean));
      }
    } catch (e) {
      notes.push(`feed ${url}: ${e.message}`);
    }
  }
  return { byTitle: out, notes };
}
