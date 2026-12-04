import { useAuth } from '../auth';
import { PageHead } from '../components/ui';
import { can } from '../domain/auth';
import { todayISO } from '../domain/dates';
import { NEXT_ACTION, STAGE_LABEL, setLens, setStage, stageOf } from '../domain/portaria';
import { useStore } from '../store';

export function PortariaPage() {
  const { state, update } = useStore();
  const { user } = useAuth();
  const edit = !user || can(user.role, 'portariaEdit');
  const who = user?.name ?? '';
  const today = todayISO();
  const day = state.portaria[today];
  const sessions = state.sessions.filter((s) => s.date === today).sort((a, b) => a.time.localeCompare(b.time));
  const rooms = [...new Set([...state.rooms.map((r) => r.name), ...sessions.map((s) => s.room)])].filter((r) => r && r !== '—');
  const save = (fn: (d: typeof day) => NonNullable<typeof day>) => update((s) => ({ ...s, portaria: { ...s.portaria, [today]: fn(s.portaria[today]) } }));

  return (
    <>
      <PageHead title="Portaria" sub={edit ? 'Lentes e entrada/saída das salas.' : 'Somente leitura: quem registra é a portaria.'} />

      <section className="card" aria-labelledby="h-l">
        <h2 id="h-l">Lentes</h2>
        <ul className="list">
          {rooms.map((r) => {
            const l = day?.lens[r];
            return (
              <li key={r} className="item">
                <div className="stack"><strong>{r}</strong><span className="sub">{l ? `${l.on ? 'Ligada' : 'Desligada'} às ${l.at}${l.by ? ` · ${l.by}` : ''}` : 'Sem registro hoje'}</span></div>
                <div className="tabs" role="group" aria-label={`Lente da ${r}`}>
                  <button aria-pressed={!!l?.on} disabled={!edit} onClick={() => save((d) => setLens(d, r, true, who))}>Ligar</button>
                  <button aria-pressed={l ? !l.on : false} disabled={!edit} onClick={() => save((d) => setLens(d, r, false, who))}>Desligar</button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card" aria-labelledby="h-s">
        <h2 id="h-s">Sessões de hoje</h2>
        {sessions.length === 0 && <p className="muted">Nenhuma sessão hoje.</p>}
        <ul className="list">
          {sessions.map((s) => {
            const st = stageOf(day, s.id);
            const next = NEXT_ACTION[st];
            return (
              <li key={s.id} className="item">
                <div className="stack">
                  <strong>{s.time} · {s.movie}</strong>
                  <span className="sub">{s.room} · {STAGE_LABEL[st]}</span>
                </div>
                {edit && next && <button className="btn small primary" onClick={() => save((d) => setStage(d, s.id, `${s.room} ${s.time}`, next.to, who))}>{next.label}</button>}
                {edit && st !== 'aguardando' && <button className="btn small" aria-label="Voltar um passo" onClick={() => save((d) => setStage(d, s.id, `${s.room} ${s.time}`, 'aguardando', who))}>Reiniciar</button>}
              </li>
            );
          })}
        </ul>
      </section>

      {day && day.log.length > 0 && (
        <details className="fold">
          <summary>Registro do dia ({day.log.length})</summary>
          <div className="fold-body">{day.log.slice(0, 30).map((l, i) => <div key={i} className="sub">{l.at} · {l.text}{l.by ? ` (${l.by})` : ''}</div>)}</div>
        </details>
      )}
    </>
  );
}
