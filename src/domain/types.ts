import type { ISODate } from './dates';
import type { TrainingState } from './training';
import type { PopcornState } from './popcorn';
import type { ClockConfig, DayClock } from './timeclock';
import type { PortariaDay } from './portaria';
import type { StockItem } from './stock';

/* ---------- Escala ---------- */
export type DayStatus = 'work' | 'off';

export interface ScheduleConfig {
  /** dias seguidos de trabalho (5 em 5x1) */
  work: number;
  /** dias seguidos de folga (1 em 5x1) */
  off: number;
  /** primeiro dia de uma folga conhecida (âncora do ciclo) */
  anchorOff: ISODate;
  /** ajustes e trocas: sobrescrevem o cálculo automático */
  overrides: Record<ISODate, DayStatus>;
  /** o usuário já informou uma folga real? */
  configured: boolean;
  /** escala mensal do papel: folgas marcadas (X) por mês "AAAA-MM"; vence o ciclo automático */
  monthly?: Record<string, MonthlyRoster>;
  /** folgas compradas: dias de folga em que você trabalhou (pagos) */
  bought?: ISODate[];
  /** pedidos de troca (só valem depois de autorizados) */
  swaps?: SwapRequest[];
}

export interface MonthlyRoster {
  off: ISODate[];
  /** papel = copiado da escala do papel; inferido = deduzido de outros registros (confirme) */
  source: 'papel' | 'inferido';
}

export type SwapStatus = 'pedida' | 'autorizada' | 'negada' | 'cancelada';
export interface SwapRequest {
  id: string;
  createdAt: ISODate;
  /** dia que hoje é folga e passaria a ser trabalho */
  toWork: ISODate;
  /** dia que hoje é trabalho e passaria a ser folga */
  toOff: ISODate;
  withWho?: string;
  reason?: string;
  status: SwapStatus;
  decidedAt?: ISODate;
  decidedBy?: string;
}

export type Role = 'caixa' | 'apoio' | 'outro';

export interface Assignment {
  role: Role;
  /** número/nome do caixa (quando role = caixa) */
  caixa?: string;
  note?: string;
  /** foto da escala (data URL, comprimida) */
  photo?: string;
}

/* ---------- Cinema ---------- */
export interface Session {
  /** pessoas escaladas no dia (caixas + apoio) — calculado a partir da escala semanal, não é salvo */
  staff?: number;
  /** etiquetas da sessão: '3D', 'Infinity Vision', 'Poltrona numerada', 'Últimos lugares'… */
  tags?: string[];
  id: string;
  date: ISODate;
  /** "HH:MM" */
  time: string;
  movie: string;
  room: string;
  capacity: number;
  /** ingressos vendidos; null = ainda não sei */
  sold: number | null;
  durationMin: number;
  /** versão (Dublado, Legendado…), quando o coletor sabe */
  version?: string;
  /** sala/lotação vieram de estimativa do coletor (ainda não confirmadas por você) */
  estimated?: boolean;
  /** assentos bloqueados (indisponíveis para venda) */
  blocked?: number;
  /** lugares disponíveis lidos do site (o coletor); com os lugares da sala dá os vendidos */
  available?: number | null;
  /** preço de cada tipo de ingresso nessa sessão, lido do site */
  tickets?: { name: string; price: number; note?: string }[];
  /** última vez que você lançou vendidos/bloqueados (ISO) */
  updatedAt?: string;
}

export interface Room {
  id: string;
  /** como aparece nas sessões, ex.: "Sala 1" */
  name: string;
  /** lugares da sala (0 = ainda não informado) */
  capacity: number;
  /** etiqueta livre, ex.: "3D" */
  tag?: string;
}

export interface Movie {
  title: string;
  synopsis: string;
  genres: string[];
  /** classificação indicativa, ex. "14" */
  rating: string;
  premiere: boolean;
  /** 0..1 — expectativa de público (estreia grande, trends, crítica) */
  hype: number;
  /** você ajustou o hype na mão: o coletor não sobrescreve */
  hypeManual?: boolean;
  /** você escreveu/editou a sinopse: o coletor não sobrescreve */
  synopsisManual?: boolean;
  /** data de estreia (ISO), quando conhecida */
  releaseDate?: ISODate;
  /** "Vem aí": ainda não está em cartaz */
  upcoming?: boolean;
  durationMin?: number;
  /** sinais públicos que explicam o hype (preenchidos pelo coletor) */
  signals?: { popularity?: number; voteAverage?: number; trending?: boolean; news?: number; trailerViews?: number };
}

/* ---------- Filmes assistidos / vouchers ---------- */
export type WatchKind = 'voucher' | 'semanal';

export interface WatchEntry {
  id: string;
  date: ISODate;
  title: string;
  kind: WatchKind;
  /** nota pessoal 1..5 */
  score?: number;
  notes?: string;
  /** marcado como "fora do padrão" — vira item do feedback para a gerência */
  flagged?: boolean;
  /** observação operacional (som, limpeza, fila, atendimento…) */
  observation?: string;
  /** voucher: quantos usou nesta sessão (1 ou 2) */
  vouchers?: 1 | 2;
  /** voucher: o que fez com ele */
  company?: 'sozinho' | 'acompanhante' | 'presente';
  /** nome de quem foi junto ou ganhou o voucher */
  guest?: string;
  /** sessão assistida (para localizar a ocorrência depois) */
  sessionId?: string;
  time?: string;
  room?: string;
}

export interface VoucherConfig {
  perMonth: number;
  /** dia da semana do filme semanal (0 = dom) */
  weeklyDow: number;
  /** início da semana (segunda) -> data escolhida naquela semana */
  weeklyOverrides: Record<ISODate, ISODate>;
  /** avisar quando faltarem N dias para acabar o mês */
  alertDays: number;
}

/* ---------- Estresse ---------- */
export type Level3 = 'baixa' | 'normal' | 'alta';

export interface StressFeedback {
  date: ISODate;
  predicted: number;
  /** como foi de fato, 0..100 */
  actual: number;
  /** o que você achou do dia / o que deu errado na previsão */
  note?: string;
  /** horas em que o pico realmente aconteceu */
  peakHours?: number[];
  /** causas marcadas (ver CAUSES em feedback.ts) */
  causes?: string[];
  /** movimento de venda presencial de ingressos */
  ticketSales?: Level3;
  /** movimento de venda avulsa de bomboniere */
  snackSales?: Level3;
  /** hora de pico que o app previa no momento do feedback */
  predictedPeak?: number | null;
  /** recompensa do aprendizado: +1 acertou … −1 errou muito */
  reward?: number;
}

export type Component = 'occ' | 'rush' | 'hype' | 'night' | 'weekend' | 'walk' | 'staff' | 'pattern';

/** Parâmetros aprendidos do modelo de estresse. */
export interface ModelState {
  /** multiplicador de cada componente da fórmula (1 = valor inicial) */
  mult: Record<Component, number>;
  /** viés por "diaSemana-período" */
  bias: Record<string, number>;
  /** histórico de venda avulsa por bucket (n = nº de dias, somas dos níveis 0/.5/1) */
  walkIn: Record<string, { n: number; tickets: number; snack: number }>;
  /** padrão de pico: por "diaSemana-hora", n = dias com horários informados, hits = vezes que a hora foi pico */
  peaks: Record<string, { n: number; hits: number }>;
}

/* ---------- Preços e regras ---------- */
export type PriceCategory = 'ingresso' | 'combo' | 'bomboniere' | 'outro';

export interface PriceItem {
  id: string;
  name: string;
  category: PriceCategory;
  /** preço no balcão (sem a taxa de serviço da compra online) */
  price: number;
  /** aba do site (Pipoca doce, Combo, M+ Prime…) */
  group?: string;
  /** descrição do produto (o que vem no combo etc.) */
  detail?: string;
  /** exclusivo do clube de benefícios (ex.: "Moviecom+") */
  loyalty?: string;
  /** veio do coletor; vira edição sua se `manual` */
  source?: 'site';
  /** você mudou nome/preço na mão: o coletor não sobrescreve */
  manual?: boolean;
}

export interface MeiaRule {
  id: string;
  group: string;
  requirement: string;
  allowed: boolean;
  note?: string;
}

export interface Plan {
  id: string;
  name: string;
  description: string;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  updated: string;
}

/* ---------- Estado global ---------- */
/** Escala de um dia, como no papel semanal (Cx01–Cx04, Apoio, Folga). */
export interface DayRoster {
  /** 'Cx01'..'Cx04' → nomes */
  cx: Record<string, string[]>;
  apoio: string[];
  folga: string[];
  /** horário de entrada da equipe naquele dia (da escala semanal), HH:MM */
  entry?: string;
}

export interface AppState {
  /** escala semanal da equipe, por data */
  roster: Record<ISODate, DayRoster>;
  /** como seu nome aparece na escala (ex.: "Daniel") */
  myName: string;
  /** equipes de caixa e limpeza do setor da semana (por data do primeiro dia da escala) */
  rosterExtras: Record<ISODate, { cleaning: Record<string, string>; teams: Record<string, string[]> }>;
  /** intervalo de 1h: 'evitar' = no horário mais puxado; 'apoio' = no mais calmo (fica para ajudar no pico) */
  breakGoal: 'evitar' | 'apoio';
  schedule: ScheduleConfig;
  assignments: Record<ISODate, Assignment>;
  rooms: Room[];
  sessions: Session[];
  movies: Movie[];
  watch: WatchEntry[];
  vouchers: VoucherConfig;
  feedback: StressFeedback[];
  /** parâmetros aprendidos com o seu feedback */
  model: ModelState;
  prices: PriceItem[];
  meiaRules: MeiaRule[];
  plans: Plan[];
  notes: Note[];
  likedGenres: string[];
  /** preferências iniciais já aplicadas (não reaplica depois que você mexer) */
  prefsInit?: boolean;
  lastSync: string | null;
  /** progresso do treino (quiz diário, XP, sequência) */
  training: TrainingState;
  /** arquivo permanente dos dias passados (sessões compactas + previsão), para histórico e aprendizado */
  history: Record<ISODate, HistoryDay>;
  /** previsão de pipoca (parâmetros aprendidos + feedbacks) */
  popcorn: PopcornState;
  /** lotação de cada sala lida do mapa de poltronas do site (nome → lugares) */
  siteRooms: Record<string, number>;
  /** ponto: batidas, comprovantes e justificativas por dia */
  clock: Record<ISODate, DayClock>;
  clockCfg: ClockConfig;
  /** itens do checklist de reabastecimento feitos, por dia */
  restock: Record<ISODate, string[]>;
  /** estoque/reposição (a líder edita) */
  stock: StockItem[];
  /** portaria: lentes e entradas/saídas das salas, por dia */
  portaria: Record<ISODate, PortariaDay>;
}

/** Um dia passado guardado de forma compacta. `s` = [hora, filme, sala, vendidos|null, lugares, duração(min)|0]. */
export interface HistoryDay {
  s: [string, string, string, number | null, number, number][];
  /** estresse previsto para o dia na hora em que foi arquivado */
  score: number;
  /** hora do pico prevista (ou null) */
  peak: number | null;
  /** pessoas na escala (se conhecido) */
  staff?: number;
}
