import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { backoffMs, findByLogin, emptyAuth, hasOwner, makeProfile, tempPin, validPin, verifyPin, weakPassword, withSeeds } from './domain/auth';
import { SEED_USERS } from './domain/seedUsers';
import type { AuthState, Profile, Role } from './domain/auth';

const KEY = 'pico:auth';
const SESSION = 'pico:unlocked';

function load(): AuthState {
  try {
    const raw = localStorage.getItem(KEY);
    const a = raw ? { ...emptyAuth(), ...(JSON.parse(raw) as Partial<AuthState>) } : emptyAuth();
    return { ...a, profiles: withSeeds(a.profiles, SEED_USERS) };
  } catch {
    return { ...emptyAuth(), profiles: withSeeds([], SEED_USERS) };
  }
}

interface AuthCtx {
  auth: AuthState;
  /** perfil logado; null = ninguém (ou ainda sem login configurado) */
  user: Profile | null;
  /** há perfis configurados (o app só abre com PIN) */
  protectedApp: boolean;
  unlock: (profileId: string, pin: string) => Promise<{ ok: boolean; waitS?: number }>;
  lock: () => void;
  addProfile: (name: string, role: Role, pin: string, mustChange?: boolean) => Promise<void>;
  removeProfile: (id: string) => void;
  changePin: (id: string, pin: string) => Promise<void>;
  /** administrador: gera um PIN temporário novo (a pessoa troca no próximo acesso); devolve o PIN para mostrar uma vez */
  resetPin: (id: string) => Promise<string>;
  setLockMin: (m: number) => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>(load);
  const [userId, setUserId] = useState<string | null>(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION) ?? 'null') as { id: string; ts: number } | null;
      const a = load();
      if (s && a.profiles.some((p) => p.id === s.id) && (a.lockMin === 0 || Date.now() - s.ts < a.lockMin * 60_000)) return s.id;
    } catch { /* sem sessionStorage */ }
    return null;
  });
  const last = useRef(Date.now());

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(auth)); } catch { /* ignora */ }
  }, [auth]);

  const lock = useCallback(() => {
    setUserId(null);
    try { sessionStorage.removeItem(SESSION); } catch { /* ignora */ }
  }, []);

  // bloqueio por inatividade (e ao voltar para o app depois de muito tempo)
  useEffect(() => {
    if (!userId) return;
    const touch = () => {
      last.current = Date.now();
      try { sessionStorage.setItem(SESSION, JSON.stringify({ id: userId, ts: last.current })); } catch { /* ignora */ }
    };
    const check = () => { if (auth.lockMin > 0 && Date.now() - last.current > auth.lockMin * 60_000) lock(); };
    touch();
    const ev = ['pointerdown', 'keydown'] as const;
    ev.forEach((e) => window.addEventListener(e, touch));
    document.addEventListener('visibilitychange', check);
    const t = window.setInterval(check, 15_000);
    return () => { ev.forEach((e) => window.removeEventListener(e, touch)); document.removeEventListener('visibilitychange', check); window.clearInterval(t); };
  }, [userId, auth.lockMin, lock]);

  const unlock = useCallback<AuthCtx['unlock']>(async (id, pin) => {
    const now = Date.now();
    if (auth.lockedUntil > now) return { ok: false, waitS: Math.ceil((auth.lockedUntil - now) / 1000) };
    const p = auth.profiles.find((x) => x.id === id);
    if (p && (await verifyPin(p, pin))) {
      setAuth((a) => ({ ...a, fails: 0, lockedUntil: 0 }));
      last.current = now;
      setUserId(p.id);
      return { ok: true };
    }
    const fails = auth.fails + 1;
    const wait = backoffMs(fails);
    setAuth((a) => ({ ...a, fails, lockedUntil: wait ? now + wait : 0 }));
    return { ok: false, waitS: wait ? Math.ceil(wait / 1000) : undefined };
  }, [auth]);

  const addProfile = useCallback(async (name: string, role: Role, pin: string, mustChange = false) => {
    const p = await makeProfile(Math.random().toString(36).slice(2, 10), name, role, pin, mustChange);
    setAuth((a) => ({ ...a, profiles: [...a.profiles, p] }));
  }, []);

  const removeProfile = useCallback((id: string) => {
    setAuth((a) => {
      const profiles = a.profiles.filter((p) => p.id !== id);
      return hasOwner(profiles) || profiles.length === 0 ? { ...a, profiles } : a; // nunca fica sem uma "dona"
    });
    setUserId((u) => (u === id ? null : u));
  }, []);

  const changePin = useCallback(async (id: string, pin: string) => {
    const old = auth.profiles.find((p) => p.id === id);
    if (!old) return;
    const np = await makeProfile(id, old.name, old.role, pin);
    setAuth((a) => ({ ...a, profiles: a.profiles.map((p) => (p.id === id ? np : p)) }));
  }, [auth.profiles]);

  const resetPin = useCallback(async (id: string) => {
    const old = auth.profiles.find((p) => p.id === id);
    if (!old) return '';
    const pin = tempPin();
    const np = await makeProfile(id, old.name, old.role, pin, true);
    setAuth((a) => ({ ...a, profiles: a.profiles.map((p) => (p.id === id ? np : p)) }));
    return pin;
  }, [auth.profiles]);

  const setLockMin = useCallback((m: number) => setAuth((a) => ({ ...a, lockMin: Math.max(0, Math.min(120, m)) })), []);

  const value = useMemo<AuthCtx>(() => ({
    auth,
    user: auth.profiles.find((p) => p.id === userId) ?? null,
    protectedApp: auth.profiles.length > 0,
    unlock, lock, addProfile, removeProfile, changePin, resetPin, setLockMin,
  }), [auth, userId, unlock, lock, addProfile, removeProfile, changePin, resetPin, setLockMin]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Sem AuthProvider (testes) o app age como administrador, sem trava. */
export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (v) return v;
  return {
    auth: emptyAuth(), user: null, protectedApp: false,
    unlock: async () => ({ ok: true }), lock: () => undefined, addProfile: async () => undefined,
    removeProfile: () => undefined, changePin: async () => undefined, resetPin: async () => '', setLockMin: () => undefined,
  };
}

/** Perfil efetivo: o logado (ou administrador quando não há AuthProvider, como nos testes). */
export const useRole = (): Role => useAuth().user?.role ?? 'admin';

function ForceChange() {
  const { user, changePin, lock } = useAuth();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!validPin(a)) return setMsg('A senha deve ter de 4 a 32 caracteres.');
    if (weakPassword(a)) return setMsg('Senha fraca demais. Use 6 ou mais caracteres e evite sequências (ex.: 123456).');
    if (a !== b) return setMsg('As duas senhas não são iguais.');
    setBusy(true);
    try {
      if (await verifyPin(user, a)) return setMsg('A senha nova não pode ser a temporária.');
      await changePin(user.id, a);
    } catch {
      setMsg('Não consegui salvar a senha neste navegador. Atualize a página e tente de novo.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="login">
      <form className="card login-card" onSubmit={go} aria-labelledby="fc">
        <h1 id="fc">Crie sua senha</h1>
        <p className="muted">Olá, {user?.name}! A senha temporária vale só para o primeiro acesso. Escolha a sua (6 a 32 caracteres, pode ter letras).</p>
        <input aria-label="Senha nova" type={show ? 'text' : 'password'} autoComplete="new-password" autoFocus maxLength={32} value={a} onChange={(e) => setA(e.target.value)} />
        <input aria-label="Repita a senha nova" type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={32} value={b} onChange={(e) => setB(e.target.value)} />
        <label className="row"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Mostrar a senha</label>
        {msg && <p role="alert" className="login-err">{msg}</p>}
        <button className="btn primary" disabled={busy || a.length < 4}>Salvar e entrar</button>
        <button type="button" className="btn small" onClick={lock}>Sair</button>
      </form>
    </div>
  );
}

export function LockGate({ children }: { children: ReactNode }) {
  const { auth, user, protectedApp, unlock } = useAuth();
  const [login, setLogin] = useState(() => { try { return localStorage.getItem('pico:lastUser') ?? ''; } catch { return ''; } });
  const [pin, setPin] = useState('');
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (protectedApp && user?.mustChange) return <ForceChange />;
  if (!protectedApp || user) return <>{children}</>;

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const p = findByLogin(auth.profiles, login);
    setBusy(true);
    try {
      const r = p ? await unlock(p.id, pin) : { ok: false as const, waitS: undefined };
      if (r.ok) { try { localStorage.setItem('pico:lastUser', login.trim()); } catch { /* ignora */ } return; }
      setMsg(r.waitS ? `Usuário ou senha incorretos. Aguarde ${r.waitS}s para tentar de novo.` : 'Usuário ou senha incorretos.');
    } catch {
      setMsg('Não consegui validar a senha neste navegador. Atualize a página e tente de novo.');
    } finally {
      setBusy(false);
      setPin('');
    }
  };
  return (
    <div className="login">
      <form className="card login-card" onSubmit={go} aria-labelledby="lk">
        <img src="./icons/logo.png" width={56} height={56} alt="" />
        <h1 id="lk">Pico</h1>
        <label htmlFor="usr">Usuário</label>
        <input id="usr" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" placeholder="seu nome (ex.: daniel)" value={login} onChange={(e) => setLogin(e.target.value)} />
        <label htmlFor="pin">Senha</label>
        <div className="pin-row">
          <input id="pin" name="password" type={show ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" autoComplete="current-password" maxLength={32} value={pin} onChange={(e) => setPin(e.target.value)} />
          <button type="button" className="btn small" onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Ocultar' : 'Mostrar'}</button>
        </div>
        {msg && <p role="alert" className="login-err">{msg}</p>}
        <button className="btn primary" disabled={busy || !login.trim() || pin.length < 1}>{busy ? 'Entrando…' : 'Entrar'}</button>
        <p className="sub">Esqueceu a senha? Em Ajustes → Meu acesso (de outro aparelho já aberto) gere uma temporária, ou limpe os dados do site para recomeçar.</p>
      </form>
    </div>
  );
}
