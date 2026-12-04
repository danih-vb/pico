import { useMemo, useState } from 'react';
import { Field, PageHead, confirmAction, useToast } from '../components/ui';
import { WEEKDAYS_SHORT, dow, formatBR, todayISO, weekStart } from '../domain/dates';
import { MOVIE_SORT_LABEL, sortMovies } from '../domain/sorting';
import type { MovieSort } from '../domain/sorting';
import { recommend } from '../domain/recommend';
import { COMPANY_LABEL, defaultVouchers, managementReport, moviesOfDay, sessionLabel, sessionsOfMovie, voucherStatus, weeklyStatus } from '../domain/vouchers';
import type { Movie, WatchEntry, WatchKind } from '../domain/types';
import { uid, useStore } from '../store';

type Tab = 'cartaz' | 'diario';

function MovieItem({ mv, onDelete }: { mv: Movie; onDelete: () => void }) {
  const sg = mv.signals;
  const why = [
    sg?.popularity !== undefined ? `popularidade ${Math.round(sg.popularity)}` : '',
    sg?.trending ? 'em alta na semana' : '',
    sg?.news ? `${sg.news} notícia(s)` : '',
    sg?.trailerViews ? `trailer ${Math.round(sg.trailerViews / 1000)} mil views` : '',
    sg?.voteAverage ? `nota ${sg.voteAverage.toFixed(1)}` : '',
  ].filter(Boolean).join(' · ');
  return (
    <li className="item">
      <div className="stack" style={{ flex: 1, minWidth: 220 }}>
        <strong>{mv.title} {mv.premiere && <span className="badge lvl-alto">estreia</span>} {mv.upcoming && <span className="badge lvl-moderado">vem aí</span>}</strong>
        <span className="muted">{mv.genres.join(', ') || 'gênero não informado'} · Classificação {mv.rating} · expectativa {Math.round(mv.hype * 100)}%{mv.hypeManual ? ' (manual)' : ''}{mv.releaseDate ? ` · estreia ${formatBR(mv.releaseDate)}` : ''}</span>
        {why && <span className="muted">Sinais: {why}</span>}
        {mv.synopsis && <span>{mv.synopsis}</span>}
      </div>
      <button className="btn small danger" aria-label={`Excluir ${mv.title}`} onClick={onDelete}>✕</button>
    </li>
  );
}

export function CinemaPage() {
  const { state, update } = useStore();
  const [toast, say] = useToast();
  const [tab, setTab] = useState<Tab>('diario');
  const today = todayISO();

  const vs = voucherStatus(state.watch, state.vouchers, today);
  const ws = weeklyStatus(state.watch, state.vouchers, state.schedule, today);
  const recs = useMemo(() => recommend(state.movies, state.watch, state.likedGenres), [state.movies, state.watch, state.likedGenres]);
  const allGenres = useMemo(() => [...new Set([...state.movies.flatMap((m) => m.genres), ...state.likedGenres])].sort((a, b) => a.localeCompare(b, 'pt-BR')), [state.movies, state.likedGenres]);

  const [movieSort, setMovieSort] = useState<MovieSort>('horario');
  const inCartaz = useMemo(() => sortMovies(state.movies.filter((x) => !x.upcoming), movieSort, state.sessions.filter((x) => x.date === today)), [state.movies, state.sessions, movieSort, today]);
  const [w, setW] = useState({ title: '', date: today, kind: 'semanal' as WatchKind, score: '', observation: '', flagged: false, sessionId: '', vouchers: 1 as 1 | 2, company: 'sozinho' as NonNullable<WatchEntry['company']>, guest: '', other: false });
  const dayMovies = moviesOfDay(state.sessions, w.date);
  const movieSessions = sessionsOfMovie(state.sessions, w.date, w.title);
  const chosen = state.sessions.find((x) => x.id === w.sessionId);
  const [m, setM] = useState({ title: '', synopsis: '', genres: '', rating: 'L', premiere: false, hype: 0.4 });
  const [hypeTouched, setHypeTouched] = useState(false);

  const addWatch = () => {
    if (!w.title.trim()) return say('Escolha o filme.');
    const n = w.kind === 'voucher' ? w.vouchers : 0;
    if (w.kind === 'voucher' && n > vs.remaining && w.date.slice(0, 7) === today.slice(0, 7)) {
      if (!confirmAction(`Você tem ${vs.remaining} voucher(s) sobrando neste mês e está registrando ${n}. Registrar mesmo assim?`)) return;
    }
    const entry: WatchEntry = {
      id: uid(), date: w.date, title: w.title.trim(), kind: w.kind,
      score: w.score ? Number(w.score) : undefined, observation: w.observation || undefined, flagged: w.flagged || undefined,
      ...(chosen ? { sessionId: chosen.id, time: chosen.time, room: chosen.room } : {}),
      ...(w.kind === 'voucher' ? { vouchers: w.vouchers, company: w.company, guest: w.guest.trim() || undefined } : {}),
    };
    update((s) => ({ ...s, watch: [...s.watch, entry] }));
    setW({ ...w, title: '', score: '', observation: '', flagged: false, sessionId: '', guest: '', other: false });
    say('Registrado.');
  };

  const addMovie = () => {
    if (!m.title.trim()) return say('Informe o título.');
    update((s) => ({
      ...s,
      movies: [...s.movies.filter((x) => x.title.toLowerCase() !== m.title.trim().toLowerCase()), {
        ...(s.movies.find((x) => x.title.toLowerCase() === m.title.trim().toLowerCase()) ?? {}),
        title: m.title.trim(), synopsis: m.synopsis, genres: m.genres.split(',').map((g) => g.trim()).filter(Boolean), rating: m.rating, premiere: m.premiere, hype: m.hype, hypeManual: hypeTouched || undefined, upcoming: undefined,
      }],
    }));
    setM({ title: '', synopsis: '', genres: '', rating: 'L', premiere: false, hype: 0.4 });
    setHypeTouched(false);
    say('Filme salvo.');
  };

  const report = managementReport(state.watch);
  const sorted = state.watch.slice().sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <PageHead title="Filmes" sub="Em cartaz, recomendações, vouchers e seu diário semanal." />
      <div className="tabs" role="group" aria-label="Seção">
        <button aria-pressed={tab === 'diario'} onClick={() => setTab('diario')}>Vouchers e diário</button>
        <button aria-pressed={tab === 'cartaz'} onClick={() => setTab('cartaz')}>Em cartaz</button>
      </div>

      {tab === 'diario' && (
        <>
          <div className="grid2">
            <section className={`card ${vs.alert ? 'highlight' : ''}`}>
              <h2>Vouchers do mês</h2>
              <p><span className="big">{vs.remaining}</span> <span className="muted">restantes ({vs.used} usados)</span></p>
              {vs.alert && <p><strong>Faltam {vs.daysLeftInMonth} dia(s) — use antes que expirem.</strong></p>}
            </section>
            <section className="card">
              <h2>Filme da semana</h2>
              <p>{ws.done ? '✔ Já assistido' : `Planejado: ${WEEKDAYS_SHORT[dow(ws.date)]} ${formatBR(ws.date)}`}</p>
              <div className="form-grid cols">
                <Field id="wd" label="Dia fixo da semana">
                  <select id="wd" value={state.vouchers.weeklyDow} onChange={(e) => update((s) => ({ ...s, vouchers: { ...s.vouchers, weeklyDow: Number(e.target.value) } }))}>
                    {WEEKDAYS_SHORT.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                </Field>
                <Field id="wo" label="Mudar só esta semana">
                  <input id="wo" type="date" value={state.vouchers.weeklyOverrides[weekStart(today)] ?? ''} onChange={(e) => update((s) => {
                    const o = { ...s.vouchers.weeklyOverrides };
                    if (e.target.value) o[weekStart(today)] = e.target.value; else delete o[weekStart(today)];
                    return { ...s, vouchers: { ...s.vouchers, weeklyOverrides: o } };
                  })} />
                </Field>
              </div>
            </section>
          </div>

          <section className="card" aria-labelledby="h-rec">
            <h2 id="h-rec">Para ver no seu dia de filme</h2>
            {state.movies.length === 0 ? (
              <p className="muted">Cadastre os filmes em cartaz (aba “Em cartaz”) para receber recomendações.</p>
            ) : (
              <>
                <div className="row" role="group" aria-label="Gêneros que você gosta">
                  {allGenres.map((g) => (
                    <button key={g} className="btn small" aria-pressed={state.likedGenres.includes(g)} style={state.likedGenres.includes(g) ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : undefined}
                      onClick={() => update((s) => ({ ...s, likedGenres: s.likedGenres.includes(g) ? s.likedGenres.filter((x) => x !== g) : [...s.likedGenres, g] }))}>{g}</button>
                  ))}
                </div>
                <ul className="list">
                  {recs.map(({ movie }) => (
                    <li key={movie.title} className="item"><div className="stack"><strong>{movie.title}</strong><span className="muted">{movie.genres.join(', ')} · {movie.rating}</span></div></li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="card" aria-labelledby="h-reg">
            <h2 id="h-reg">Registrar filme assistido</h2>
            <div className="form-grid cols">
              <Field id="w-d" label="Dia"><input id="w-d" type="date" value={w.date} onChange={(e) => setW({ ...w, date: e.target.value, title: '', sessionId: '', other: false })} /></Field>
              <Field id="w-k" label="Tipo">
                <select id="w-k" value={w.kind} onChange={(e) => setW({ ...w, kind: e.target.value as WatchKind })}>
                  <option value="semanal">Filme da semana</option>
                  <option value="voucher">Voucher</option>
                </select>
              </Field>
              <Field id="w-t" label="Filme em cartaz no dia">
                {dayMovies.length > 0 && !w.other ? (
                  <select id="w-t" value={w.title} onChange={(e) => e.target.value === '__outro' ? setW({ ...w, title: '', sessionId: '', other: true }) : setW({ ...w, title: e.target.value, sessionId: '' })}>
                    <option value="">Escolha…</option>
                    {dayMovies.map((m) => <option key={m}>{m}</option>)}
                    <option value="__outro">Outro filme…</option>
                  </select>
                ) : (
                  <input id="w-t" list="cm-movies" placeholder="digite o filme" value={w.title} onChange={(e) => setW({ ...w, title: e.target.value, sessionId: '' })} />
                )}
              </Field>
              {movieSessions.length > 0 && (
                <Field id="w-ss" label="Horário (a sala vem junto)">
                  <select id="w-ss" value={w.sessionId} onChange={(e) => setW({ ...w, sessionId: e.target.value })}>
                    <option value="">Escolha…</option>
                    {movieSessions.map((x) => <option key={x.id} value={x.id}>{sessionLabel(x)}</option>)}
                  </select>
                </Field>
              )}
              <Field id="w-s" label="Sua nota (1–5)"><input id="w-s" type="number" min={1} max={5} value={w.score} onChange={(e) => setW({ ...w, score: e.target.value })} /></Field>
            </div>
            {chosen && <p className="sub">Sessão: {chosen.time} · {chosen.room}{chosen.version ? ` · ${chosen.version}` : ''}</p>}
            {w.kind === 'voucher' && (
              <div className="form-grid cols">
                <Field id="w-c" label="O que você fez com o voucher?">
                  <select id="w-c" value={w.company} onChange={(e) => { const c = e.target.value as NonNullable<WatchEntry['company']>; setW({ ...w, company: c, vouchers: defaultVouchers(c) }); }}>
                    {(Object.keys(COMPANY_LABEL) as NonNullable<WatchEntry['company']>[]).map((k) => <option key={k} value={k}>{COMPANY_LABEL[k]}</option>)}
                  </select>
                </Field>
                <Field id="w-n" label="Quantos vouchers?">
                  <select id="w-n" value={w.vouchers} onChange={(e) => setW({ ...w, vouchers: Number(e.target.value) as 1 | 2 })}>
                    <option value={1}>1 voucher</option>
                    <option value={2}>2 vouchers</option>
                  </select>
                </Field>
                {w.company !== 'sozinho' && <Field id="w-g" label={w.company === 'presente' ? 'Quem ganhou?' : 'Quem foi com você?'}><input id="w-g" value={w.guest} onChange={(e) => setW({ ...w, guest: e.target.value })} /></Field>}
              </div>
            )}
            <datalist id="cm-movies">{state.movies.map((x) => <option key={x.title} value={x.title} />)}</datalist>
            <Field id="w-o" label="Observação operacional (som, limpeza, fila, atendimento…)"><textarea id="w-o" style={{ minHeight: 70 }} value={w.observation} onChange={(e) => setW({ ...w, observation: e.target.value })} /></Field>
            <label className="row"><input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={w.flagged} onChange={(e) => setW({ ...w, flagged: e.target.checked })} /> Algo fora do padrão (entra no relatório para a gerência)</label>
            <button className="btn primary" onClick={addWatch}>Registrar</button>
          </section>

          <section className="card" aria-labelledby="h-hist">
            <h2 id="h-hist">Histórico</h2>
            {sorted.length === 0 ? <p className="muted">Nada registrado ainda.</p> : (
              <ul className="list">
                {sorted.map((e) => (
                  <li key={e.id} className="item">
                    <div className="stack">
                      <strong>{e.title} {e.flagged && <span className="badge lvl-alto">fora do padrão</span>}</strong>
                      <span className="muted">{formatBR(e.date)}{e.time ? ` ${e.time}` : ''}{e.room ? ` · ${e.room}` : ''} · {e.kind === 'voucher' ? `${e.vouchers ?? 1} voucher${(e.vouchers ?? 1) > 1 ? 's' : ''}${e.company ? ` (${COMPANY_LABEL[e.company].toLowerCase()}${e.guest ? `: ${e.guest}` : ''})` : ''}` : 'semanal'}{e.score ? ` · ${'★'.repeat(e.score)}` : ''}{e.observation ? ` · ${e.observation}` : ''}</span>
                    </div>
                    <button className="btn small danger" aria-label={`Excluir ${e.title}`} onClick={() => confirmAction('Excluir este registro?') && update((s) => ({ ...s, watch: s.watch.filter((x) => x.id !== e.id) }))}>✕</button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card" aria-labelledby="h-rep">
            <h2 id="h-rep">Feedback para a gerência</h2>
            <textarea readOnly aria-label="Relatório" value={report} />
            <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(report); say('Copiado.'); } catch { say('Não consegui copiar; selecione o texto.'); } }}>Copiar texto</button>
          </section>
        </>
      )}

      {tab === 'cartaz' && (
        <>
          <div className="row">
            <label htmlFor="msort" className="muted">Ordenar</label>
            <select id="msort" value={movieSort} onChange={(e) => setMovieSort(e.target.value as MovieSort)} style={{ width: 'auto' }}>
              {(Object.keys(MOVIE_SORT_LABEL) as MovieSort[]).map((k) => <option key={k} value={k}>{MOVIE_SORT_LABEL[k]}</option>)}
            </select>
          </div>
          <ul className="list" aria-label="Em cartaz">
            {state.movies.length === 0 && <li className="muted">Nenhum filme cadastrado. Rode o coletor, adicione abaixo ou carregue os dados de exemplo em Ajustes.</li>}
            {inCartaz.map((mv) => <MovieItem key={mv.title} mv={mv} onDelete={() => confirmAction(`Excluir “${mv.title}”?`) && update((s) => ({ ...s, movies: s.movies.filter((x) => x.title !== mv.title) }))} />)}
          </ul>
          {state.movies.some((x) => x.upcoming) && (
            <>
              <h2>Vem aí</h2>
              <ul className="list" aria-label="Estreias a caminho">
                {state.movies.filter((x) => x.upcoming).sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '')).map((mv) => <MovieItem key={mv.title} mv={mv} onDelete={() => update((s) => ({ ...s, movies: s.movies.filter((x) => x.title !== mv.title) }))} />)}
              </ul>
            </>
          )}
          <section className="card" aria-labelledby="h-nm">
            <h2 id="h-nm">Adicionar / editar filme</h2>
            <div className="form-grid cols">
              <Field id="m-t" label="Título"><input id="m-t" value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} /></Field>
              <Field id="m-g" label="Gêneros (vírgula)"><input id="m-g" value={m.genres} onChange={(e) => setM({ ...m, genres: e.target.value })} placeholder="Ação, Aventura" /></Field>
              <Field id="m-r" label="Classificação"><input id="m-r" value={m.rating} onChange={(e) => setM({ ...m, rating: e.target.value })} /></Field>
              <Field id="m-h" label={`Expectativa de público: ${Math.round(m.hype * 100)}%`}><input id="m-h" type="range" min={0} max={1} step={0.05} value={m.hype} onChange={(e) => { setHypeTouched(true); setM({ ...m, hype: Number(e.target.value) }); }} /></Field>
            </div>
            <Field id="m-s" label="Sinopse"><textarea id="m-s" style={{ minHeight: 80 }} value={m.synopsis} onChange={(e) => setM({ ...m, synopsis: e.target.value })} /></Field>
            <label className="row"><input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={m.premiere} onChange={(e) => setM({ ...m, premiere: e.target.checked })} /> Grande estreia</label>
            <button className="btn primary" onClick={addMovie}>Salvar filme</button>
          </section>
        </>
      )}
      {toast}
    </>
  );
}
