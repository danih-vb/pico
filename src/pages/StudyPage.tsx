import { useMemo, useState } from 'react';
import { Empty, Icon } from '../components/Icon';
import { PageHead, SessionChips } from '../components/ui';
import { addDays, formatLong, todayISO } from '../domain/dates';
import { normTitle } from '../domain/titles';
import type { Movie, Session } from '../domain/types';
import { useStore } from '../store';

interface Card { film: string; rating?: string; duration?: number; genres: string[]; synopsis: string; rooms: { room: string; sessions: Session[] }[] }

export function buildCards(sessions: Session[], movies: Movie[], date: string): Card[] {
  const idx = new Map(movies.map((m) => [normTitle(m.title), m]));
  const byFilm = new Map<string, Session[]>();
  for (const s of sessions.filter((x) => x.date === date)) byFilm.set(s.movie, [...(byFilm.get(s.movie) ?? []), s]);
  return [...byFilm.entries()]
    .map(([film, list]) => {
      const m = idx.get(normTitle(film));
      const rooms = new Map<string, Session[]>();
      for (const s of [...list].sort((a, b) => a.time.localeCompare(b.time))) rooms.set(s.room, [...(rooms.get(s.room) ?? []), s]);
      return { film, rating: m?.rating, duration: m?.durationMin ?? list[0]?.durationMin, genres: m?.genres ?? [], synopsis: m?.synopsis ?? '', rooms: [...rooms.entries()].map(([room, sessions]) => ({ room, sessions })) };
    })
    .sort((a, b) => a.film.localeCompare(b.film, 'pt-BR'));
}

const dur = (m?: number) => (m ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : '—');

export function cardText(c: Card): string {
  const times = c.rooms.map((r) => `${r.room}: ${r.sessions.map((s) => s.time).join(', ')}`).join(' | ');
  return `${c.film} (${c.rating ? `${c.rating} anos` : 'classif. ?'}, ${dur(c.duration)}) — ${times}`;
}

type Q = { ask: string; answer: string };
export function makeQuestions(cards: Card[]): Q[] {
  const out: Q[] = [];
  for (const c of cards) {
    if (c.rating) out.push({ ask: `Qual a classificação de “${c.film}”?`, answer: c.rating === 'L' ? 'Livre' : `${c.rating} anos` });
    if (c.duration) out.push({ ask: `Quanto dura “${c.film}”?`, answer: dur(c.duration) });
    out.push({ ask: `Que horas passa “${c.film}” hoje, e em qual sala?`, answer: c.rooms.map((r) => `${r.room}: ${r.sessions.map((s) => `${s.time}${s.version ? ` (${s.version})` : ''}`).join(', ')}`).join(' · ') });
    if (c.synopsis) out.push({ ask: `Do que trata “${c.film}”? (resuma em uma frase)`, answer: c.synopsis });
  }
  return out;
}

export function StudyPage() {
  const { state, update } = useStore();
  const today = todayISO();
  const dates = useMemo(() => [...new Set(state.sessions.map((s) => s.date))].filter((d) => d >= today).sort().slice(0, 10), [state.sessions, today]);
  const [date, setDate] = useState(dates[0] ?? today);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<'lista' | 'teste'>('lista');
  const [n, setN] = useState(0);
  const [seed, setSeed] = useState(1);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');

  const cards = useMemo(() => buildCards(state.sessions, state.movies, date), [state.sessions, state.movies, date]);
  const shown = cards.filter((c) => normTitle(c.film).includes(normTitle(q)));
  const questions = useMemo(() => {
    const qs = makeQuestions(cards);
    return qs.map((x, i) => ({ x, r: Math.sin(i * 9301 + Number(date.slice(8)) * 49297 + seed) })).sort((a, b) => a.r - b.r).map((o) => o.x);
  }, [cards, date, seed]);
  const cur = questions[n % Math.max(questions.length, 1)];

  const copy = async () => {
    const txt = `Programação ${formatLong(date)}\n` + cards.map(cardText).join('\n');
    try { await navigator.clipboard.writeText(txt); setMsg('Copiado!'); } catch { setMsg('Não consegui copiar; selecione o texto manualmente.'); }
  };
  const setSynopsis = (film: string, text: string) =>
    update((s) => ({ ...s, movies: s.movies.some((m) => normTitle(m.title) === normTitle(film))
      ? s.movies.map((m) => (normTitle(m.title) === normTitle(film) ? { ...m, synopsis: text, synopsisManual: true } : m))
      : [...s.movies, { title: film, synopsis: text, synopsisManual: true, genres: [], rating: 'L', premiere: false, hype: 0.3 }] }));

  return (
    <>
      <PageHead title="Decorar" sub="Filmes, horários e sinopses do dia, para responder o cliente sem consultar." />
      {dates.length === 0 ? (
        <section className="card"><Empty art="sessoes">Sem sessões carregadas. Atualize os dados (Ajustes) ou importe sessões.</Empty></section>
      ) : (
        <>
          <div className="tabs" role="group" aria-label="Dia">
            {dates.map((d) => <button key={d} aria-pressed={d === date} onClick={() => { setDate(d); setN(0); setShow(false); }}>{d === today ? 'Hoje' : d === addDays(today, 1) ? 'Amanhã' : `${d.slice(8)}/${d.slice(5, 7)}`}</button>)}
          </div>
          <div className="tabs" role="group" aria-label="Modo">
            <button aria-pressed={mode === 'lista'} onClick={() => setMode('lista')}>Consultar</button>
            <button aria-pressed={mode === 'teste'} onClick={() => { setMode('teste'); setShow(false); }}>Testar a memória</button>
          </div>

          {mode === 'lista' && (
            <>
              <section className="card">
                <input aria-label="Buscar filme" placeholder="Buscar filme…" value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="row">
                  <button className="btn small" onClick={copy}>Copiar grade do dia</button>
                  {msg && <span className="muted" role="status">{msg}</span>}
                </div>
              </section>
              {shown.map((c) => (
                <section key={c.film} className="card" aria-label={c.film}>
                  <div className="row between">
                    <h2 style={{ color: 'var(--text)', fontSize: '1.1rem' }}>{c.film}</h2>
                    <span className="chips">
                      {c.rating && <span className="chip">{c.rating === 'L' ? 'Livre' : `${c.rating} anos`}</span>}
                      <span className="chip">{dur(c.duration)}</span>
                      {c.genres.map((g) => <span key={g} className="chip">{g}</span>)}
                    </span>
                  </div>
                  {c.rooms.map((r) => (
                    <div key={r.room} className="row" style={{ flexWrap: 'wrap' }}>
                      <strong style={{ minWidth: 64 }}><Icon name="sala" size={16} plain /> {r.room}</strong>
                      {r.sessions.map((s) => (
                        <span key={s.id} className="chips"><span className="chip tech" style={{ fontSize: '.9rem' }}>{s.time}</span><SessionChips s={s} /></span>
                      ))}
                    </div>
                  ))}
                  <details>
                    <summary>Sinopse</summary>
                    <textarea aria-label={`Sinopse de ${c.film}`} rows={4} defaultValue={c.synopsis} placeholder="Sem sinopse (configure a chave do TMDB ou escreva a sua aqui)." onBlur={(e) => e.target.value !== c.synopsis && setSynopsis(c.film, e.target.value)} />
                  </details>
                </section>
              ))}
              {shown.length === 0 && <section className="card"><Empty art="sessoes">Nenhum filme encontrado.</Empty></section>}
            </>
          )}

          {mode === 'teste' && (
            <section className="card" aria-live="polite">
              {cur ? (
                <>
                  <p className="muted">Pergunta {(n % questions.length) + 1} de {questions.length}</p>
                  <p className="big" style={{ fontSize: '1.25rem' }}>{cur.ask}</p>
                  {show ? <p className="banner info">{cur.answer}</p> : <button className="btn accent" onClick={() => setShow(true)}>Ver resposta</button>}
                  <div className="row">
                    <button className="btn primary" onClick={() => { setN(n + 1); setShow(false); }}>Próxima</button>
                    <button className="btn ghost" onClick={() => { setSeed(seed + 1); setN(0); setShow(false); }}>Embaralhar</button>
                  </div>
                </>
              ) : <Empty art="sessoes">Sem filmes neste dia.</Empty>}
            </section>
          )}
        </>
      )}
    </>
  );
}
