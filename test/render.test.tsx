import { describe, expect, it, beforeAll } from 'vitest';
import { renderToString } from 'react-dom/server';
import { evaluate } from '../src/pages/CalculatorPage';

// Ambiente mínimo de navegador para renderizar no Node (smoke test de cada tela).
beforeAll(() => {
  const store = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  g.window = { location: { hash: '' }, addEventListener() {}, removeEventListener() {}, scrollTo() {}, confirm: () => true };
});

describe('telas renderizam sem quebrar', () => {
  for (const tab of ['hoje', 'escala', 'lancar', 'sessoes', 'decorar', 'pipoca', 'treino', 'relatorios', 'cinema', 'precos', 'notas', 'calc', 'config']) {
    it(tab, async () => {
      (globalThis as unknown as { window: { location: { hash: string } } }).window.location.hash = `#${tab}`;
      const { default: App } = await import('../src/App');
      const { StoreProvider } = await import('../src/store');
      const { createElement } = await import('react');
      const html = renderToString(createElement(StoreProvider, null, createElement(App)));
      expect(html.length).toBeGreaterThan(500);
      expect(html).toContain('Navegação principal');
    });
  }
});

describe('calculadora básica', () => {
  it('respeita precedência e rejeita lixo', () => {
    expect(evaluate('2+3*4')).toBe(14);
    expect(evaluate('10/4')).toBe(2.5);
    expect(evaluate('-5+2')).toBe(-3);
    expect(evaluate('1.5+1.5')).toBe(3);
    expect(evaluate('2+')).toBeNull();
    expect(evaluate('alert(1)')).toBeNull();
  });
});


describe('telas com dados e migração de estado antigo', () => {
  async function renderWith(state: unknown, tab: string) {
    const g = globalThis as unknown as { localStorage: { setItem(k: string, v: string): void }; window: { location: { hash: string } } };
    g.localStorage.setItem('pico:v1', JSON.stringify(state));
    g.window.location.hash = `#${tab}`;
    const { default: App } = await import('../src/App');
    const { StoreProvider } = await import('../src/store');
    const { createElement } = await import('react');
    return renderToString(createElement(StoreProvider, null, createElement(App)));
  }

  it('relatórios, hoje, sessões e filmes com sessões, feedback e estreias', async () => {
    const { defaultState } = await import('../src/store');
    const { DEMO_MOVIES, demoSessions } = await import('../src/domain/demo');
    const { todayISO } = await import('../src/domain/dates');
    const today = todayISO();
    const st = defaultState();
    st.sessions = demoSessions(today);
    st.movies = [...DEMO_MOVIES, { title: 'Vem Aí Teste', synopsis: 'x', genres: ['Ação'], rating: '12', premiere: true, hype: 0.8, releaseDate: today, upcoming: true, signals: { popularity: 120, news: 5 } }];
    st.schedule = { ...st.schedule, configured: true };
    st.feedback = [{ date: today, predicted: 50, actual: 80, causes: ['fila'], ticketSales: 'alta', peakHours: [19], reward: -0.2 }];
    st.rooms = st.rooms.map((r, i) => ({ ...r, capacity: [120, 100, 100, 80, 90][i] }));
    st.sessions[0] = { ...st.sessions[0], room: 'Sala 2', capacity: 100, sold: 40, blocked: 5, estimated: false, updatedAt: new Date().toISOString() };
    for (const tab of ['relatorios', 'hoje', 'sessoes', 'lancar', 'cinema', 'config']) {
      const html = await renderWith(st, tab);
      expect(html).toContain('Navegação principal');
    }
    const rep = await renderWith(st, 'relatorios');
    expect(rep).toContain('Picos do dia');
    const quick = await renderWith(st, 'lancar');
    expect(quick).toContain('Bloqueados');
    expect(quick).toContain('Sala 2');
  });

  it('estado salvo em versão antiga (biases) é migrado sem quebrar', async () => {
    const { defaultState } = await import('../src/store');
    const old = defaultState() as unknown as Record<string, unknown>;
    delete old.model;
    old.biases = { '5-noite': 7 };
    const html = await renderWith(old, 'hoje');
    expect(html).toContain('Navegação principal');
  });
});
