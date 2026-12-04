import type { Plan } from './types';

interface Nivel { nome: string; como_atingir: string; beneficios: string[]; manter?: string }

export const CPF_NOTE = 'No balcão o assinante informa o CPF na bilheteria; vendemos Moviecom+, Prime, Blue e Black.';

/** Monta os planos a partir dos níveis do Moviecom+ lidos do manual (valores a confirmar com a gerência). */
export function seedPlans(niveis: Nivel[]): Plan[] {
  return niveis.map((n) => ({
    id: `mm-${n.nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: `Moviecom+ ${n.nome}`,
    description: [`Como chegar: ${n.como_atingir}.`, n.manter ? `Manter: ${n.manter}.` : '', `Benefícios: ${n.beneficios.join('; ')}.`, CPF_NOTE].filter(Boolean).join('\n'),
  }));
}

/** Troca o plano de exemplo (nunca editado) pelos planos do manual; planos seus ficam intactos. */
export function mergePlans(current: Plan[], seed: Plan[]): Plan[] {
  const placeholder = (p: Plan) => p.id === 'pl1' && /^Preencha com as regras/.test(p.description);
  const base = current.filter((p) => !placeholder(p));
  const have = new Set(base.map((p) => p.id));
  return [...base, ...seed.filter((p) => !have.has(p.id))];
}
