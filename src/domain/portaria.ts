/** Portaria: liga/desliga a lente de cada sala e controla entrada/saída do público por sessão. */
export type Stage = 'aguardando' | 'entrada' | 'sessao' | 'saida' | 'vazia';

export const STAGE_LABEL: Record<Stage, string> = {
  aguardando: 'Aguardando',
  entrada: 'Público entrando',
  sessao: 'Em sessão',
  saida: 'Público saindo',
  vazia: 'Sala vazia',
};
/** Ação que leva ao próximo estágio. */
export const NEXT_ACTION: Record<Stage, { to: Stage; label: string } | null> = {
  aguardando: { to: 'entrada', label: 'Liberar entrada' },
  entrada: { to: 'sessao', label: 'Sessão começou' },
  sessao: { to: 'saida', label: 'Liberar saída' },
  saida: { to: 'vazia', label: 'Sala vazia' },
  vazia: null,
};

export interface PortariaLog { at: string; text: string; by: string }
export interface PortariaDay {
  lens: Record<string, { on: boolean; at: string; by: string }>;
  stage: Record<string, Stage>;
  log: PortariaLog[];
}
export const emptyPortariaDay = (): PortariaDay => ({ lens: {}, stage: {}, log: [] });

const hhmm = (d = new Date()) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function setLens(day: PortariaDay | undefined, room: string, on: boolean, by: string): PortariaDay {
  const d = day ?? emptyPortariaDay();
  const at = hhmm();
  return { ...d, lens: { ...d.lens, [room]: { on, at, by } }, log: [{ at, by, text: `${room}: lente ${on ? 'ligada' : 'desligada'}` }, ...d.log].slice(0, 80) };
}

export function setStage(day: PortariaDay | undefined, sessionId: string, label: string, to: Stage, by: string): PortariaDay {
  const d = day ?? emptyPortariaDay();
  const at = hhmm();
  return { ...d, stage: { ...d.stage, [sessionId]: to }, log: [{ at, by, text: `${label}: ${STAGE_LABEL[to].toLowerCase()}` }, ...d.log].slice(0, 80) };
}

export const stageOf = (day: PortariaDay | undefined, id: string): Stage => day?.stage[id] ?? 'aguardando';
