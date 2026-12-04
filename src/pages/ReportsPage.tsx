import { useMemo, useState } from 'react';
import { FeedbackForm } from '../components/FeedbackForm';
import { Badge, Meter, PageHead, useToast } from '../components/ui';
import { WEEKDAYS_SHORT, addDays, dow, formatBR, formatLong, todayISO, weekStart } from '../domain/dates';
import type { ISODate } from '../domain/dates';
import { causeLabel } from '../domain/feedback';
import { buildDailyReport, buildWeeklyReport, dailyReportText, weeklyReportText, windowLabel } from '../domain/report';
import type { ReportContext } from '../domain/report';
import { accuracy, COMPONENTS, levelOf, moviesIndex, verdictOf } from '../domain/stress';
import { useStore } from '../store';

type Tab = 'dia' | 'semana';

const COMP_LABEL: Record<string, string> = {
  occ: 'Ocupação', rush: 'Sessões juntas', hype: 'Expectativa de público', night: 'Horário nobre', weekend: 'Fim de semana', walk: 'Venda avulsa (histórico)', staff: 'Equipe do dia', pattern: 'Padrão de pico',
};

export function ReportsPage() {
  const { state } = useStore();
  const [toast, say] = useToast();
  const today = todayISO();
  const [tab, setTab] = useState<Tab>('dia');
  const [date, setDate] = useState<ISODate>(today);

  const ctx: ReportContext = useMemo(() => ({
    sessions: state.sessions, movies: moviesIndex(state.movies), movieList: state.movies, model: state.model,
    schedule: state.schedule, assignments: state.assignments, feedback: state.feedback,
  }), [state]);

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); say('Relatório copiado.'); } catch { say('Não consegui copiar; selecione o texto.'); }
  };

  const daily = useMemo(() => buildDailyReport(date, ctx), [date, ctx]);
  const ws = weekStart(date);
  const weekly = useMemo(() => buildWeeklyReport(ws, ctx), [ws, ctx]);
  const acc = accuracy(state.feedback);

  return (
    <>
      <PageHead title="Relatórios" sub="Onde estão os picos do dia e da semana, e como a previsão se saiu." />
      <div className="tabs" role="group" aria-label="Tipo de relatório">
        <button aria-pressed={tab === 'dia'} onClick={() => setTab('dia')}>Diário</button>
        <button aria-pressed={tab === 'semana'} onClick={() => setTab('semana')}>Semanal</button>
      </div>

      <div className="row">
        <button className="btn small" onClick={() => setDate(addDays(date, tab === 'dia' ? -1 : -7))} aria-label="Anterior">‹</button>
        <input type="date" aria-label="Data" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ width: 'auto' }} />
        <button className="btn small" onClick={() => setDate(addDays(date, tab === 'dia' ? 1 : 7))} aria-label="Próximo">›</button>
        <button className="btn small" onClick={() => setDate(today)}>Hoje</button>
      </div>

      {tab === 'dia' && (
        <>
          <section className="card" aria-labelledby="r-d">
            <div className="row between">
              <h2 id="r-d">{formatLong(date)}</h2>
              {daily.off && <span className="badge status-off">Folga</span>}
            </div>
            {daily.premieres.length > 0 && <p className="banner">Estreia hoje: <strong>{daily.premieres.map((m) => m.title).join(', ')}</strong></p>}
            {daily.stress.sessions === 0 ? (
              <p className="muted">Sem sessões cadastradas para este dia. <a href="#sessoes">Adicionar ou atualizar</a></p>
            ) : (
              <>
                <Badge score={daily.stress.score} />
                <Meter score={daily.stress.score} />
                <h3>Picos do dia</h3>
                {daily.peaks.length === 0 ? (
                  <p className="muted">Sem pico relevante{daily.busiest ? ` — maior movimento por volta das ${daily.busiest.hour}h (${daily.busiest.score}).` : '.'}</p>
                ) : (
                  <ul className="list">
                    {daily.peaks.map((p) => (
                      <li key={p.startHour} className="item">
                        <div className="stack">
                          <strong>{windowLabel(p)}</strong>
                          <span className="muted">{p.movies.join(', ') || 'sessões terminando'}</span>
                        </div>
                        <Badge score={p.score} />
                      </li>
                    ))}
                  </ul>
                )}
                <h3>Sessões que mais pesam</h3>
                <ul className="list">
                  {daily.topSessions.map((t) => (
                    <li key={t.session.id} className="item">
                      <div className="stack" style={{ flex: 1, minWidth: 200 }}>
                        <strong>{t.session.time} · {t.session.movie}</strong>
                        <span className="muted">{t.reasons.join(' · ')}</span>
                      </div>
                      <Badge score={t.score} />
                    </li>
                  ))}
                </ul>
                <div className="bars" role="list" aria-label="Estresse por hora">
                  {daily.hourly.map((h) => (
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

          {daily.feedback && (
            <section className="card" aria-labelledby="r-fb">
              <h2 id="r-fb">Como foi de verdade</h2>
              <p>Previsto <strong>{daily.feedback.predicted}</strong> · real <strong>{daily.feedback.actual}</strong> — previsão <strong>{verdictOf(daily.feedback.predicted, daily.feedback.actual)}</strong></p>
              {daily.feedback.peakHours && <p>Pico real: {daily.feedback.peakHours.map((h) => `${h}h`).join(', ')}</p>}
              {(daily.feedback.ticketSales || daily.feedback.snackSales) && <p>Ingressos presenciais: {daily.feedback.ticketSales ?? '—'} · bomboniere avulsa: {daily.feedback.snackSales ?? '—'}</p>}
              {daily.feedback.causes && <p>{daily.feedback.causes.map(causeLabel).join(' · ')}</p>}
              {daily.feedback.note && <p className="muted">“{daily.feedback.note}”</p>}
            </section>
          )}

          {!daily.feedback && date <= today && (
            <details className="card">
              <summary><strong>Registrar feedback deste dia</strong></summary>
              <div style={{ marginTop: 12 }}><FeedbackForm key={date} initialDate={date} /></div>
            </details>
          )}

          <section className="card">
            <h2>Texto para copiar</h2>
            <textarea readOnly aria-label="Relatório diário" style={{ minHeight: 180 }} value={dailyReportText(daily)} />
            <button className="btn" onClick={() => copy(dailyReportText(daily))}>Copiar relatório</button>
          </section>
        </>
      )}

      {tab === 'semana' && (
        <>
          <section className="card" aria-labelledby="r-w">
            <h2 id="r-w">Semana de {formatBR(weekly.weekStart)} a {formatBR(weekly.weekEnd)}</h2>
            {weekly.avgWorkStress === null ? (
              <p className="muted">Sem sessões cadastradas nos seus dias de trabalho desta semana.</p>
            ) : (
              <>
                <p>Estresse médio nos dias de trabalho: <Badge score={weekly.avgWorkStress} /></p>
                <p className="muted">{weekly.workDays} dias de trabalho · {weekly.hardDays} puxado(s) ou crítico(s)</p>
                {weekly.hardest && <p>Dia mais pesado: <strong>{WEEKDAYS_SHORT[dow(weekly.hardest.date)]} {formatBR(weekly.hardest.date)}</strong> ({weekly.hardest.stress.score})</p>}
                {weekly.strongestPeak && <p>Pico mais forte: <strong>{WEEKDAYS_SHORT[dow(weekly.strongestPeak.date)]} {windowLabel(weekly.strongestPeak.peak)}</strong> — {weekly.strongestPeak.peak.movies.join(', ')}</p>}
                {weekly.recurring.length > 0 && <p>Horários que se repetem: {weekly.recurring.map((s) => `${s.hour}h (${s.days} dias)`).join(', ')}</p>}
              </>
            )}
            {weekly.premieres.length > 0 && <p className="banner">Estreias na semana: {weekly.premieres.map((m) => `${m.title} (${formatBR(m.releaseDate!)})`).join(', ')}</p>}
          </section>

          <ul className="list" aria-label="Dia a dia">
            {weekly.days.map((d) => (
              <li key={d.date}>
                <button className="item" style={{ width: '100%', textAlign: 'left', cursor: 'pointer', color: 'inherit' }} onClick={() => { setDate(d.date); setTab('dia'); }}>
                  <div className="stack">
                    <strong>{WEEKDAYS_SHORT[dow(d.date)]} {formatBR(d.date)} {d.hasFeedback && <span className="muted">· feedback ✔</span>}</strong>
                    <span className="muted">{d.off ? 'Folga' : d.stress.sessions === 0 ? 'Sem sessões' : d.peaks[0] ? `Pico ${windowLabel(d.peaks[0])}` : 'Sem pico relevante'}</span>
                  </div>
                  {!d.off && d.stress.sessions > 0 ? <Badge score={d.stress.score} /> : <span className="muted">{d.off ? 'folga' : '–'}</span>}
                </button>
              </li>
            ))}
          </ul>

          {weekly.feedbackCount > 0 && (
            <section className="card">
              <h2>Previsão x realidade na semana</h2>
              <p>{weekly.verdicts.acertou} acerto(s) · {weekly.verdicts.subestimou} subestimado(s) · {weekly.verdicts.superestimou} superestimado(s) · erro médio {weekly.accuracy.meanAbsError} pts</p>
              {weekly.causes.length > 0 && <p className="muted">Causas mais citadas: {weekly.causes.slice(0, 4).map((c) => `${c.label} (${c.count}x)`).join('; ')}</p>}
            </section>
          )}

          <section className="card" aria-labelledby="r-ml">
            <h2 id="r-ml">O que o app aprendeu com você</h2>
            {acc.total === 0 ? (
              <p className="muted">Ainda sem feedback. Registre como os dias foram (em Hoje ou no relatório diário) e o modelo começa a se ajustar.</p>
            ) : (
              <>
                <p>{acc.total} dia(s) avaliados · {acc.hits} acertos · erro médio {acc.meanAbsError} pts · recompensa média {acc.avgReward}
                  {acc.trend ? ` · tendência: ${acc.trend}` : ''}</p>
                <ul className="list">
                  {COMPONENTS.map((c) => (
                    <li key={c} className="item">
                      <span>{COMP_LABEL[c]}</span>
                      <strong>×{state.model.mult[c].toFixed(2)}</strong>
                    </li>
                  ))}
                </ul>
                <p className="muted">×1,00 = peso original. Acima disso, o app descobriu que esse fator pesa mais no seu dia a dia; abaixo, que pesa menos.</p>
              </>
            )}
          </section>

          <section className="card">
            <h2>Texto para copiar</h2>
            <textarea readOnly aria-label="Relatório semanal" style={{ minHeight: 220 }} value={weeklyReportText(weekly)} />
            <button className="btn" onClick={() => copy(weeklyReportText(weekly))}>Copiar relatório</button>
          </section>
        </>
      )}
      {toast}
    </>
  );
}
