import { useMemo, useState } from 'react';
import { Field, useToast } from './ui';
import { todayISO } from '../domain/dates';
import type { ISODate } from '../domain/dates';
import { CAUSES, explainFeedback, makeFeedback } from '../domain/feedback';
import { applyFeedback, dayStress, levelOf, moviesIndex, verdictOf } from '../domain/stress';
import type { Level3 } from '../domain/types';
import { useStore } from '../store';

const LEVELS: { id: Level3; label: string }[] = [
  { id: 'baixa', label: 'Baixa' },
  { id: 'normal', label: 'Normal' },
  { id: 'alta', label: 'Alta' },
];
const HOURS = Array.from({ length: 14 }, (_, i) => i + 10);

function Segmented({ label, value, onChange }: { label: string; value: Level3 | ''; onChange: (v: Level3 | '') => void }) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="sub">{label}</span>
      <div className="tabs">
        {LEVELS.map((l) => (
          <button key={l.id} type="button" aria-pressed={value === l.id} onClick={() => onChange(value === l.id ? '' : l.id)}>{l.label}</button>
        ))}
      </div>
    </div>
  );
}

/** Feedback do dia: nota real, horários do pico, vendas, causas e observação. Alimenta o aprendizado. */
export function FeedbackForm({ initialDate }: { initialDate: ISODate }) {
  const { state, update } = useStore();
  const [toast, say] = useToast();
  const today = todayISO();
  const [date, setDate] = useState<ISODate>(initialDate);
  const [actual, setActual] = useState(50);
  const [peakHours, setPeakHours] = useState<number[]>([]);
  const [causes, setCauses] = useState<string[]>([]);
  const [ticket, setTicket] = useState<Level3 | ''>('');
  const [snack, setSnack] = useState<Level3 | ''>('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<string[]>([]);

  const idx = useMemo(() => moviesIndex(state.movies), [state.movies]);
  const predicted = dayStress(state.sessions, date, idx, state.model).score;
  const verdict = verdictOf(predicted, actual);
  const existing = state.feedback.find((f) => f.date === date);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  // Causas que "explicam" o erro aparecem primeiro.
  const causeList = [...CAUSES].sort((a, b) => Number(verdict === 'superestimou' ? !a.raises : a.raises) < Number(verdict === 'superestimou' ? !b.raises : b.raises) ? 1 : -1);

  const submit = () => {
    if (existing) return say('Esse dia já tem feedback registrado.');
    const fb = makeFeedback({ date, actual, note, peakHours, causes, ticketSales: ticket || undefined, snackSales: snack || undefined }, state.sessions, state.movies, state.model);
    setLines(explainFeedback(fb, state.sessions, state.movies, state.model).lines);
    update((s) => ({ ...s, feedback: [...s.feedback, fb], model: applyFeedback(s.model, fb, s.sessions, moviesIndex(s.movies)) }));
    say(`Registrado: previsto ${fb.predicted}, real ${fb.actual} — ${verdictOf(fb.predicted, fb.actual)}. O modelo aprendeu com isso.`);
    setPeakHours([]); setCauses([]); setTicket(''); setSnack(''); setNote('');
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="form-grid cols">
        <Field id={`fb-date-${initialDate}`} label="Dia">
          <input id={`fb-date-${initialDate}`} type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </Field>
        <Field id={`fb-actual-${initialDate}`} label={`Estresse real: ${actual} (${levelOf(actual)}) — previsto ${predicted}`}>
          <input id={`fb-actual-${initialDate}`} type="range" min={0} max={100} value={actual} onChange={(e) => setActual(Number(e.target.value))} />
        </Field>
      </div>
      <p className="sub">Previsão {verdict === 'acertou' ? 'acertou (±15)' : verdict === 'subestimou' ? 'ficou abaixo do real' : 'ficou acima do real'}.</p>

      <div className="field" role="group" aria-label="Horários do pico real">
        <span className="sub">Em quais horários foi o pico? (opcional)</span>
        <div className="row">
          {HOURS.map((h) => (
            <button key={h} type="button" className="btn small" aria-pressed={peakHours.includes(h)} style={peakHours.includes(h) ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : undefined} onClick={() => setPeakHours(toggle(peakHours, h))}>{h}h</button>
          ))}
        </div>
      </div>

      <div className="form-grid cols">
        <Segmented label="Venda presencial de ingressos" value={ticket} onChange={setTicket} />
        <Segmented label="Venda avulsa de bomboniere" value={snack} onChange={setSnack} />
      </div>

      <div className="field" role="group" aria-label="O que aconteceu">
        <span className="sub">O que aconteceu? (marque o que se aplica)</span>
        <div className="row">
          {causeList.map((c) => (
            <button key={c.id} type="button" className="btn small" aria-pressed={causes.includes(c.id)} style={causes.includes(c.id) ? { background: 'var(--accent)', color: 'var(--accent-ink)' } : undefined} onClick={() => setCauses(toggle(causes, c.id))}>{c.label}</button>
          ))}
        </div>
      </div>

      <Field id={`fb-note-${initialDate}`} label="O que deu errado / observações (opcional)">
        <textarea id={`fb-note-${initialDate}`} style={{ minHeight: 80 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex.: lotou do nada às 19h, só 2 caixas abertos" />
      </Field>
      <button className="btn primary" onClick={submit} disabled={!!existing}>{existing ? 'Feedback deste dia já registrado' : 'Registrar feedback'}</button>
      {lines.length > 0 && (
        <div className="card" role="status" style={{ background: 'var(--surface-2, transparent)' }}>
          <strong>O que o Pico aprendeu</strong>
          <ul>{lines.map((l, i) => <li key={i} className="sub">{l}</li>)}</ul>
        </div>
      )}
      {toast}
    </div>
  );
}
