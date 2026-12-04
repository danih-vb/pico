import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Field, PageHead, confirmAction, useToast } from '../components/ui';
import { addDays, todayISO } from '../domain/dates';
import type { ISODate } from '../domain/dates';
import { statusFor } from '../domain/schedule';
import { isBought } from '../domain/scheduleRules';
import {
  FALTA_REASONS, NO_RECEIPT_LABEL, PUNCH_LABELS, adjustMessage, analyzeDay, cinemaWeek, fmtDur, monthRange, normalizeSlots, periodTotals,
} from '../domain/timeclock';
import type { DayClock, DayKind, NoReceiptReason, Punch } from '../domain/timeclock';
import { deleteImage, loadImage, saveImage } from '../images';
import { uid, useStore } from '../store';

const wd = (d: ISODate) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(`${d}T12:00:00Z`).getUTCDay()];
const br = (d: ISODate) => `${d.slice(8)}/${d.slice(5, 7)}`;

function Thumb({ id, onRemove }: { id: string; onRemove?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  useEffect(() => {
    let u: string | null = null;
    let live = true;
    void loadImage(id).then((b) => { if (b && live) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { live = false; if (u) URL.revokeObjectURL(u); };
  }, [id]);
  if (!url) return <span className="muted">imagem não encontrada neste aparelho</span>;
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
      <img src={url} alt="Comprovante" style={{ height: big ? 'auto' : 56, maxWidth: big ? '100%' : 56, objectFit: 'cover', borderRadius: 8, cursor: 'zoom-in' }} onClick={() => setBig(!big)} />
      {onRemove && <button className="btn small" onClick={onRemove} aria-label="Remover imagem">×</button>}
    </span>
  );
}

function Attach({ onFile, label }: { onFile: (f: File) => void; label: string }) {
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; };
  return (
    <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
      <label className="btn small" style={{ cursor: 'pointer' }}>
        📷 {label}
        <input type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      </label>
      <label className="btn small ghost" style={{ cursor: 'pointer' }}>
        Galeria
        <input type="file" accept="image/*" hidden onChange={pick} />
      </label>
    </span>
  );
}


function DayEditor({ date, onClose }: { date: ISODate; onClose: () => void }) {
  const { state, update } = useStore();
  const [toast, say] = useToast();
  const dc: DayClock = state.clock[date] ?? { punches: [] };
  const sched = statusFor(date, state.schedule) === 'off' ? 'off' : 'work';
  const bought = isBought(state.schedule, date);
  const an = analyzeDay(date, dc, bought ? 'off' : sched, state.clockCfg, todayISO(), bought);
  const punches = normalizeSlots(dc.punches);

  const patch = (fn: (d: DayClock) => DayClock) => update((s) => ({ ...s, clock: { ...s.clock, [date]: fn(s.clock[date] ?? { punches: [] }) } }));
  // cada batida fica na sua posição (entrada, ida, volta, saída): dá para lançar só as que existem
  const setPunch = (id: string, p: Partial<Punch>) => patch((d) => ({ ...d, punches: normalizeSlots(d.punches).map((x) => (x.id === id ? { ...x, ...p } : x)) }));
  const attach = async (id: string, f: File) => {
    const imgId = `p-${uid()}`;
    await saveImage(imgId, f);
    setPunch(id, { imageId: imgId, noReceipt: undefined });
    say('Imagem guardada neste aparelho.');
  };
  const setKind = (kind: DayKind | '') => patch((d) => ({ ...d, kind: kind || undefined }));
  const attachJust = async (f: File) => {
    const imgId = `j-${uid()}`;
    await saveImage(imgId, f);
    patch((d) => ({ ...d, justification: { reason: d.justification?.reason ?? '', ...d.justification, imageId: imgId } }));
  };
  const msg = adjustMessage(date, dc, state.myName);

  return (
    <section className="card">
      {toast}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>{wd(date)} {br(date)} · {an.kind === 'folga' ? 'folga' : an.kind === 'falta' ? 'falta' : 'trabalho'}</h2>
        <button className="btn small" onClick={onClose}>‹ Voltar</button>
      </div>

      <Field id="kind" label="Situação do dia">
        <select id="kind" value={dc.kind ?? ''} onChange={(e) => setKind(e.target.value as DayKind | '')}>
          <option value="">Como na escala ({sched === 'off' ? 'folga' : 'trabalho'})</option>
          <option value="trabalho">Trabalhei (mesmo na folga)</option>
          <option value="folga">Folga</option>
          <option value="falta">Falta</option>
        </select>
      </Field>

      {an.kind === 'falta' && (
        <div className="card inner">
          <Field id="fr" label="Motivo da falta">
            <select id="fr" value={dc.justification?.reason ?? ''} onChange={(e) => patch((d) => ({ ...d, justification: { ...d.justification, reason: e.target.value } }))}>
              <option value="">Escolha…</option>
              {FALTA_REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <Field id="ft" label="Detalhes (opcional)"><textarea id="ft" value={dc.justification?.text ?? ''} onChange={(e) => patch((d) => ({ ...d, justification: { reason: d.justification?.reason ?? '', ...d.justification, text: e.target.value } }))} /></Field>
          <div>{dc.justification?.imageId ? <Thumb id={dc.justification.imageId} onRemove={() => { void deleteImage(dc.justification!.imageId!); patch((d) => ({ ...d, justification: { ...d.justification!, imageId: undefined } })); }} /> : <Attach label="Fotografar atestado/documento" onFile={(f) => void attachJust(f)} />}</div>
        </div>
      )}

      {an.kind !== 'falta' && an.kind !== 'folga' || dc.punches.length > 0 || dc.kind === 'trabalho' ? (
        <div className="stack">
          {punches.map((p, i) => (
            <div key={p.id} className="card inner" style={{ display: 'grid', gap: 6 }}>
              <strong>{PUNCH_LABELS[i] ?? `Batida ${i + 1}`}</strong>
              {p.note && <span className="sub">{p.note}</span>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input aria-label={`Horário ${PUNCH_LABELS[i]}`} type="time" value={p.time} onChange={(e) => setPunch(p.id, { time: e.target.value })} style={{ width: 120 }} />
                {p.imageId ? <Thumb id={p.imageId} onRemove={() => { void deleteImage(p.imageId!); setPunch(p.id, { imageId: undefined }); }} /> : <Attach label="Fotografar comprovante" onFile={(f) => void attach(p.id, f)} />}
              </div>
              {!p.imageId && (
                <select aria-label="Sem comprovante" value={p.noReceipt ?? ''} onChange={(e) => setPunch(p.id, { noReceipt: (e.target.value || undefined) as NoReceiptReason | undefined })}>
                  <option value="">Sem comprovante? Justifique…</option>
                  {(Object.keys(NO_RECEIPT_LABEL) as NoReceiptReason[]).map((k) => <option key={k} value={k}>{NO_RECEIPT_LABEL[k]}</option>)}
                </select>
              )}
            </div>
          ))}
        </div>
      ) : null}

      <div className="card inner">
        <strong>Total do dia: {fmtDur(an.workedMin)}</strong>
        {an.targetMin > 0 && <span className="muted"> · meta {fmtDur(an.targetMin)} · saldo {fmtDur(an.balanceMin)}</span>}
        {an.status === 'folga' && <div className="muted">Folga: justificada automaticamente.</div>}
        {an.status === 'folga_trabalhada' && <div className="muted">Trabalhou na folga: tudo conta como hora extra.</div>}
      </div>

      {an.alerts.map((a) => <div key={a} className="callout warn" role="alert"><Icon name="alerta" size={18} /> {a}</div>)}

      {(dc.punches.some((p) => p.noReceipt === 'esqueceu_bater') || an.status === 'incompleto') && (
        <div className="card inner">
          <strong>Pedir ajuste à gerência</strong>
          <textarea readOnly value={msg} style={{ minHeight: 120 }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => { void navigator.clipboard?.writeText(msg); patch((d) => ({ ...d, adjust: { ...d.adjust, requestedAt: todayISO() } })); say('Texto copiado. Marcado como pedido.'); }}>Copiar e marcar como pedido</button>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={!!dc.adjust?.done} onChange={(e) => patch((d) => ({ ...d, adjust: { ...d.adjust, done: e.target.checked, doneAt: e.target.checked ? todayISO() : undefined } }))} />
              A gerência já ajustou
            </label>
          </div>
        </div>
      )}

      {state.clock[date] && <button className="btn danger" onClick={() => { if (confirmAction('Apagar os registros deste dia?')) { dc.punches.forEach((p) => p.imageId && void deleteImage(p.imageId)); update((s) => { const c = { ...s.clock }; delete c[date]; return { ...s, clock: c }; }); onClose(); } }}>Apagar o dia</button>}
    </section>
  );
}

export function ClockPage() {
  const { state, update } = useStore();
  const today = todayISO();
  const [mode, setMode] = useState<'semana' | 'mes' | 'periodo'>('semana');
  const [ref, setRef] = useState<ISODate>(today);
  const [custom, setCustom] = useState<{ from: ISODate; to: ISODate }>({ from: addDays(today, -13), to: today });
  const [openDay, setOpenDay] = useState<ISODate | null>(null);

  const range = mode === 'semana' ? cinemaWeek(ref) : mode === 'mes' ? monthRange(ref) : custom;
  const scheduledOf = (d: ISODate) => (statusFor(d, state.schedule) === 'off' ? 'off' : 'work');
  const boughtOf = (d: ISODate) => isBought(state.schedule, d);
  const tot = useMemo(() => periodTotals(state.clock, range.from, range.to, scheduledOf, state.clockCfg, today, boughtOf), [state.clock, state.schedule, state.clockCfg, range.from, range.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = mode === 'semana' ? 7 : 30;

  if (openDay) return <><PageHead title="Ponto" /><DayEditor date={openDay} onClose={() => setOpenDay(null)} /></>;

  const label: Record<string, string> = { ok: 'completo', incompleto: 'incompleto', sem_registro: 'sem registro', folga: 'folga', folga_trabalhada: 'extra na folga', folga_comprada: 'folga comprada', antes: '', falta_justificada: 'falta justificada', falta: 'falta', futuro: '', em_andamento: 'em andamento' };
  const mark = (s: string) => (s === 'ok' || s === 'folga' || s === 'falta_justificada' || s === 'folga_comprada' ? 'ok' : s === 'futuro' || s === 'em_andamento' || s === 'antes' ? '' : 'alerta');

  return (
    <>
      <PageHead title="Ponto" sub="Batidas, comprovantes e horas. As imagens ficam só neste aparelho." />
      <div role="tablist" className="seg" style={{ display: 'flex', gap: 6 }}>
        {(['semana', 'mes', 'periodo'] as const).map((m) => <button key={m} role="tab" aria-selected={mode === m} className={`btn small${mode === m ? ' primary' : ''}`} onClick={() => setMode(m)}>{m === 'semana' ? 'Semana' : m === 'mes' ? 'Mês' : 'Período'}</button>)}
      </div>
      {mode === 'periodo' ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <input aria-label="De" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          <input aria-label="Até" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="btn small" onClick={() => setRef(addDays(ref, -step))} aria-label="Anterior">‹</button>
          <strong>{br(range.from)} – {br(range.to)}</strong>
          <button className="btn small" onClick={() => setRef(addDays(ref, step))} aria-label="Próximo">›</button>
        </div>
      )}

      <section className="card">
        <div style={{ fontSize: 28, fontWeight: 700 }}>{fmtDur(tot.workedMin)}</div>
        <div className="muted">trabalhadas · meta {fmtDur(tot.targetMin)} · saldo {fmtDur(tot.balanceMin)}</div>
        <div className="muted">{tot.daysWorked} dias trabalhados · {tot.folgas} folgas · {tot.faltasJustificadas} faltas justificadas · {tot.faltas} faltas</div>
      </section>

      {tot.alerts.length > 0 && (
        <section className="card" role="alert">
          <strong>Pendências ({tot.alerts.length})</strong>
          {tot.alerts.slice(0, 6).map((a, i) => <div key={i}><button className="btn small" onClick={() => setOpenDay(a.date)}>{br(a.date)}</button> {a.text}</div>)}
        </section>
      )}

      <ul className="list">
        {tot.days.map((d) => (
          <li key={d.date}>
            <button className="row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpenDay(d.date)}>
              <span style={{ minWidth: 70 }}>{wd(d.date)} {br(d.date)}</span>
              <span style={{ flex: 1 }}>{d.workedMin > 0 ? fmtDur(d.workedMin) : '—'} <span className="muted">{label[d.status]}</span></span>
              {mark(d.status) === 'ok' && <Icon name="ok" size={18} />}
              {mark(d.status) === 'alerta' && <Icon name="alerta" size={18} />}
            </button>
          </li>
        ))}
      </ul>

      <section className="card">
        <strong>Carga diária</strong>
        <Field id="dm" label="Minutos por dia de trabalho (padrão 440 = 7h20)">
          <input id="dm" type="number" min={60} max={720} value={state.clockCfg.dailyMin} onChange={(e) => update((s) => ({ ...s, clockCfg: { ...s.clockCfg, dailyMin: Number(e.target.value) || 440 } }))} />
        </Field>
        <Field id="sd" label="Primeiro dia com registros (antes dele não gera pendência)">
          <input id="sd" type="date" value={state.clockCfg.startDate ?? ''} onChange={(e) => update((s) => ({ ...s, clockCfg: { ...s.clockCfg, startDate: e.target.value || undefined } }))} />
        </Field>
      </section>
    </>
  );
}
