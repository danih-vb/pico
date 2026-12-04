import { useAuth } from '../auth';
import { can } from '../domain/auth';
import { useState } from 'react';
import { Icon } from './Icon';
import { Field, Fold } from './ui';
import { addDays, todayISO } from '../domain/dates';
import { deriveFromRoster, entryTime, myDay, normName, parseRosterText, staffOnDuty, sundayOff } from '../domain/roster';
import { ROSTER_SAMPLE, ROSTER_SAMPLE_NEXT } from '../domain/rosterSample';
import { useStore } from '../store';

const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const fmt = (d: string) => `${DOW[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${d.slice(8)}/${d.slice(5, 7)}`;

/** Escala semanal da equipe (como no papel). Mostra a sua função e quantas pessoas trabalham em cada dia. */
export function RosterCard() {
  const { state, update } = useStore();
  const { user } = useAuth();
  const canEdit = can(user?.role ?? 'admin', 'editRoster');
  const today = todayISO();
  const [text, setText] = useState('');
  const [name, setName] = useState(state.myName);
  const [msg, setMsg] = useState('');
  const dates = Object.keys(state.roster).sort().filter((d) => d >= addDays(today, -7));

  const apply = () => {
    const { days, errors, extras } = parseRosterText(text, Number(today.slice(0, 4)));
    const n = Object.keys(days).length;
    if (!n) return setMsg(errors[0] ?? 'Não encontrei nenhum dia. Cada dia começa com a data (ex.: "Quinta 12/11").');
    update((s) => {
      const roster = { ...s.roster, ...days };
      const r = deriveFromRoster(days, name, s.schedule, s.assignments);
      setMsg(`${n} dias lidos. ${name ? `Você aparece em ${r.found} deles.` : 'Informe seu nome para eu achar sua função e folga.'}${errors.length ? ` Avisos: ${errors.join('; ')}` : ''}`);
      const first = Object.keys(days).sort()[0];
      const hasExtras = Object.keys(extras.cleaning).length + Object.keys(extras.teams).length > 0;
      return { ...s, roster, myName: name, schedule: r.schedule, assignments: r.assignments, rosterExtras: hasExtras ? { ...s.rosterExtras, [first]: extras } : s.rosterExtras };
    });
    setText('');
  };

  return (
    <Fold title={<span className="row"><Icon name="escala" size={20} plain /> Escala da semana (equipe){dates.length > 0 && <span className="chip">{dates.length} dias</span>}</span>}>
      <p className="muted">Cole a escala que chega toda semana (modelo do papel). Eu acho a sua função e a sua folga, e uso o tamanho da equipe no cálculo de estresse.</p>
      <Field id="ro-name" label="Seu nome na escala">
        <input id="ro-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex.: Daniel" />
      </Field>
      {canEdit ? (<>
      <Field id="ro-text" label="Escala (texto)">
        <textarea id="ro-text" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Quinta 12/nov\nCx01 Isack\nCx02 Ana\nCx03 Pedro\nApoio Amanda\nFolga Barbara'} />
      </Field>
      <div className="row">
        <button className="btn primary" onClick={apply} disabled={!text.trim()}>Ler e aplicar</button>
        <button className="btn ghost" onClick={() => { setText(ROSTER_SAMPLE_NEXT); setName(name || 'Daniel'); }}>Usar escala 19–25/nov</button>
        <button className="btn ghost" onClick={() => { setText(ROSTER_SAMPLE); setName(name || 'Daniel'); }}>Usar 12–18/nov</button>
      </div>
      </>) : <p className="sub">Quem lança a escala da semana é a gerência. Aqui você só consulta.</p>}
      {msg && <p className="banner info" role="status">{msg}</p>}

      {Object.entries(state.rosterExtras).sort().slice(-1).map(([k, ex]) => (
        <div key={k} className="banner info">
          {Object.keys(ex.cleaning).length > 0 && (
            <p><strong>Limpeza do setor (semana de {fmt(k)}):</strong> {Object.entries(ex.cleaning).map(([a, p]) => `${a}: ${p}`).join(' · ')}
              {Object.entries(ex.cleaning).filter(([, p]) => normName(p) === normName(state.myName)).map(([a]) => <strong key={a}> — a sua é {a}</strong>)}</p>
          )}
          {Object.keys(ex.teams).length > 0 && <p><strong>Equipes de caixa:</strong> {Object.entries(ex.teams).map(([c, p]) => `${c}: ${p.join(' e ')}`).join(' · ')}</p>}
        </div>
      ))}

      {dates.length > 0 && (
        <ul className="list">
          {dates.map((d) => {
            const r = state.roster[d];
            const m = myDay(r, state.myName);
            const staff = staffOnDuty(r);
            return (
              <li key={d} className="item" style={{ display: 'grid' }}>
                <div className="row between">
                  <strong>{fmt(d)}{d === today ? ' · hoje' : ''}</strong>
                  <span className="chips">
                    {m.kind === 'off' && <span className="chip">Sua folga</span>}
                    {m.kind === 'cx' && <span className="chip tech">Você: {m.caixa.replace('Cx', 'Caixa ')}</span>}
                    {m.kind === 'apoio' && <span className="chip tech">Você: apoio</span>}
                    {m.kind === 'absent' && <span className="chip">Você: não consta</span>}
                    {staff !== undefined && <span className={`chip ${staff <= 3 ? 'warn' : ''}`}>{staff} pessoas</span>}
                    {m.kind !== 'off' && m.kind !== 'absent' && <span className="chip">entrada {entryTime(d)}</span>}
                  </span>
                </div>
                <p className="muted" style={{ fontSize: '.85rem' }}>
                  {Object.entries(r.cx).map(([k, v]) => `${k.replace('Cx', 'Cx')}: ${v.join('/')}`).join(' · ')}
                  {r.apoio.length ? ` · Apoio: ${r.apoio.join('/')}` : ''}
                  {r.folga.length ? ` · Folga: ${r.folga.join('/')}` : ''}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Fold>
  );
}

/** Aviso do domingo de folga do mês. */
export function SundayOffNote({ compact = false }: { compact?: boolean }) {
  const { state } = useStore();
  const today = todayISO();
  const s = sundayOff(today.slice(0, 7), state.schedule, today);
  if (s.has) {
    if (compact) return null;
    const d = s.sundays.find((x) => x.off)!.date;
    return <p className="banner info">Domingo de folga deste mês: <strong>{fmt(d)}</strong> — direito do mês garantido.</p>;
  }
  return (
    <p className="banner" role="status">
      <strong>Domingo de folga do mês:</strong> a escala 5x1 não dá nenhum domingo de folga em {today.slice(5, 7)}/{today.slice(0, 4)}.{' '}
      {s.suggestion ? `Sugestão para pedir: ${fmt(s.suggestion)} (perto de uma folga do seu ciclo, troca menor).` : 'Todos os domingos do mês já passaram: peça a compensação à gerência.'}
    </p>
  );
}
