import { useMemo, useState } from 'react';
import { Field, Fold, PageHead, useToast } from '../components/ui';
import { addDays, formatLong, todayISO } from '../domain/dates';
import { brl } from '../domain/pricing';
import { avgPopcornPrice, learnPopcorn, normalizePopcorn, popcornPlan } from '../domain/popcorn';
import type { PopcornFeedback } from '../domain/popcorn';
import { useStore } from '../store';

const LEFT: { id: PopcornFeedback['leftover']; label: string }[] = [
  { id: 'sobrou', label: 'Sobrou pipoca' },
  { id: 'ok', label: 'Na medida' },
  { id: 'faltou', label: 'Faltou pipoca' },
];

export function PopcornPage() {
  const { state, update } = useStore();
  const [toast, say] = useToast();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const pop = normalizePopcorn(state.popcorn);
  const plan = useMemo(() => popcornPlan(state.sessions, date, state.movies, pop.config, state.prices), [state.sessions, state.movies, state.prices, date, pop.config]);

  const [left, setLeft] = useState<PopcornFeedback['leftover']>('ok');
  const [sold, setSold] = useState('');
  const [rev, setRev] = useState('');
  const [made, setMade] = useState('');
  const [sweetLeft, setSweetLeft] = useState<PopcornFeedback['leftover']>('ok');
  const [saltyLeft, setSaltyLeft] = useState<PopcornFeedback['leftover']>('ok');
  const [note, setNote] = useState('');
  const existing = pop.feedback.find((f) => f.date === date);

  const setCfg = (patch: Partial<typeof pop.config>) => update((s) => ({ ...s, popcorn: { ...normalizePopcorn(s.popcorn), config: { ...normalizePopcorn(s.popcorn).config, ...patch } } }));

  const submit = () => {
    if (existing) return say('Esse dia já tem feedback de pipoca.');
    if (plan.totalPortions === 0) return say('Sem sessões nesse dia para comparar.');
    const before = pop.config.attach;
    const r = learnPopcorn(pop, { date, leftover: left, portionsSold: sold ? Number(sold) : undefined, batchesMade: made ? Number(made) : undefined, sweetLeft, saltyLeft, revenue: rev ? Number(rev.replace(',', '.')) : undefined, note }, plan, state.sessions);
    update((s) => ({ ...s, popcorn: r.state }));
    say(`Aprendi: pipoca por pessoa ${before.toFixed(2)} → ${r.state.config.attach.toFixed(2)}.`);
    setSold(''); setRev(''); setMade(''); setNote(''); setLeft('ok'); setSweetLeft('ok'); setSaltyLeft('ok');
  };

  return (
    <>
      <PageHead title="Pipoca" sub="Melhores horários para estourar, quantas panelas e a receita esperada. Aprende com o seu feedback." />
      <div className="row">
        <button className="btn small" onClick={() => setDate(addDays(date, -1))} aria-label="Dia anterior">‹</button>
        <input type="date" aria-label="Data" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ width: 'auto' }} />
        <button className="btn small" onClick={() => setDate(addDays(date, 1))} aria-label="Próximo dia">›</button>
        <button className="btn small" onClick={() => setDate(today)}>Hoje</button>
      </div>

      <section className="card" aria-labelledby="pp-r">
        <h2 id="pp-r">{formatLong(date)}</h2>
        {plan.slots.length === 0 ? (
          <p className="muted">Sem sessões nesse dia. <a href="#sessoes">Adicionar ou atualizar</a></p>
        ) : (
          <>
            <div className="row between">
              <span><strong>{plan.totalPortions}</strong> porções no dia · <strong>{plan.totalBatches + plan.sweet.batches}</strong> panelas ({plan.cornKg} kg de milho)</span>
              <strong>{brl(plan.totalRevenue)}</strong>
            </div>
            <p className="sub">Receita estimada só de pipoca (sem combos e bebidas), com o preço médio da tabela. Vai melhorando com o seu feedback.</p>
            <h3>Pipoca salgada: melhores horas para estourar</h3>
            <ol>
              {plan.best.filter((s) => s.batches > 0).map((s) => (
                <li key={s.time}>Entrada às <strong>{s.time}</strong>: {s.portions} porções ({s.batches} {s.batches === 1 ? 'panela' : 'panelas'}) — estourar às <strong>{s.startAt}</strong></li>
              ))}
            </ol>
            {plan.sweet.portions > 0 && (
              <p className="banner info">
                <strong>Pipoca doce:</strong> ~{plan.sweet.portions} porções no dia, cerca de <strong>{plan.sweet.batches} {plan.sweet.batches === 1 ? 'panela' : 'panelas'}</strong>. Ela é servida fria: faça no começo do expediente e vá repondo (manual: completar a capacidade da vitrine).
              </p>
            )}
            <h3>Plano do dia</h3>
            <ul className="list">
              {plan.slots.map((s) => (
                <li key={s.time} className="item">
                  <div className="stack">
                    <strong>{s.time}–{s.time.replace(/(\d+):(\d+)/, (_, h, m) => `${String(Number(h) + (m === '30' ? 1 : 0)).padStart(2, '0')}:${m === '30' ? '00' : '30'}`)}</strong>
                    <span className="sub">{s.from.join(' · ')}</span>
                  </div>
                  <div className="stack" style={{ textAlign: 'right' }}>
                    <span>{s.portions} porções · {s.batches ? `${s.batches} ${s.batches === 1 ? 'panela' : 'panelas'}` : 'sem panela nova (estoque)'}</span>
                    <span className="sub">{s.startAt ? `estourar às ${s.startAt} · ` : ''}{brl(s.revenue)}</span>
                  </div>
                </li>
              ))}
            </ul>
            <p className="sub">Só se começa a estourar {pop.config.startOffsetMin} min depois do início da entrada (entra 13:30 → estourar 13:40). Pipoca pronta e não vendida é descartada em até {pop.config.shelfMin} min.</p>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="pp-f">
        <h2 id="pp-f">Como foi? (ensina o Pico)</h2>
        <div className="tabs" role="group" aria-label="Sobrou ou faltou">
          {LEFT.map((l) => <button key={l.id} aria-pressed={left === l.id} onClick={() => setLeft(l.id)}>{l.label}</button>)}
        </div>
        <div className="form-grid cols">
          <Field id="pp-sl" label="Pipoca salgada">
            <select id="pp-sl" value={saltyLeft} onChange={(e) => setSaltyLeft(e.target.value as PopcornFeedback['leftover'])}>{LEFT.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
          </Field>
          <Field id="pp-dl" label="Pipoca doce">
            <select id="pp-dl" value={sweetLeft} onChange={(e) => setSweetLeft(e.target.value as PopcornFeedback['leftover'])}>{LEFT.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
          </Field>
          <Field id="pp-made" label="Panelas salgadas que você fez (opcional)"><input id="pp-made" inputMode="numeric" value={made} onChange={(e) => setMade(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field id="pp-sold" label="Porções vendidas no dia (opcional)"><input id="pp-sold" inputMode="numeric" value={sold} onChange={(e) => setSold(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field id="pp-rev" label="Receita de pipoca em R$ (opcional)"><input id="pp-rev" inputMode="decimal" value={rev} onChange={(e) => setRev(e.target.value.replace(/[^\d.,]/g, ''))} /></Field>
        </div>
        <Field id="pp-note" label="Observação (opcional)"><input id="pp-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex.: sala 3 lotou e a pipoca acabou às 19h" /></Field>
        <button className="btn primary" onClick={submit} disabled={!!existing}>{existing ? 'Feedback deste dia já registrado' : 'Registrar'}</button>
        <p className="sub">Prioridade do aprendizado: porções vendidas, panelas feitas, receita, sobrou/faltou. Doce × salgada ajusta a mistura. Já aprendi com {pop.config.samples} dia(s).</p>
      </section>

      <Fold title={<strong>Ajustes da pipoca</strong>}>
        <div className="form-grid cols">
          <Field id="pc-a" label={`Porções por pessoa (aprendido: ${pop.config.attach.toFixed(2)})`}>
            <input id="pc-a" type="number" step="0.05" min={0.05} max={1.5} value={pop.config.attach} onChange={(e) => setCfg({ attach: Math.max(0.05, Number(e.target.value) || 0.3) })} />
          </Field>
          <Field id="pc-s" label={`Parte de pipoca doce (aprendido: ${Math.round(pop.config.sweetShare * 100)}%)`}>
            <input id="pc-s" type="number" step="0.05" min={0.05} max={0.6} value={pop.config.sweetShare} onChange={(e) => setCfg({ sweetShare: Math.min(0.6, Math.max(0.05, Number(e.target.value) || 0.25)) })} />
          </Field>
          <Field id="pc-b" label="Porções por panela salgada (1 kg de milho)">
            <input id="pc-b" type="number" min={1} value={pop.config.portionsPerBatch} onChange={(e) => setCfg({ portionsPerBatch: Math.max(1, Number(e.target.value) || 16) })} />
          </Field>
          <Field id="pc-bd" label="Porções por panela doce">
            <input id="pc-bd" type="number" min={1} value={pop.config.sweetPortionsPerBatch} onChange={(e) => setCfg({ sweetPortionsPerBatch: Math.max(1, Number(e.target.value) || 12) })} />
          </Field>
          <Field id="pc-p" label={`Preço médio por porção (0 = tabela: ${brl(avgPopcornPrice(state.prices))})`}>
            <input id="pc-p" type="number" min={0} step="0.5" value={pop.config.avgTicket} onChange={(e) => setCfg({ avgTicket: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
          <Field id="pc-l" label="Estourar X min depois do início da entrada">
            <input id="pc-l" type="number" min={0} max={30} value={pop.config.startOffsetMin} onChange={(e) => setCfg({ startOffsetMin: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
        </div>
        <p className="sub">Os valores iniciais (16 porções por panela salgada, 12 por doce, 0,30 por pessoa, 25% de doce) são chutes. Conte quantas porções uma panela rende de verdade e ajuste aqui; o resto o feedback acerta com o tempo.</p>
      </Fold>
      {toast}
    </>
  );
}
