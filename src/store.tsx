import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { todayISO } from './domain/dates';
import { mergeMovies, mergeProducts, mergeSessions, pruneSessions } from './domain/catalog';
import { DEFAULT_MEIA_RULES, DEFAULT_PRICE_ITEMS } from './domain/pricing';
import { assignRoom, soldFromAvailable } from './domain/rooms';
import { staffOnDuty } from './domain/roster';
import { BOMBONIERE_SEED } from './domain/tickets';
import { DEFAULT_ROOMS, FIXED_ROOM_SEATS } from './domain/rooms';
import { archivePast } from './domain/history';
import { blobToDataURL, dataURLToBlob, loadImage, putImage } from './images';
import { defaultClockConfig } from './domain/timeclock';
import { defaultStock, mergeStock } from './domain/stock';
import { defaultPopcorn, normalizePopcorn } from './domain/popcorn';
import { RULES } from './data/treino';
import { DEFAULT_LIKED_GENRES } from './domain/recommend';
import { mergePlans, seedPlans } from './domain/plans';
import { emptyTraining, normalizeTraining } from './domain/training';
import { emptyModel, normalizeModel } from './domain/stress';
import type { AppState, Movie, PriceItem, Session } from './domain/types';

const KEY = 'pico:v1';

export function defaultState(): AppState {
  return {
    schedule: { work: 5, off: 2, anchorOff: todayISO(), overrides: {}, configured: false },
    assignments: {},
    roster: {},
    rosterExtras: {},
    myName: '',
    breakGoal: 'evitar',
    rooms: DEFAULT_ROOMS,
    sessions: [],
    movies: [],
    watch: [],
    vouchers: { perMonth: 2, weeklyDow: 3, weeklyOverrides: {}, alertDays: 7 },
    feedback: [],
    model: emptyModel(),
    prices: DEFAULT_PRICE_ITEMS,
    meiaRules: DEFAULT_MEIA_RULES,
    plans: seedPlans(RULES.bilheteria.moviecomMais?.niveis ?? []),
    notes: [],
    likedGenres: DEFAULT_LIKED_GENRES,
    prefsInit: true,
    lastSync: null,
    training: emptyTraining(),
    history: {},
    popcorn: defaultPopcorn(),
    siteRooms: {},
    clock: {},
    clockCfg: defaultClockConfig(),
    restock: {},
    stock: defaultStock(),
    portaria: {},
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    return migrate(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

/** Aceita dados salvos por versões anteriores (ex.: `biases` virou `model.bias`). */
function migrate(saved: Record<string, unknown>): AppState {
  const { biases, ...rest } = saved as { biases?: Record<string, number> } & Record<string, unknown>;
  const model = normalizeModel((rest.model as Partial<AppState['model']>) ?? (biases ? { bias: biases } : undefined));
  const merged = { ...defaultState(), ...(rest as Partial<AppState>), model };
  merged.training = normalizeTraining(merged.training);
  merged.history = merged.history ?? {};
  merged.popcorn = normalizePopcorn(merged.popcorn);
  merged.siteRooms = merged.siteRooms ?? {};
  merged.rosterExtras = merged.rosterExtras ?? {};
  merged.clock = merged.clock ?? {};
  merged.restock = merged.restock ?? {};
  if (!merged.prefsInit) { merged.likedGenres = [...new Set([...(merged.likedGenres ?? []), ...DEFAULT_LIKED_GENRES])]; merged.prefsInit = true; }
  merged.stock = mergeStock(merged.stock);
  // lugares fixos conhecidos entram nas salas ainda sem lugares
  merged.rooms = merged.rooms.map((r) => (r.capacity === 0 && FIXED_ROOM_SEATS[r.name] ? { ...r, capacity: FIXED_ROOM_SEATS[r.name] } : r));
  merged.portaria = merged.portaria ?? {};
  merged.clockCfg = { ...defaultClockConfig(), ...(merged.clockCfg ?? {}) };
  merged.plans = mergePlans(merged.plans, seedPlans(RULES.bilheteria.moviecomMais?.niveis ?? []));
  // Preços antigos de exemplo (todos zerados, ids p1..p5) são trocados pela tabela real.
  const old = merged.prices.length === 5 && merged.prices.every((p) => /^p[1-5]$/.test(p.id) && p.price === 0);
  if (old) merged.prices = DEFAULT_PRICE_ITEMS;
  // Bomboniere lida do site entra uma vez, sem mexer no que você já editou.
  if (!merged.prices.some((p) => p.source === 'site' || p.id.startsWith('b-pd-'))) merged.prices = [...merged.prices, ...BOMBONIERE_SEED];
  return merged;
}

const dropDerived = (k: string, v: unknown) => (k === 'staff' ? undefined : v);

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

interface Store {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  reset: () => void;
  exportJSON: () => string;
  importJSON: (json: string) => void;
  /** backup COM as fotos do ponto (comprovantes/justificativas), para levar a outro aparelho */
  exportPackage: () => Promise<string>;
  /** restaura backup com ou sem fotos; devolve quantas fotos entraram */
  importPackage: (json: string) => Promise<number>;
  /** mescla sessões/filmes vindos do coletor ou colados pelo usuário */
  mergeCatalog: (data: { sessions?: Session[]; movies?: Movie[]; products?: PriceItem[]; rooms?: { name: string; capacity: number }[] }) => void;
  syncFromCollector: () => Promise<string>;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state, dropDerived));
    } catch {
      /* armazenamento cheio (ex.: foto grande) — ignora para não quebrar o app */
    }
  }, [state]);

  const update = useCallback((fn: (s: AppState) => AppState) => setState(fn), []);

  const mergeCatalog = useCallback((data: { sessions?: Session[]; movies?: Movie[]; products?: PriceItem[]; rooms?: { name: string; capacity: number }[] }) => {
    setState((s) => {
      // lotação lida do mapa de poltronas: salas ainda sem lugares são preenchidas; as que você já informou ficam (a diferença aparece em Lançar para você confirmar)
      const siteRooms = { ...s.siteRooms, ...Object.fromEntries((data.rooms ?? []).filter((r) => r.capacity > 0).map((r) => [r.name, r.capacity])) };
      const rooms = s.rooms.map((r) => (r.capacity === 0 && siteRooms[r.name] ? { ...r, capacity: siteRooms[r.name] } : r));
      const sessions = mergeSessions(
          s.sessions,
          (data.sessions ?? []).map((x) => {
            if (x.estimated === false && x.capacity > 0) return soldFromAvailable(x); // mapa exato do site: vale como veio
            const room = rooms.find((r) => r.name === x.room);
            // sala vinda do coletor → lugares do preset; com "lugares disponíveis" do site calcula os vendidos
            return soldFromAvailable(room ? assignRoom(x, room) : x);
          }),
        );
      const movies = mergeMovies(s.movies, data.movies ?? []);
      // arquiva os dias passados ANTES de podar: o histórico nunca se perde
      const history = archivePast(s.history, sessions, movies, s.model, todayISO());
      return {
      ...s,
      rooms,
      siteRooms,
      history,
      sessions: pruneSessions(sessions, todayISO()),
      movies,
      prices: mergeProducts(s.prices, data.products ?? []),
      lastSync: new Date().toISOString(),
      };
    });
  }, []);

  const syncFromCollector = useCallback(async () => {
    try {
      const res = await fetch(`./data/sessions.json?ts=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return 'Nenhum arquivo do coletor encontrado (data/sessions.json).';
      const data = await res.json();
      mergeCatalog(data);
      // atualização rápida do dia (npm run collect:hoje): vendidos mais novos que os do arquivo completo
      let quick = 0;
      try {
        const r2 = await fetch(`./data/hoje.json?ts=${Date.now()}`, { cache: 'no-store' });
        if (r2.ok) {
          const d2 = await r2.json();
          if (!data.generatedAt || !d2.generatedAt || d2.generatedAt >= data.generatedAt) { mergeCatalog(d2); quick = (d2.sessions ?? []).length; }
        }
      } catch { /* sem hoje.json: segue com o completo */ }
      return `Atualizado: ${(data.sessions ?? []).length} sessões, ${(data.movies ?? []).length} filmes, ${(data.products ?? []).length} produtos${quick ? ` (+ ${quick} sessões de hoje, atualizadas agora)` : ''}.`;
    } catch {
      return 'Sem conexão ou coletor ainda não rodou. Você pode importar os dados manualmente.';
    }
  }, [mergeCatalog]);

  // Ao abrir: arquiva dias que viraram passado (mesmo sem sincronizar).
  useEffect(() => {
    setState((s) => {
      const history = archivePast(s.history, s.sessions, s.movies, s.model, todayISO());
      return history === s.history ? s : { ...s, history };
    });
  }, []);

  // Atualização automática a cada 24h (ao abrir o app).
  useEffect(() => {
    const last = state.lastSync ? new Date(state.lastSync).getTime() : 0;
    if (Date.now() - last > 24 * 3600 * 1000) void syncFromCollector();
    // só na abertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // `staff` (pessoas na escala do dia) é calculado a partir da escala semanal; nunca é salvo.
  const shown = useMemo(
    () => ({ ...state, sessions: state.sessions.map((x) => ({ ...x, staff: staffOnDuty(state.roster[x.date]) })) }),
    [state],
  );

  const value = useMemo<Store>(
    () => ({
      state: shown,
      update,
      reset: () => setState(defaultState()),
      exportJSON: () => JSON.stringify(state, dropDerived, 2),
      importJSON: (json) => setState(migrate(JSON.parse(json))),
      exportPackage: async () => {
        const ids = new Set<string>();
        for (const d of Object.values(state.clock)) {
          d.punches.forEach((p) => p.imageId && ids.add(p.imageId));
          if (d.justification?.imageId) ids.add(d.justification.imageId);
        }
        const _images: Record<string, string> = {};
        for (const id of ids) { const b = await loadImage(id); if (b) _images[id] = await blobToDataURL(b); }
        return JSON.stringify({ ...JSON.parse(JSON.stringify(state, dropDerived)), _images });
      },
      importPackage: async (json) => {
        const { _images, ...data } = JSON.parse(json) as Record<string, unknown> & { _images?: Record<string, string> };
        let n = 0;
        for (const [id, url] of Object.entries(_images ?? {})) { await putImage(id, dataURLToBlob(url)); n++; }
        setState(migrate(data));
        return n;
      },
      mergeCatalog,
      syncFromCollector,
    }),
    [state, shown, update, mergeCatalog, syncFromCollector],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore fora do StoreProvider');
  return v;
}
