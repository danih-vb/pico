// Bomboniere (Velox): a página embute TODOS os produtos de todas as abas em `var productsData = [...]`,
// então uma única leitura da página basta (sem navegador). Preço = valor do produto SEM a taxa de serviço
// (a taxa só existe na compra online; no balcão não há taxa).
const titleCase = (s) =>
  s.toLowerCase().replace(/(^|[\s(/+-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Com|E|Em|Para|Ml|Lt)\b/g, (w) => w.toLowerCase());

export function parseBomboniere(html) {
  const marker = 'var productsData = ';
  const at = html.indexOf(marker);
  if (at < 0) throw new Error('lista de produtos (productsData) não encontrada na página');
  // lê o array JSON a partir do marcador (ignora o que vem depois)
  const start = html.indexOf('[', at);
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) { end = i; break; }
  }
  if (end < 0) throw new Error('lista de produtos truncada');
  const raw = JSON.parse(html.slice(start, end + 1));
  return raw
    .filter((p) => p.productTitle && typeof p.priceUn === 'number')
    .map((p) => ({
      id: `v-${p.productCode}`,
      name: titleCase(p.productTitle.trim()),
      category: /combo/i.test(p.categorieDescription) || /^combo/i.test(p.productTitle) ? 'combo' : 'bomboniere',
      price: p.priceUn,
      group: p.categorieDescription,
      detail: (p.productDetail ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || undefined,
      loyalty: p.loyaltyCaption || undefined,
      source: 'site',
    }));
}

export async function collectBomboniere({ url, http }) {
  const html = await http.text(url, { fixtureName: 'bomboniere.html' });
  return parseBomboniere(html);
}
