import { dow } from './dates';
import type { ISODate } from './dates';

/**
 * Tabela de ingressos da Moviecom Araraquara (copiada da página "Preços" do site, nov/2026).
 * Valores em reais; "meia" = 50% da inteira (Lei 12.933/2013). A taxa ECAD já está incluída.
 * ATENÇÃO: o site lista "Qui" em duas linhas do Moviecom+ 2D (Blue 20 e 18). Foi usado 17/18 (linha só de quinta).
 * Confira com a gerência e edite aqui se mudar. Filmes em pré-estreia usam preço de fim de semana/feriado.
 */
export type TicketTech = '2D' | '3D';
export type DayGroup = 'fds' | 'seg' | 'ter' | 'qua' | 'qui';

export const DAY_GROUP_LABEL: Record<DayGroup, string> = {
  fds: 'Sex, sáb, dom e feriado',
  seg: 'Segunda',
  ter: 'Terça',
  qua: 'Quarta',
  qui: 'Quinta',
};

/** [inteira, meia] */
export const NORMAL: Record<TicketTech, Record<DayGroup, [number, number]>> = {
  '2D': { fds: [36, 18], seg: [27, 13.5], ter: [30, 15], qua: [27, 13.5], qui: [33, 16.5] },
  '3D': { fds: [39, 19.5], seg: [30, 15], ter: [33, 16.5], qua: [30, 15], qui: [36, 18] },
};

/** Moviecom+ [Black, Blue] */
export const PLUS: Record<TicketTech, Record<DayGroup, [number, number]>> = {
  '2D': { fds: [17, 20], seg: [13, 15], ter: [14, 17], qua: [13, 15], qui: [17, 18] },
  '3D': { fds: [19, 22], seg: [15, 18], ter: [17, 20], qua: [15, 18], qui: [19, 21] },
};

/** Outras linhas vistas na tela de compra (exemplo de sábado, 2D). */
export const OTHER_TICKETS = [
  { name: 'Moviecom+ Prime (50%)', note: '50% da inteira do dia' },
  { name: 'Sênior', note: 'mesmo valor da meia' },
  { name: 'Pacote Família', note: '4 ingressos por R$ 88,00 no fim de semana (economia de R$ 56,00)' },
] as const;

export function dayGroup(date: ISODate, holiday = false): DayGroup {
  if (holiday) return 'fds';
  switch (dow(date)) {
    case 1: return 'seg';
    case 2: return 'ter';
    case 3: return 'qua';
    case 4: return 'qui';
    default: return 'fds';
  }
}

export interface TicketPrices {
  group: DayGroup;
  tech: TicketTech;
  inteira: number;
  meia: number;
  black: number;
  blue: number;
  prime: number;
}

export function ticketPrices(date: ISODate, tech: TicketTech = '2D', holiday = false): TicketPrices {
  const group = dayGroup(date, holiday);
  const [inteira, meia] = NORMAL[tech][group];
  const [black, blue] = PLUS[tech][group];
  return { group, tech, inteira, meia, black, blue, prime: inteira / 2 };
}

/** Itens iniciais para a calculadora (ingressos da tabela + bomboniere a preencher). */
export function seedPriceItems(): { id: string; name: string; category: 'ingresso' | 'combo' | 'bomboniere' | 'outro'; price: number }[] {
  const out: ReturnType<typeof seedPriceItems> = [];
  for (const tech of ['2D', '3D'] as const) {
    for (const g of Object.keys(DAY_GROUP_LABEL) as DayGroup[]) {
      out.push({ id: `t-${tech}-${g}`, name: `Inteira ${tech} · ${DAY_GROUP_LABEL[g]}`, category: 'ingresso', price: NORMAL[tech][g][0] });
    }
  }
  out.push(...BOMBONIERE_SEED);
  out.push({ id: 'b-refri', name: 'Refrigerante (preencher)', category: 'bomboniere', price: 0 });
  out.push({ id: 'c-combo', name: 'Combo (preencher)', category: 'combo', price: 0 });
  return out;
}

/**
 * Bomboniere lida da tela de compra online (nov/2026). O preço guardado é o do produto SEM a taxa de serviço
 * do site (ex.: Mega R$ 31,00 + serviço R$ 1,86 = R$ 32,86 online). Confira o valor cobrado no balcão.
 * Categorias do site: M+ Prime, M+ Black, Combo, Pipoca salgada, Pipoca doce, Pipoca mista, Água,
 * Refrig Post Mix, Chocolate, Bibs, Suco, Souvenir, M+ Blue. Só "Pipoca doce" foi lida até agora.
 */
export const BOMBONIERE_SEED: { id: string; name: string; category: 'bomboniere'; price: number }[] = [
  { id: 'b-pd-mega', name: 'Pipoca doce mega', category: 'bomboniere', price: 31 },
  { id: 'b-pd-jumbo', name: 'Pipoca doce jumbo', category: 'bomboniere', price: 25.5 },
  { id: 'b-pd-grande', name: 'Pipoca doce grande', category: 'bomboniere', price: 21.5 },
  { id: 'b-pd-media', name: 'Pipoca doce média', category: 'bomboniere', price: 19 },
  { id: 'b-pd-pequena', name: 'Pipoca doce pequena (preencher)', category: 'bomboniere', price: 0 },
];
