// Detalhe de uma sessão na Velox (o mesmo popup do "$" no site): preço de cada tipo de ingresso
// e quantos lugares ainda estão disponíveis. Somente leitura; nada de comprar/reservar.
import * as cheerio from 'cheerio';

const num = (t) => {
  const m = /([\d.]+,\d{2})/.exec(t ?? '');
  return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : null;
};
const clean = (t) => t.replace(/\s+/g, ' ').trim();

export function parseDetail(html) {
  const $ = cheerio.load(html);
  const tickets = [];
  $('ul.modal-ticket-price li').each((_, li) => {
    const spans = $(li).children('span');
    const name = clean(spans.first().text());
    const price = num($(li).find('b').first().text());
    if (!name || price === null) return;
    const note = clean([$(li).find('.detail-text').text(), $(li).find('.price-difference').text()].filter(Boolean).join(' · '));
    tickets.push(note ? { name, price, note } : { name, price });
  });
  const av = /(\d+)/.exec($('h5.counter span').first().text());
  return { tickets, available: av ? Number(av[1]) : null };
}

/**
 * Busca o detalhe das sessões dos próximos `days` dias (com 1 pedido por sessão, no ritmo educado do coletor).
 * Se falhar 3 vezes seguidas (ou o robots.txt bloquear), para sem derrubar o resto da coleta.
 */
export async function collectDetails({ sessions, http, urlTemplate, days = 7, today, limit = 400 }) {
  const lastDate = new Date(`${today}T12:00:00Z`);
  lastDate.setUTCDate(lastDate.getUTCDate() + days);
  const end = lastDate.toISOString().slice(0, 10);
  const targets = sessions.filter((s) => s.vsid && s.date >= today && s.date < end).slice(0, limit);
  let ok = 0;
  let streak = 0;
  const errors = [];
  for (const s of targets) {
    try {
      const html = await http.text(urlTemplate.replace('{id}', s.vsid), { fixtureName: 'velox-detail.html', headers: { 'x-requested-with': 'XMLHttpRequest' } });
      const d = parseDetail(html);
      if (d.available !== null) s.available = d.available;
      if (d.tickets.length) s.tickets = d.tickets;
      ok++;
      streak = 0;
    } catch (e) {
      errors.push(`${s.date} ${s.time}: ${e.message}`);
      if (/robots/.test(e.message) || ++streak >= 3) break;
    }
  }
  if (targets.length > 0 && ok === 0) throw new Error(errors[0] ?? 'nenhum detalhe lido');
  return { ok, total: targets.length, errors };
}
