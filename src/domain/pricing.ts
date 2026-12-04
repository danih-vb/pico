import { seedPriceItems } from './tickets';
import type { MeiaRule, PriceItem } from './types';

export const brl = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export interface CartLine {
  itemId: string;
  qty: number;
  /** quantos dos ingressos desta linha são meia-entrada (só vale p/ categoria "ingresso") */
  meia?: number;
}

export interface CartTotals {
  subtotal: number;
  discount: number;
  total: number;
}

/**
 * Calcula o total. Meia-entrada = 50% do valor do ingresso.
 * `discountPct` é um desconto percentual opcional sobre o total (ex.: plano de fidelização).
 */
export function cartTotals(lines: CartLine[], items: PriceItem[], discountPct = 0): CartTotals {
  const byId = new Map(items.map((i) => [i.id, i]));
  let subtotal = 0;
  for (const l of lines) {
    const item = byId.get(l.itemId);
    if (!item || l.qty <= 0) continue;
    const meia = item.category === 'ingresso' ? Math.min(l.meia ?? 0, l.qty) : 0;
    subtotal += (l.qty - meia) * item.price + meia * item.price * 0.5;
  }
  const discount = Math.round(subtotal * (Math.max(0, Math.min(100, discountPct)) / 100) * 100) / 100;
  return { subtotal: round2(subtotal), discount, total: round2(subtotal - discount) };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export const change = (total: number, paid: number) => round2(paid - total);

/**
 * Regras de meia-entrada iniciais, baseadas no que costuma valer no Brasil
 * (Lei Federal 12.933/2013). São um PONTO DE PARTIDA: confira e ajuste com o
 * material de treinamento da sua rede.
 */
export const DEFAULT_MEIA_RULES: MeiaRule[] = [
  { id: 'r1', group: 'Estudantes', requirement: 'Documento de identificação estudantil (carteira) válido', allowed: true, note: 'Conferir modelo aceito no treinamento.' },
  { id: 'r2', group: 'Idosos (60+)', requirement: 'Documento oficial com foto e data de nascimento', allowed: true },
  { id: 'r3', group: 'Pessoa com deficiência (e acompanhante)', requirement: 'Documento que comprove a deficiência', allowed: true, note: 'Confirmar regra do acompanhante no treinamento.' },
  { id: 'r4', group: 'Jovens 15–29 de baixa renda', requirement: 'Identidade Jovem (ID Jovem)', allowed: true },
  { id: 'r5', group: 'Outros descontos / convênios', requirement: 'Preencher conforme treinamento', allowed: false, note: 'Edite este item.' },
];

/** Itens iniciais: ingressos da tabela real + bomboniere a preencher (ver tickets.ts). */
export const DEFAULT_PRICE_ITEMS: PriceItem[] = seedPriceItems();
