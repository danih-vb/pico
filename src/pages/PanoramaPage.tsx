import { useMemo, useState } from 'react';
import { PageHead } from '../components/ui';
import { Icon } from '../components/Icon';
import { addDays, todayISO } from '../domain/dates';
import type { ISODate } from '../domain/dates';
import { BAND_LABELS, panorama, weekOf } from '../domain/panorama';
import { needsRestock } from '../domain/stock';
import { useStore } from '../store';

const wd = (d: ISODate) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(`${d}T12:00:00Z`).getUTCDay()];
const br = (d: ISODate) => `${d.slice(8)}/${d.slice(5, 7)}`;

export function PanoramaPage() {
  const { state } = useStore();
  const today = todayISO();
  const [ref, setRef] = useState<ISODate>(today);
  const { from, to } = weekOf(ref);
  const p = useMemo(() => panorama(state.sessions, from, to), [state.sessions, from, to]);
  const maxDay = Math.max(1, ...p.days.map((d) => d.flow.people));
  const hours = Object.keys(p.byHourTotal).map(Number).sort((a, b) => a - b);
  const maxHour = Math.max(1, ...Object.values(p.byHourTotal));
  const maxBand = Math.max(1, ...p.bandTotals);

  const todayDay = p.days.find((d) => d.date === today);
  const heavy = !!todayDay && p.avg > 0 && todayDay.flow.people > p.avg * 1.2;
  const need = needsRestock(state.stock).length;

  return (
    <>
      <PageHead title="Panorama" sub="Público esperado (ingressos vendidos) e reabastecimento." />
      <div className="row">
        <button className="btn small" onClick={() => setRef(addDays(ref, -7))} aria-label="Semana anterior">‹</button>
        <strong>{br(from)} – {br(to)}</strong>
        <button className="btn small" onClick={() => setRef(addDays(ref, 7))} aria-label="Próxima semana">›</button>
        <button className="btn small" onClick={() => setRef(today)}>Esta semana</button>
      </div>

      <section className="card">
        <div style={{ fontSize: 28, fontWeight: 700 }}>{p.total.toLocaleString('pt-BR')} pessoas</div>
        <div className="muted">esperadas na semana · média {Math.round(p.avg)}/dia{p.busiest ? ` · pico ${wd(p.busiest.date)} ${br(p.busiest.date)} (${p.busiest.flow.people})` : ''}</div>
        {p.estimated > 0 && <div className="muted">{p.estimated} sessões sem vendidos entraram por estimativa ({Math.round(p.rate * 100)}% de ocupação média).</div>}
      </section>

      <section className="card">
        <strong>Por dia</strong>
        {p.days.map((d) => (
          <div key={d.date} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 52px', gap: 8, alignItems: 'center' }}>
            <span>{wd(d.date)} {br(d.date)}</span>
            <div style={{ background: 'var(--line, #ddd)', borderRadius: 6, height: 14 }}><div style={{ width: `${(d.flow.people / maxDay) * 100}%`, height: '100%', borderRadius: 6, background: 'var(--accent, #c0392b)' }} /></div>
            <span style={{ textAlign: 'right' }}>{d.flow.sessions ? d.flow.people : '—'}</span>
          </div>
        ))}
      </section>

      <section className="card">
        <strong>Por período do dia</strong>
        {BAND_LABELS.map((l, i) => (
          <div key={l} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 52px', gap: 8, alignItems: 'center' }}>
            <span>{l}</span>
            <div style={{ background: 'var(--line, #ddd)', borderRadius: 6, height: 14 }}><div style={{ width: `${(p.bandTotals[i] / maxBand) * 100}%`, height: '100%', borderRadius: 6, background: 'var(--accent, #c0392b)' }} /></div>
            <span style={{ textAlign: 'right' }}>{p.bandTotals[i]}</span>
          </div>
        ))}
      </section>

      {hours.length > 0 && (
        <section className="card">
          <strong>Por horário (semana toda)</strong>
          <div className="bars" role="list">
            {hours.map((h) => (
              <div key={h} className="bar" role="listitem" aria-label={`${h}h: ${p.byHourTotal[h]} pessoas`}>
                <span>{p.byHourTotal[h]}</span>
                <div className="col"><i style={{ height: `${Math.max(4, (p.byHourTotal[h] / maxHour) * 100)}%` }} /></div>
                <span>{h}h</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {(heavy || need > 0) && (
        <section className="card">
          <strong>Reposição</strong>
          {heavy && <div className="callout warn"><Icon name="alerta" size={18} /> Hoje é dia forte ({todayDay!.flow.people} pessoas, acima da média): reforce gelo, copos, geladeiras e xarope antes da primeira sessão.</div>}
          {need > 0 && <div className="muted">{need} {need === 1 ? 'item' : 'itens'} para repor no estoque. <a href="#estoque">Abrir Estoque</a></div>}
        </section>
      )}
    </>
  );
}
