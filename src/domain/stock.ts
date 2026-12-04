/** Estoque e reposição: cada item tem um nível (ok / baixo / falta); a líder atualiza, a gerência acompanha. */
export type StockLevel = 'ok' | 'baixo' | 'falta';
export type StockArea = 'Refrigerante e bebidas' | 'Geladeiras' | 'Pipoca' | 'Snacks e doces' | 'Descartáveis' | 'Outros';

export interface StockItem {
  id: string;
  label: string;
  area: StockArea;
  level: StockLevel;
  note?: string;
  /** ISO da última atualização e quem atualizou */
  updated?: string;
  by?: string;
  /** o pedido já foi feito */
  ordered?: boolean;
}

export const STOCK_AREAS: StockArea[] = ['Refrigerante e bebidas', 'Geladeiras', 'Pipoca', 'Snacks e doces', 'Descartáveis', 'Outros'];
export const LEVEL_LABEL: Record<StockLevel, string> = { ok: 'Ok', baixo: 'Baixo', falta: 'Acabou' };

const I = (id: string, label: string, area: StockArea): StockItem => ({ id, label, area, level: 'ok' });
export const defaultStock = (): StockItem[] => [
  I('co2', 'CO₂ da máquina de refri', 'Refrigerante e bebidas'),
  I('bib', 'Xarope (BIB) — todos os sabores', 'Refrigerante e bebidas'),
  I('gelo', 'Gelo', 'Refrigerante e bebidas'),
  I('aguas', 'Águas', 'Geladeiras'),
  I('sucos', 'Sucos', 'Geladeiras'),
  I('energeticos', 'Energéticos', 'Geladeiras'),
  I('latas', 'Refrigerante lata / garrafa', 'Geladeiras'),
  I('milho', 'Milho de pipoca', 'Pipoca'),
  I('oleo', 'Óleo / gordura', 'Pipoca'),
  I('sal', 'Sal e tempero salgada', 'Pipoca'),
  I('acucar', 'Açúcar / mistura doce', 'Pipoca'),
  I('chocolates', 'Chocolates', 'Snacks e doces'),
  I('balas', 'Balas e confeitos', 'Snacks e doces'),
  I('copos', 'Copos e tampas', 'Descartáveis'),
  I('baldes', 'Baldes e embalagens de pipoca', 'Descartáveis'),
  I('canudos', 'Canudos e guardanapos', 'Descartáveis'),
];

/** Itens que precisam de ação (baixo/falta), sem pedido feito primeiro. */
export const needsRestock = (items: StockItem[]) =>
  items.filter((i) => i.level !== 'ok').sort((a, b) => Number(a.ordered ?? false) - Number(b.ordered ?? false) || (a.level === 'falta' ? -1 : 1) - (b.level === 'falta' ? -1 : 1));

export function orderText(items: StockItem[]): string {
  const list = needsRestock(items).filter((i) => !i.ordered);
  if (!list.length) return 'Nada para pedir agora.';
  return list.map((i) => `• ${i.label} — ${i.level === 'falta' ? 'ACABOU' : 'baixo'}${i.note ? ` (${i.note})` : ''}`).join('\n');
}

/** Garante a lista padrão sem apagar o que a líder já mexeu. */
export function mergeStock(saved: StockItem[] | undefined): StockItem[] {
  if (!saved || saved.length === 0) return defaultStock();
  return saved;
}
