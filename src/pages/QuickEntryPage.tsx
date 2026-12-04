import { useMemo, useState } from 'react';
import { useAuth } from '../auth';
import { can } from '../domain/auth';
import { Badge, PageHead, confirmAction, useToast, SessionChips } from '../components/ui';
import { addDays, formatLong, minToTime, timeToMin, todayISO } from '../domain/dates';
import type { ISODate } from '../domain/dates';
import { DEFAULT_ROOMS, applyRoomToMovie, assignRoom, capacityHints, freeSeats, overbooked, roomsConfigured, suggestRoom, updateRoomEverywhere } from '../domain/rooms';
import { moviesIndex, scoreSession, sessionsOfDay } from '../domain/stress';
import type { Room, Session } from '../domain/types';
import { uid, useStore } from '../store';

const toCount = (v: string): number | null => (v === '' ? null : Math.max(0, Math.floor(Number(v)) || 0));
const hhmm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');

/** Lançamento rápido: escolher a sala e digitar só vendidos e bloqueados. */
export function QuickEntryPage() {
  const { state, update } = useStore();
  const { user } = useAuth();
  const canRooms = can(user?.role ?? 'admin', 'editRooms');
  const canSell = can(user?.role ?? 'admin', 'enterSales');
  const [toast, say] = useToast();
  const today = todayISO();
  const [date, setDate] = useState<ISODate>(today);
  const [showAll, setShowAll] = useState(false);
  const idx = useMemo(() => moviesIndex(state.movies), [state.movies]);

  const rooms = state.rooms;
  const configured = roomsConfigured(rooms);
  const hints = capacityHints(state.sessions, state.siteRooms).filter((h) => h.seats > 0);
  const day = sessionsOfDay(state.sessions, date);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const visible = date !== today || showAll ? day : day.filter((s) => timeToMin(s.time) + s.durationMin > nowMin);

  const patch = (id: string, p: Partial<Session>) =>
    update((st) => ({ ...st, sessions: st.sessions.map((x) => (x.id === id ? { ...x, ...p, updatedAt: new Date().toISOString() } : x)) }));

  const pickRoom = (s: Session, room: Room) => update((st) => ({ ...st, sessions: st.sessions.map((x) => (x.id === s.id ? { ...assignRoom(x, room), updatedAt: new Date().toISOString() } : x)) }));

  const editRoom = (id: string, p: Partial<Room>) =>
    update((st) => {
      const r = updateRoomEverywhere(st.rooms, st.sessions, id, p, todayISO());
      return { ...st, rooms: r.rooms, sessions: r.sessions };
    });

  return (
    <>
      <PageHead title="Lançar" sub="Escolha a sala e digite vendidos e bloqueados. Salva sozinho." />

      <details className="card" open={!configured}>
        <summary><strong>Salas do cinema</strong> {configured ? <span className="muted">· {rooms.length} salas, lugares fixos</span> : <span className="lvl-alto">· faltam lugares em alguma sala{canRooms ? '' : ' (peça ao administrador)'}</span>}</summary>
        <div className="stack" style={{ marginTop: 12 }}>
          <p className="muted">Os lugares de cada sala são fixos (vêm do mapa de assentos do sistema do caixa).{canRooms ? '' : ' Só o administrador altera.'}</p>
          {canRooms && hints.length > 0 && (
            <div className="banner info">
              <strong>O site informa as salas.</strong> Lotação lida do mapa de poltronas (ou, sem o mapa, o maior número de lugares livres visto):
              <ul>
                {hints.map((h) => {
                  const r = rooms.find((x) => x.name === h.room);
                  return (
                    <li key={h.room}>
                      {h.room}: <strong>{h.seats}</strong> lugares <span className="sub">({h.exact ? 'mapa de poltronas' : `${h.n} sessões olhadas`}{r && r.capacity > 0 && r.capacity !== h.seats ? `; hoje está ${r.capacity}` : ''})</span>{' '}
                      {r && r.capacity !== h.seats && <button className="btn small" onClick={() => editRoom(r.id, { capacity: h.seats })}>Usar {h.seats}</button>}
                    </li>
                  );
                })}
              </ul>
              <p className="sub">Quando vem do mapa de poltronas a lotação é exata. Sem o mapa, o número pode ficar abaixo do real: confira e ajuste.</p>
            </div>
          )}
          <ul className="list">
            {rooms.map((r) => (
              <li key={r.id} className="item">
                <input aria-label="Nome da sala" disabled={!canRooms} style={{ flex: 1, minWidth: 110 }} value={r.name} onChange={(e) => editRoom(r.id, { name: e.target.value })} />
                <input aria-label={`Lugares da ${r.name}`} disabled={!canRooms} type="number" inputMode="numeric" min={0} style={{ width: 100 }} value={r.capacity || ''} placeholder="lugares" onChange={(e) => editRoom(r.id, { capacity: toCount(e.target.value) ?? 0 })} />
                <input aria-label={`Etiqueta da ${r.name}`} disabled={!canRooms} style={{ width: 90 }} value={r.tag ?? ''} placeholder="ex.: 3D" onChange={(e) => editRoom(r.id, { tag: e.target.value || undefined })} />
                {canRooms && <button className="btn small danger" aria-label={`Remover ${r.name}`} onClick={() => confirmAction(`Remover a ${r.name}? As sessões já lançadas mantêm o nome.`) && update((st) => ({ ...st, rooms: st.rooms.filter((x) => x.id !== r.id) }))}>✕</button>}
              </li>
            ))}
          </ul>
          {canRooms && <div className="row">
            <button className="btn small" onClick={() => update((st) => ({ ...st, rooms: [...st.rooms, { id: uid(), name: `Sala ${st.rooms.length + 1}`, capacity: 0 }] }))}>+ Sala</button>
            <button className="btn small" onClick={() => update((st) => ({ ...st, rooms: DEFAULT_ROOMS.map((d) => st.rooms.find((r) => r.id === d.id) ?? d) }))}>Preset: 5 salas</button>
          </div>}
        </div>
      </details>

      <div className="row">
        <button className="btn small" onClick={() => setDate(addDays(date, -1))} aria-label="Dia anterior">‹</button>
        <input type="date" aria-label="Dia" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ width: 'auto' }} />
        <button className="btn small" onClick={() => setDate(addDays(date, 1))} aria-label="Próximo dia">›</button>
        <button className="btn small" onClick={() => setDate(today)}>Hoje</button>
        {date === today && (
          <label className="row sub">
            <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> mostrar as que já passaram
          </label>
        )}
      </div>
      <h2>{formatLong(date)}</h2>

      {day.length === 0 && (
        <div className="banner info">
          <p>Sem sessões neste dia. Rode o coletor (<code>npm run collect</code>), use <strong>Ajustes → Atualizar agora</strong> ou cadastre em <a href="#sessoes">Sessões</a>.</p>
        </div>
      )}
      {day.length > 0 && visible.length === 0 && <p className="muted">Todas as sessões de hoje já passaram. Marque “mostrar as que já passaram” para lançar o número final (ajuda o aprendizado).</p>}

      <ul className="list">
        {visible.map((s) => {
          const sc = scoreSession(s, day, idx, state.model);
          const free = freeSeats(s);
          const over = overbooked(s);
          const suggestion = !rooms.some((r) => r.name === s.room) ? suggestRoom(state.sessions, rooms, s) : null;
          const current = rooms.find((r) => r.name === s.room);
          return (
            <li key={s.id} className="card" style={{ gap: 10 }}>
              <div className="row between">
                <strong>{s.time}–{minToTime(timeToMin(s.time) + s.durationMin)} · {s.movie}</strong>
                <SessionChips s={s} />
                <Badge score={sc.score} />
              </div>

              <div className="field" role="group" aria-label={`Sala de ${s.movie} às ${s.time}`}>
                <span className="sub">Sala{suggestion && <> · última vez: <button className="btn small" onClick={() => pickRoom(s, suggestion)}>usar {suggestion.name}</button></>}</span>
                <div className="tabs">
                  {rooms.map((r) => (
                    <button key={r.id} aria-pressed={s.room === r.name} onClick={() => pickRoom(s, r)}>{r.name}{r.tag ? ` ${r.tag}` : ''}</button>
                  ))}
                </div>
              </div>

              <div className="form-grid cols">
                <div className="field">
                  <label htmlFor={`sold-${s.id}`}>Vendidos</label>
                  <input id={`sold-${s.id}`} disabled={!canSell} className="big-input" type="number" inputMode="numeric" min={0} value={s.sold ?? ''} placeholder="0" onChange={(e) => patch(s.id, { sold: toCount(e.target.value) })} />
                </div>
                <div className="field">
                  <label htmlFor={`blk-${s.id}`}>Bloqueados</label>
                  <input id={`blk-${s.id}`} disabled={!canSell} className="big-input" type="number" inputMode="numeric" min={0} value={s.blocked ?? ''} placeholder="0" onChange={(e) => patch(s.id, { blocked: toCount(e.target.value) ?? undefined })} />
                </div>
              </div>

              <div className="row between">
                <span className="sub">
                  {s.capacity > 0 ? `${s.room !== '—' ? s.room : 'Lugares'}: ${s.capacity}${free !== null ? ` · livres ${free}` : ''}` : 'Sem lugares definidos: escolha a sala (e informe os lugares dela acima)'}
                  {s.updatedAt ? ` · lançado às ${hhmm(s.updatedAt)}` : ''}
                </span>
                <span className="row">
                  {s.capacity > 0 && <button className="btn small" onClick={() => patch(s.id, { sold: Math.max(0, s.capacity - (s.blocked ?? 0)) })}>Lotada</button>}
                  {current && <button className="btn small" onClick={() => { update((st) => ({ ...st, sessions: applyRoomToMovie(st.sessions, s.date, s.movie, current) })); say(`${current.name} aplicada às sessões de ${s.movie} neste dia.`); }}>Mesma sala nas outras sessões do filme</button>}
                </span>
              </div>
              {over && <p className="lvl-critico" role="alert">Vendidos + bloqueados passa dos {s.capacity} lugares — confira os números.</p>}
            </li>
          );
        })}
      </ul>
      {toast}
    </>
  );
}
