import raw from './treino.json';
import type { Question, StudyCard } from '../domain/training';

export interface Rules {
  meiaEntrada?: { quem: string; documento: string; observacoes?: string; fonte?: string }[];
  classificacaoIndicativa?: { classificacao: string; regra: string; fonte?: string }[];
  moviecomMais?: { niveis: { nome: string; como_atingir: string; beneficios: string[]; manter?: string }[]; estrelas?: string[]; observacoes?: string[] };
  procedimentos?: { nome: string; passos: string[]; fonte?: string }[];
  frasesPadrao?: string[];
  bomboniere?: { nome: string; passos: string[]; fonte?: string }[];
  conduta?: unknown;
  boasPraticas?: unknown;
  empresa?: unknown;
}

export const QUESTIONS = raw.questions as Question[];
export const CARDS = raw.cards as StudyCard[];
export const RULES = raw.rules as { bilheteria: Rules; outros: Rules };
export const DUVIDAS = raw.duvidas as { origem: string; texto: string }[];
