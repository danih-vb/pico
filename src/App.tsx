import { useEffect, useState } from 'react';
import { useAuth, useRole } from './auth';
import { useStore } from './store';
import { PRIMARY_BY_ROLE, canOpen } from './domain/auth';
import { Icon } from './components/Icon';
import { StudyPage } from './pages/StudyPage';
import { CalculatorPage } from './pages/CalculatorPage';
import { CinemaPage } from './pages/CinemaPage';
import { NotesPage } from './pages/NotesPage';
import { PricesPage } from './pages/PricesPage';
import { QuickEntryPage } from './pages/QuickEntryPage';
import { ReportsPage } from './pages/ReportsPage';
import { SchedulePage } from './pages/SchedulePage';
import { SessionsPage } from './pages/SessionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ClockPage } from './pages/ClockPage';
import { PortariaPage } from './pages/PortariaPage';
import { StockPage } from './pages/StockPage';
import { PanoramaPage } from './pages/PanoramaPage';
import { PopcornPage } from './pages/PopcornPage';
import { TrainingPage } from './pages/TrainingPage';
import { TodayPage } from './pages/TodayPage';

const TABS = [
  { id: 'hoje', label: 'Hoje', ico: 'hoje', el: TodayPage },
  { id: 'escala', label: 'Escala', ico: 'escala', el: SchedulePage },
  { id: 'lancar', label: 'Lançar', ico: 'lancar', el: QuickEntryPage },
  { id: 'sessoes', label: 'Sessões', ico: 'sessoes', el: SessionsPage },
  { id: 'decorar', label: 'Decorar', ico: 'decorar', el: StudyPage },
  { id: 'pipoca', label: 'Pipoca', ico: 'pipoca', el: PopcornPage },
  { id: 'panorama', label: 'Panorama', ico: 'relatorios', el: PanoramaPage },
  { id: 'estoque', label: 'Estoque', ico: 'precos', el: StockPage },
  { id: 'portaria', label: 'Portaria', ico: 'sala', el: PortariaPage },
  { id: 'ponto', label: 'Ponto', ico: 'ponto', el: ClockPage },
  { id: 'treino', label: 'Treino', ico: 'treino', el: TrainingPage },
  { id: 'relatorios', label: 'Relatórios', ico: 'relatorios', el: ReportsPage },
  { id: 'cinema', label: 'Filmes', ico: 'filmes', el: CinemaPage },
  { id: 'precos', label: 'Preços', ico: 'precos', el: PricesPage },
  { id: 'notas', label: 'Notas', ico: 'notas', el: NotesPage },
  { id: 'calc', label: 'Calc', ico: 'calc', el: CalculatorPage },
  { id: 'config', label: 'Ajustes', ico: 'config', el: SettingsPage },
] as const;

type TabId = (typeof TABS)[number]['id'];

const fromHash = (): TabId => {
  const h = window.location.hash.replace('#', '') as TabId;
  return TABS.some((t) => t.id === h) ? h : 'hoje';
};

export default function App() {
  const role = useRole();
  const { user } = useAuth();
  const { state, update } = useStore();
  // quem entrou vira "o seu nome" na escala, se ainda não foi definido
  useEffect(() => {
    if (user && user.role !== 'admin' && !state.myName) update((s) => ({ ...s, myName: user.name }));
  }, [user, state.myName, update]);
  const [tab0, setTab] = useState<TabId>(fromHash);
  const tabs = TABS.filter((t) => canOpen(role, t.id));
  // perfil sem acesso à aba pedida (link/hash) cai na primeira liberada
  const tab: TabId = tabs.some((t) => t.id === tab0) ? tab0 : tabs[0].id;

  useEffect(() => {
    const on = () => setTab(fromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const go = (id: TabId) => {
    window.location.hash = id;
    setTab(id);
    window.scrollTo({ top: 0 });
  };

  const [more, setMore] = useState(false);
  const prim = PRIMARY_BY_ROLE[role];
  const main = tabs.filter((t) => prim.includes(t.id));
  const rest = tabs.filter((t) => !prim.includes(t.id));
  const Page = tabs.find((t) => t.id === tab)!.el;

  return (
    <div className="app">
      {more && (
        <div className="more-sheet" role="dialog" aria-label="Mais telas" onClick={() => setMore(false)}>
          <div className="more-grid" onClick={(e) => e.stopPropagation()}>
            {rest.map((t) => (
              <button key={t.id} onClick={() => { go(t.id); setMore(false); }} aria-current={tab === t.id ? 'page' : undefined}>
                <Icon name={t.ico} className="ico" size={24} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <nav className="nav" aria-label="Navegação principal">
        <div className="brand"><img src="./icons/logo.png" width={30} height={30} alt="" /> Pico</div>
        {main.map((t) => (
          <button key={t.id} onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <Icon name={t.ico} className="ico" size={24} />
            <span>{t.label}</span>
          </button>
        ))}
        {rest.length > 0 && (
          <button onClick={() => setMore(!more)} aria-expanded={more} aria-current={rest.some((t) => t.id === tab) ? 'page' : undefined}>
            <Icon name="mais" className="ico" size={24} />
            <span>Mais</span>
          </button>
        )}
      </nav>
      <main className="main">
        <Page />
      </main>
    </div>
  );
}
