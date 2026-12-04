/**
 * Perfis com PIN e permissões por perfil. Tudo fica NESTE aparelho (localStorage): é uma trava de
 * privacidade e a base para perfis futuros, não uma segurança de servidor. Um login de verdade
 * (várias pessoas, vários aparelhos) exige um servidor.
 */
import { pbkdf2Sha256 } from './pbkdf2';

export type Role = 'admin' | 'gerente' | 'subop' | 'subadm' | 'lider' | 'equipe' | 'portaria';

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador do sistema',
  gerente: 'Gerente',
  subop: 'Subgerente Operacional',
  subadm: 'Subgerente Administrativo',
  lider: 'Líder (estoque e reposição)',
  equipe: 'Bomboniere e bilheteria',
  portaria: 'Portaria',
};

/** Perfis antigos ("dona") viram administrador. */
export const normalizeRole = (r: string): Role => (r === 'dona' ? 'admin' : (r in ROLE_LABEL ? (r as Role) : 'equipe'));

const EQUIPE_TABS = ['hoje', 'lancar', 'sessoes', 'pipoca', 'escala', 'cinema', 'precos', 'treino', 'decorar', 'ponto', 'calc', 'notas', 'config'];
const GERENCIA_TABS = [...EQUIPE_TABS, 'panorama', 'estoque', 'portaria', 'relatorios'];

/** Abas liberadas por perfil. */
export const ROLE_TABS: Record<Role, readonly string[] | 'all'> = {
  admin: 'all',
  gerente: GERENCIA_TABS,
  subop: GERENCIA_TABS,
  subadm: GERENCIA_TABS,
  lider: [...EQUIPE_TABS, 'panorama', 'estoque'],
  equipe: EQUIPE_TABS,
  portaria: ['hoje', 'portaria', 'sessoes', 'ponto', 'treino', 'decorar', 'config'],
};

export const canOpen = (role: Role, tab: string) => ROLE_TABS[role] === 'all' || (ROLE_TABS[role] as readonly string[]).includes(tab);

/** O que cada perfil pode ALTERAR (ver é uma coisa, mudar é outra). */
export type Cap = 'editSessions' | 'editRooms' | 'enterSales' | 'editRoster' | 'editPrices' | 'manageUsers' | 'stockEdit' | 'portariaEdit' | 'dataAdmin';
const CAPS: Record<Cap, readonly Role[]> = {
  editSessions: ['admin', 'gerente', 'subop', 'subadm'], // adicionar/excluir/importar sessões
  editRooms: ['admin'], // lugares por sala são fixos
  enterSales: ['admin', 'gerente', 'subop', 'subadm', 'lider', 'equipe'], // lançar vendidos/bloqueados
  editRoster: ['admin', 'gerente', 'subop', 'subadm'], // escala da equipe
  editPrices: ['admin', 'gerente', 'subadm'],
  manageUsers: ['admin'],
  stockEdit: ['admin', 'lider'], // só a líder mexe no estoque
  portariaEdit: ['admin', 'portaria'], // lente e entradas/saídas
  dataAdmin: ['admin'], // limpar/restaurar dados
};
export const can = (role: Role, cap: Cap) => CAPS[cap].includes(role);

/** Abas principais (barra de baixo) por perfil. */
export const PRIMARY_BY_ROLE: Record<Role, readonly string[]> = {
  admin: ['hoje', 'sessoes', 'lancar', 'panorama'],
  gerente: ['hoje', 'sessoes', 'lancar', 'panorama'],
  subop: ['hoje', 'sessoes', 'lancar', 'panorama'],
  subadm: ['hoje', 'sessoes', 'lancar', 'panorama'],
  lider: ['hoje', 'lancar', 'estoque', 'sessoes'],
  equipe: ['hoje', 'lancar', 'sessoes', 'pipoca'],
  portaria: ['hoje', 'portaria', 'sessoes', 'ponto'],
};

export interface Profile {
  id: string;
  name: string;
  role: Role;
  salt: string;
  hash: string;
  /** PIN temporário: precisa trocar no primeiro acesso */
  mustChange?: boolean;
}

export interface AuthState {
  profiles: Profile[];
  /** bloqueia após X minutos sem uso (0 = nunca) */
  lockMin: number;
  /** tentativas erradas seguidas */
  fails: number;
  /** não aceita PIN antes desse instante (ms) */
  lockedUntil: number;
}

export const emptyAuth = (): AuthState => ({ profiles: [], lockMin: 5, fails: 0, lockedUntil: 0 });

/** Senha: 4 a 32 caracteres (letras, números, símbolos); no máximo 64 bytes, limite do cálculo alternativo. */
export const validPin = (pin: string) => pin.length >= 4 && pin.length <= 32 && new TextEncoder().encode(pin).length <= 64;

/** Senha fraca demais para ser a definitiva (temporárias de 6 números e repetições). */
export const weakPassword = (p: string) => p.length < 6 || /^(.)\1+$/.test(p) || ['123456', '1234567', '12345678', '654321', 'senha', 'senha123', 'password', '111222'].includes(p.toLowerCase());

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const ITER = 150_000;

/** Usa o crypto do navegador quando existe (páginas seguras); senão cai no cálculo em JS, com o mesmo resultado. */
export async function hashPin(pin: string, saltB64: string, forceJs = false): Promise<string> {
  const pw = new TextEncoder().encode(pin);
  const salt = fromB64(saltB64);
  if (!forceJs && typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const key = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
      return toB64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256)));
    } catch {
      /* cai no cálculo em JS */
    }
  }
  await new Promise((r) => setTimeout(r, 0)); // deixa a tela mostrar "Entrando…" antes de trabalhar
  return toB64(pbkdf2Sha256(pw, salt, ITER));
}

/** Usuário digitado → chave comparável: sem acento, espaço, ponto ou hífen ("Ana Carolina" = anacarolina). */
export const loginKey = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Acha o perfil pelo usuário: id ("admin"), nome completo ("anacarolina") ou primeiro nome quando só há uma pessoa com ele. */
export function findByLogin<T extends { id: string; name: string }>(profiles: T[], input: string): T | undefined {
  const k = loginKey(input);
  if (!k) return undefined;
  const exact = profiles.find((p) => loginKey(p.id) === k) ?? profiles.find((p) => loginKey(p.name) === k);
  if (exact) return exact;
  const first = profiles.filter((p) => loginKey(p.name.split(/\s+/)[0]) === k);
  return first.length === 1 ? first[0] : undefined;
}

export async function makeProfile(id: string, name: string, role: Role, pin: string, mustChange = false): Promise<Profile> {
  if (!validPin(pin)) throw new Error('A senha deve ter de 4 a 32 caracteres.');
  const salt = toB64(crypto.getRandomValues(new Uint8Array(16)));
  return { id, name: name.trim() || 'Eu', role, salt, hash: await hashPin(pin, salt), ...(mustChange ? { mustChange: true } : {}) };
}

export async function verifyPin(p: Profile, pin: string): Promise<boolean> {
  const h = await hashPin(pin, p.salt);
  if (h.length !== p.hash.length) return false;
  let d = 0;
  for (let i = 0; i < h.length; i++) d |= h.charCodeAt(i) ^ p.hash.charCodeAt(i);
  return d === 0;
}

/** Espera após erros seguidos: 0 nas 4 primeiras, depois 30s, 60s, 120s… (máx. 10 min). */
export const backoffMs = (fails: number) => (fails < 5 ? 0 : Math.min(600_000, 30_000 * 2 ** (fails - 5)));

/** Garante ao menos um administrador (não dá para ficar sem acesso total). */
export const hasOwner = (profiles: Profile[]) => profiles.some((p) => p.role === 'admin');

/** Perfis iniciais (hashes gerados offline; os PINs temporários não ficam no código). */
export interface SeedUser { id: string; name: string; role: Role; salt: string; hash: string }

/**
 * Antigos "dona" viram admin; perfis iniciais que faltam entram com PIN temporário (mustChange).
 * Se já existe um administrador (você criou o seu), o "Administrador" inicial não é criado.
 */
export function withSeeds(profiles: Profile[], seeds: readonly SeedUser[]): Profile[] {
  const fixed = profiles.map((p) => ({ ...p, role: normalizeRole(p.role) }));
  const ids = new Set(fixed.map((p) => p.id));
  const hasAdmin = fixed.some((p) => p.role === 'admin');
  const add = seeds.filter((u) => !ids.has(u.id) && !(u.role === 'admin' && hasAdmin)).map((u) => ({ ...u, mustChange: true }));
  return [...fixed, ...add];
}

/** PIN temporário de 6 números, sem sequências óbvias. */
export function tempPin(): string {
  for (;;) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
    const s = String(n).padStart(6, '0');
    if (!/^(\d)\1+$/.test(s) && s !== '123456' && s !== '654321') return s;
  }
}
