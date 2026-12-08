import { useAuth } from '../auth';
import { can } from '../domain/auth';
import { Empty } from '../components/Icon';
import { useMemo, useState } from 'react';
import { Badge, Field, Fold, Meter, PageHead, confirmAction, useToast, SessionChips } from '../components/ui';
import { addDays, formatLong, minToTime, timeToMin, todayISO } from '../domain/dates';
import { dayStress, hourlyProfile, levelOf, moviesIndex, scoreSession, sessionsOfDay } from '../domain/stress';
import { SESSION_SORT_LABEL, filterSessions, sortSessions } from '../domain/sorting';
import type { SessionSort } from '../domain/sorting';
import type { Session } from '../domain/types';
import { uid, useStore } from '../store';

export function SessionsPage() {
  const { state, update, mergeCatalog, syncFromCollector } = useStore();
  const { user } = useAuth();
  const role = user?.role ?? 'admin';
  const canEdit = can(role, 'editSessions');
  const canRooms = can(role, 'editRooms');
  const canSell = can(role, 'enterSales');
  const [toast, say] = useToast();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const idx = useMemo(() => moviesIndex(state.movies), [state.movies]);

  const day = sessionsOfDay(state.sessions, date);
  const scored = day.map((s) => scoreSession(s, day, idx, state.model));
  const ds = dayStress(state.sessions, date, idx, state.model);
  const hours = hourlyProfile(state.sessions, date, idx, state.model).filter((h) => h.hour >= 10);

  const [sortBy, setSortBy] = useState<SessionSort>('hora');
  const [flt, setFlt] = useState({ movie: '', room: '', version: '' });
  const shown = useMemo(
    () => sortSessions(filterSessions(scored.map((x) => ({ ...x.session, _r: x })), flt), sortBy, (x) => x._r.score).map((x) => x._r),
    [scored, flt, sortBy],
  );
  const opts = (k: 'movie' | 'room' | 'version') => [...new Set(day.map((x) => x[k] ?? '').filter(Boolean))].sort();

  const [f, setF] = useState({ time: '19:00', movie: '', room: '', capacity: 0, sold: '', durationMin: 120 });
  const [otherMovie, setOtherMovie] = useState(false);
  // filmes em cartaz = os que têm sessão de hoje em diante + os do catálogo
  const inTheaters = useMemo(
    () => [...new Set([...state.sessions.filter((x) => x.date >= today).map((x) => x.movie), ...state.movies.map((m) => m.title)])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [state.sessions, state.movies, today],
  );
  const pickMovie = (title: string) => {
    if (title === '__outro') { setOtherMovie(true); setF({ ...f, movie: '' }); return; }
    setOtherMovie(false);
    const known = state.sessions.find((x) => x.movie === title);
    setF({ ...f, movie: title, durationMin: known?.durationMin ?? f.durationMin });
  };
  const pickRoom = (name: string) => {
    const r = state.rooms.find((x) => x.name === name);
    setF({ ...f, room: name, capacity: r?.capacity ?? 0 });
  };
  const [paste, setPaste] = useState('');
  const [bulkCap, setBulkCap] = useState(100);

  const add = () => {
    if (!f.movie.trim() || !f.room.trim()) return say('Escolha o filme e a sala.');
    if (f.capacity <= 0) return say('Essa sala ainda não tem lugares cadastrados: informe em Lançar → Salas do cinema (ou digite aqui).');
    if (!/^\d{2}:\d{2}$/.test(f.time)) return say('Horário no formato HH:MM.');
    const s: Session = {
      id: uid(), date, time: f.time, movie: f.movie.trim(), room: f.room.trim(),
      capacity: Math.max(0, f.capacity), sold: f.sold === '' ? null : Math.max(0, Number(f.sold)),
      durationMin: Math.max(30, f.durationMin),
    };
    update((st) => ({ ...st, sessions: [...st.sessions, s] }));
    say('Sessão adicionada.');
  };

  const importPaste = () => {
    try {
      const data = JSON.parse(paste);
      const arr: Session[] = Array.isArray(data) ? data : data.sessions ?? [];
      if (!arr.length) return say('Nenhuma sessão encontrada no JSON.');
      mergeCatalog({ sessions: arr.map((x) => ({ ...x, id: x.id ?? uid() })), movies: Array.isArray(data) ? [] : data.movies });
      setPaste('');
      say(`${arr.length} sessões importadas.`);
    } catch {
      say('JSON inválido. Veja o formato em docs/COLETA-DE-DADOS.md.');
    }
  };

  return (
    <>
      <PageHead
        title="Sessões"
        sub="Ocupação, horários e estresse previsto por sessão."
        actions={<button className="btn small" onClick={async () => say(await syncFromCollector())}>↻ Atualizar dados</button>}
      />

      <div className="row">
        <button className="btn small" onClick={() => setDate(addDays(date, -1))} aria-label="Dia anterior">‹</button>
        <input type="date" aria-label="Dia" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ width: 'auto' }} />
        <button className="btn small" onClick={() => setDate(addDays(date, 1))} aria-label="Próximo dia">›</button>
        <button className="btn small" onClick={() => setDate(today)}>Hoje</button>
      </div>

      <section className="card" aria-labelledby="h-d">
        <h2 id="h-d">{formatLong(date)}</h2>
        {day.length === 0 ? (
          <Empty art="sessoes">Nenhuma sessão neste dia. Adicione abaixo ou importe.</Empty>
        ) : (
          <>
            <Badge score={ds.score} />
            <Meter score={ds.score} />
            <div className="bars" role="list" aria-label="Estresse por hora">
              {hours.map((h) => (
                <div key={h.hour} className="bar" role="listitem" aria-label={`${h.hour}h: ${h.score}`}>
                  <span>{h.sessions ? h.score : ''}</span>
                  <div className="col"><i className={`lvl-${levelOf(h.score)}`} style={{ height: `${h.sessions ? Math.max(4, h.score) : 2}%`, opacity: h.sessions ? 1 : 0.2 }} /></div>
                  <span>{h.hour}h</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {canRooms && day.some((x) => x.estimated) && (
        <p className="banner info">
          Os horários vieram do coletor, mas <strong>lugares e vendidos são estimativas</strong>. Ajuste por sessão ou aplique um valor às estimadas do dia:{' '}
          <input aria-label="Lugares para as estimadas" type="number" min={1} style={{ width: 90, display: 'inline-block' }} value={bulkCap} onChange={(e) => setBulkCap(Number(e.target.value))} />{' '}
          <button className="btn small" onClick={() => update((st) => ({ ...st, sessions: st.sessions.map((x) => (x.date === date && x.estimated ? { ...x, capacity: Math.max(1, bulkCap) } : x)) }))}>Aplicar</button>
        </p>
      )}

      {day.length > 1 && (
        <div className="row" role="group" aria-label="Ordenar e filtrar">
          <select aria-label="Ordenar" value={sortBy} onChange={(e) => setSortBy(e.target.value as SessionSort)} style={{ width: 'auto' }}>
            {(Object.keys(SESSION_SORT_LABEL) as SessionSort[]).map((k) => <option key={k} value={k}>{SESSION_SORT_LABEL[k]}</option>)}
          </select>
          <select aria-label="Filtrar filme" value={flt.movie} onChange={(e) => setFlt({ ...flt, movie: e.target.value })} style={{ width: 'auto' }}>
            <option value="">Todos os filmes</option>{opts('movie').map((x) => <option key={x}>{x}</option>)}
          </select>
          <select aria-label="Filtrar sala" value={flt.room} onChange={(e) => setFlt({ ...flt, room: e.target.value })} style={{ width: 'auto' }}>
            <option value="">Todas as salas</option>{opts('room').map((x) => <option key={x}>{x}</option>)}
          </select>
          {opts('version').length > 0 && (
            <select aria-label="Filtrar versão" value={flt.version} onChange={(e) => setFlt({ ...flt, version: e.target.value })} style={{ width: 'auto' }}>
              <option value="">Dub. e leg.</option>{opts('version').map((x) => <option key={x}>{x}</option>)}
            </select>
          )}
        </div>
      )}

      <ul className="list">
        {shown.map(({ session: s, score, reasons }) => {
          const sellable = Math.max(0, s.capacity - (s.blocked ?? 0));
          const pct = s.sold != null && sellable > 0 ? Math.min(100, Math.round((s.sold / sellable) * 100)) : null;
          return (
            <li key={s.id} className="item">
              <div className="stack" style={{ flex: 1, minWidth: 220 }}>
                <strong>{s.time} · {s.movie}</strong>
                <SessionChips s={s} />
                <span className="muted">{s.room} · {s.sold != null ? `${s.sold}/${sellable || '?'} vendidos${pct !== null ? ` (${pct}%)` : ''}` : 'vendidos ?'}{s.available != null ? ` · ${s.available} livres` : ''}</span>
                <details className="fold inline">
                  <summary>Detalhes</summary>
                  <div className="fold-body">
                    <span className="sub">Termina {minToTime(timeToMin(s.time) + s.durationMin)} · {s.capacity || '?'} lugares{s.blocked ? ` (${s.blocked} bloqueados)` : ''}{s.estimated ? ' · lugares estimados' : ''}</span>
                    <span className="sub">{reasons.join(' · ')}</span>
                    {s.tickets && s.tickets.length > 0 && <span className="sub">{s.tickets.map((t) => `${t.name} ${t.price.toFixed(2).replace('.', ',')}`).join(' · ')}</span>}
                    <div className="row">
                      {canSell && (
                        <input
                          aria-label={`Vendidos em ${s.movie} às ${s.time}`}
                          type="number" min={0} max={s.capacity} style={{ width: 90 }}
                          value={s.sold ?? ''} placeholder="vendidos"
                          onChange={(e) => update((st) => ({ ...st, sessions: st.sessions.map((x) => (x.id === s.id ? { ...x, sold: e.target.value === '' ? null : Number(e.target.value) } : x)) }))}
                        />
                      )}
                      {canRooms && (
                        <input
                          aria-label={`Lugares em ${s.movie} às ${s.time}`}
                          type="number" min={1} style={{ width: 90 }}
                          value={s.capacity} placeholder="lugares"
                          onChange={(e) => update((st) => ({ ...st, sessions: st.sessions.map((x) => (x.id === s.id ? { ...x, capacity: Math.max(1, Number(e.target.value) || 1), estimated: false } : x)) }))}
                        />
                      )}
                      {canEdit && <button className="btn small danger" aria-label="Excluir sessão" onClick={() => confirmAction('Excluir esta sessão?') && update((st) => ({ ...st, sessions: st.sessions.filter((x) => x.id !== s.id) }))}>Excluir</button>}
                    </div>
                  </div>
                </details>
              </div>
              <Badge score={score} />
            </li>
          );
        })}
      </ul>

      {canEdit && (<>
      <Fold title={`Adicionar sessão em ${date.split('-').reverse().join('/')}`}>
        <div className="form-grid cols">
          <Field id="f-time" label="Horário"><input id="f-time" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
          <Field id="f-movie" label="Filme (em cartaz)">
            <select id="f-movie" value={otherMovie ? '__outro' : f.movie} onChange={(e) => pickMovie(e.target.value)}>
              <option value="">Escolha o filme…</option>
              {inTheaters.map((t) => <option key={t} value={t}>{t}</option>)}
              <option value="__outro">Outro (digitar)…</option>
            </select>
            {otherMovie && <input aria-label="Nome do filme" placeholder="Digite o nome do filme" value={f.movie} onChange={(e) => setF({ ...f, movie: e.target.value })} />}
          </Field>
          <Field id="f-room" label="Sala">
            <select id="f-room" value={f.room} onChange={(e) => pickRoom(e.target.value)}>
              <option value="">Escolha a sala…</option>
              {state.rooms.map((r) => <option key={r.id} value={r.name}>{r.name}{r.tag ? ` ${r.tag}` : ''}{r.capacity ? ` · ${r.capacity} lugares` : ''}</option>)}
            </select>
          </Field>
          <Field id="f-cap" label="Lugares (da sala)">
            <input id="f-cap" type="number" min={0} value={f.capacity || ''} readOnly={(state.rooms.find((r) => r.name === f.room)?.capacity ?? 0) > 0} placeholder="vem da sala" onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} />
          </Field>
          <Field id="f-sold" label="Vendidos (opcional)"><input id="f-sold" type="number" min={0} value={f.sold} onChange={(e) => setF({ ...f, sold: e.target.value })} /></Field>
          <Field id="f-dur" label="Duração (min)"><input id="f-dur" type="number" min={30} value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: Number(e.target.value) })} /></Field>
        </div>
        <button className="btn primary" onClick={add}>Adicionar</button>
      </Fold>

      <Fold title="Importar em lote (JSON)">
        <p className="muted">Cole o JSON gerado pelo coletor ou por outra fonte. Formato em docs/COLETA-DE-DADOS.md.</p>
        <textarea aria-label="JSON de sessões" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder='{"sessions":[{"date":"2026-11-14","time":"19:00","movie":"…","room":"Sala 1","capacity":120,"sold":80,"durationMin":120}]}' />
        <button className="btn" onClick={importPaste}>Importar</button>
      </Fold>
      </>)}
      {toast}
    </>
  );
}
