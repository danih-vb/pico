import { useEffect, useMemo } from 'react';
import { FeedbackForm } from '../components/FeedbackForm';
import { Empty, Icon } from '../components/Icon';
import { Badge, Fold, Meter, PageHead } from '../components/ui';
import { WEEKDAYS_SHORT, addDays, diffDays, dow, formatBR, formatLong, todayISO } from '../domain/dates';
import { nextDayOff, statusFor } from '../domain/schedule';
import { upcomingPremieres } from '../domain/catalog';
import { accuracy, dayStress, levelOf, moviesIndex } from '../domain/stress';
import { voucherStatus, weeklyStatus } from '../domain/vouchers';
import { SundayOffNote } from '../components/RosterCard';
import { adviseBreak, breakOptions } from '../domain/breaks';
import { entryTime, staffOnDuty } from '../domain/roster';
import { useStore } from '../store';

const go = (id: string) => {
  window.location.hash = id;
};

export function TodayPage() {
  const { state, update } = useStore();
  const today = todayISO();
  const idx = useMemo(() => moviesIndex(state.movies), [state.movies]);

  const status = statusFor(today, state.schedule);
  const firstSession = state.sessions.filter((x) => x.date === today).map((x) => x.time).sort()[0];
  const assignment = state.assignments[today];
  const nextOff = status === 'work' ? nextDayOff(addDays(today, 1), state.schedule) : null;
  const ds = dayStress(state.sessions, today, idx, state.model);
  const vs = voucherStatus(state.watch, state.vouchers, today);
  const ws = weeklyStatus(state.watch, state.vouchers, state.schedule, today);
  const acc = accuracy(state.feedback);
  const staff = staffOnDuty(state.roster[today]);
  const brk = useMemo(() => breakOptions(state.sessions, today, idx, state.model), [state.sessions, today, idx, state.model]);
  const advice = adviseBreak(brk, state.breakGoal);
  const hasSessions = state.sessions.some((x) => x.date === today);

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i);
    return { date, off: statusFor(date, state.schedule) === 'off', stress: dayStress(state.sessions, date, idx, state.model) };
  });

  // Lembretes locais (só funcionam com o app aberto — ver docs/ARQUITETURA.md).
  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const key = `pico:notified:${today}`;
    if (localStorage.getItem(key)) return;
    const msgs: string[] = [];
    if (vs.alert) msgs.push(`Você ainda tem ${vs.remaining} voucher(s) e faltam ${vs.daysLeftInMonth} dia(s) no mês.`);
    if (!ws.done && ws.date === today) msgs.push('Hoje é seu dia do filme da semana.');
    if (msgs.length) {
      new Notification('Pico', { body: msgs.join(' ') });
      localStorage.setItem(key, '1');
    }
  }, [today, vs.alert, vs.remaining, vs.daysLeftInMonth, ws.done, ws.date]);

  const premieres = upcomingPremieres(state.movies, today, 7);

  return (
    <>
      <PageHead title="Hoje" sub={formatLong(today)} />

      {!state.schedule.configured && (
        <div className="banner">
          <p><strong>Falta um passo:</strong> informe uma folga real para calcular sua escala 5x1 automaticamente.</p>
          <button className="btn primary small" style={{ marginTop: 8 }} onClick={() => go('escala')}>Configurar escala</button>
        </div>
      )}

      <SundayOffNote compact />

      {premieres.length > 0 && (
        <div className="banner info">
          <strong>Estreias à vista:</strong> {premieres.map((m) => `${m.title} (${formatBR(m.releaseDate!)})`).join(' · ')} — espere mais movimento mesmo com sala vazia no começo.
          {' '}<a href="#relatorios">Ver relatórios</a>
        </div>
      )}

      <div className="grid2">
        <section className="card" aria-labelledby="h-turno">
          <h2 id="h-turno"><Icon name={status === 'off' ? 'folga' : 'trabalho'} size={20} plain /> Seu dia</h2>
          <p className={`big ${!state.schedule.configured ? '' : status === 'off' ? 'status-off' : 'status-work'}`}>{!state.schedule.configured ? '—' : status === 'off' ? 'Folga' : 'Trabalho'}</p>
          {assignment && (
            <p>
              {assignment.role === 'caixa' ? `Caixa ${assignment.caixa ?? ''}` : assignment.role === 'apoio' ? 'Apoio' : 'Outra função'}
              {assignment.note ? ` — ${assignment.note}` : ''}
            </p>
          )}
          {status === 'work' && (
            <p className="muted">Entrada {entryTime(today, false, state.roster[today]?.entry)}{firstSession ? ` · 1ª sessão ${firstSession}` : ''}{staff !== undefined ? ` · ${staff} pessoas na escala` : ''}</p>
          )}
          {status === 'work' && !assignment && <p className="muted">Função do dia não informada. <a href="#escala">Informar</a></p>}
          {nextOff && (
            <p className="muted">
              Próxima folga: {WEEKDAYS_SHORT[dow(nextOff)]} {formatBR(nextOff)} (em {diffDays(nextOff, today)} dia{diffDays(nextOff, today) === 1 ? '' : 's'})
            </p>
          )}
        </section>

        <section className="card hero" aria-labelledby="h-stress">
          <h2 id="h-stress"><Icon name="relatorios" size={20} plain /> Estresse previsto hoje</h2>
          {ds.sessions === 0 ? (
            <Empty art="sessoes">Sem sessões cadastradas para hoje. <a href="#sessoes">Adicionar ou importar</a></Empty>
          ) : (
            <>
              <Badge score={ds.score} />
              <Meter score={ds.score} />
              <p className="muted">
                {ds.sessions} sessões{ds.peakHour !== null ? ` · pico por volta das ${String(ds.peakHour).padStart(2, '0')}h` : ''}
              </p>
              <button className="btn small accent" onClick={() => go('lancar')}>Lançar vendidos e bloqueados</button>
            </>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="h-week">
        <h2 id="h-week"><Icon name="escala" size={20} plain /> Próximos 7 dias</h2>
        <div className="bars" role="list">
          {week.map((d) => {
            const lvl = levelOf(d.stress.score);
            return (
              <div key={d.date} className="bar" role="listitem" aria-label={`${formatLong(d.date)}: ${d.off ? 'folga' : `estresse ${d.stress.score}`}`}>
                <span>{d.off ? 'folga' : d.stress.sessions ? d.stress.score : '–'}</span>
                <div className="col">
                  <i className={`lvl-${lvl}`} style={{ height: `${d.off ? 4 : Math.max(4, d.stress.score)}%`, opacity: d.off ? 0.35 : 1 }} />
                </div>
                <span>{WEEKDAYS_SHORT[dow(d.date)]}</span>
              </div>
            );
          })}
        </div>
      </section>

      <Fold title={<span className="row"><Icon name="voucher" size={20} plain /> Vouchers e filme da semana{vs.alert && <span className="chip warn">atenção</span>}</span>} open={vs.alert}>
      <div className="grid2">
        <section className={`card ${vs.alert ? 'highlight' : ''}`} aria-labelledby="h-v">
          <h2 id="h-v"><Icon name="voucher" size={20} plain /> Vouchers do mês</h2>
          <p><span className="big">{vs.remaining}</span> <span className="muted">de {state.vouchers.perMonth} disponíveis</span></p>
          {vs.alert ? (
            <p><strong>Atenção:</strong> faltam {vs.daysLeftInMonth} dia(s) para o mês acabar e eles não acumulam.</p>
          ) : (
            <p className="muted">Não acumulam para o mês seguinte.</p>
          )}
          <button className="btn small" onClick={() => go('cinema')}>Registrar uso</button>
        </section>

        <section className="card" aria-labelledby="h-w">
          <h2 id="h-w"><Icon name="filmes" size={20} plain /> Filme da semana</h2>
          {ws.done ? (
            <p>✔ Já assistido nesta semana.</p>
          ) : (
            <>
              <p>Planejado: {WEEKDAYS_SHORT[dow(ws.date)]} {formatBR(ws.date)}</p>
              {ws.conflictsWithWork && (
                <p className="muted">
                  Esse dia é de trabalho.{ws.suggestion ? ` Sugestão: ${WEEKDAYS_SHORT[dow(ws.suggestion)]} ${formatBR(ws.suggestion)} (folga).` : ''}
                </p>
              )}
            </>
          )}
          <button className="btn small" onClick={() => go('cinema')}>Ver recomendações</button>
        </section>
      </div>

      </Fold>

      {status === 'work' && hasSessions && (
        <Fold title={<span className="row"><Icon name="relogio" size={20} plain /> Intervalo de 1 hora</span>}>
          <div className="tabs" role="group" aria-label="Objetivo do intervalo">
            <button aria-pressed={state.breakGoal === 'evitar'} onClick={() => update((s) => ({ ...s, breakGoal: 'evitar' }))}>Fugir do pico</button>
            <button aria-pressed={state.breakGoal === 'apoio'} onClick={() => update((s) => ({ ...s, breakGoal: 'apoio' }))}>Ficar para apoiar</button>
          </div>
          <div className="stat-row">
            {brk.map((o) => (
              <div key={o.start} className="stat" style={o.start === advice.pick.start && !advice.tie ? { outline: '2px solid var(--accent)' } : undefined}>
                <b>{o.label}</b>
                <span><Badge score={o.score} /></span>
              </div>
            ))}
          </div>
          <p>{advice.tie ? advice.why : <><strong>Sugestão: {advice.pick.label}.</strong> {advice.why}</>}</p>
        </Fold>
      )}

      <Fold title={<span className="row"><Icon name="ok" size={20} plain /> O previsto bateu com a realidade?{acc.total > 0 && <span className="chip">{acc.hits}/{acc.total} acertos</span>}</span>}>
        <p className="muted">
          Conte como foi o dia — o app compara com a previsão e aprende.
          {acc.total > 0 && ` Erro médio ${acc.meanAbsError} pts${acc.trend ? `, ${acc.trend}` : ''}.`}
        </p>
        <FeedbackForm initialDate={today} />
      </Fold>
    </>
  );
}
