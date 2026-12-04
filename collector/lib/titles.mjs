// Normalização e comparação de títulos de filmes entre fontes diferentes.
// (Existe uma cópia equivalente em src/domain/titles.ts para o app — mantenha as duas iguais.)

export function normTitle(t) {
  return String(t ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(o|a|os|as|um|uma) /, '')
    .replace(/\s+/g, ' ');
}

export function sameTitle(a, b) {
  const x = normTitle(a);
  const y = normTitle(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 10 && long.includes(short);
}

export const slug = (t) => normTitle(t).replace(/ /g, '-');

export function uniqueTitles(list) {
  const out = [];
  for (const t of list) if (t && !out.some((o) => sameTitle(o, t))) out.push(t);
  return out;
}
