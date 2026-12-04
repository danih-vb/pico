/** Normalização de títulos (cópia equivalente de collector/lib/titles.mjs — mantenha as duas iguais). */
export function normTitle(t: string): string {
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

export function sameTitle(a: string, b: string): boolean {
  const x = normTitle(a);
  const y = normTitle(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 10 && long.includes(short);
}
