import { RosterCard, SundayOffNote } from '../components/RosterCard';
import { useState } from 'react';
import { useAuth } from '../auth';
import { can } from '../domain/auth';
import { Field, Fold, PageHead, confirmAction, useToast } from '../components/ui';
import { compressImage } from '../components/image';
import { MONTHS, addDays, diffDays, dow, endOfMonth, formatLong, startOfMonth, todayISO } from '../domain/dates';
import type { ISODate } from '../domain/dates';
import { monthSummary, setOverride, statusFor, withAnchor } from '../domain/schedule';
import { buyOff, checkMonth, decideSwap, isBought, requestSwap, swapMessage, toggleMonthOff, unbuyOff } from '../domain/scheduleRules';
import { uid } from '../store';
import type { Assignment, Role } from '../domain/types';
import { useStore } from '../store';

const initials = (a?: Assignment) => (!a ? '' : a.role === 'caixa' ? `C${a.caixa ?? ''}` : a.role === 'apoio' ? 'AP' : '··');

export function SchedulePage() {
  const { state, update } = useStore();
  const [toast, say] = useToast();
  const today = todayISO();
  const [cursor, setCursor] = useState<ISODate>(startOfMonth(today));
  const [sel, setSel] = useState<ISODate>(today);
  const [swapWith, setSwapWith] = useState('');
  const cfg = state.schedule;
  const { user } = useAuth();
  const role0 = user?.role ?? 'admin';
  const canRoster = can(role0, 'editRoster');
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const [withWho, setWithWho] = useState('');
  const monthKey0 = cursor.slice(0, 7);
  const monthly = cfg.monthly?.[monthKey0];
  const warns = monthly ? checkMonth(monthly.off, monthKey0) : [];

  const shiftMonth = (n: number) => {
    const [y, m] = cursor.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setCursor(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`);
  };

  const days = diffDays(endOfMonth(cursor), cursor) + 1;
  const blanks = dow(cursor);
  const summary = monthSummary(cursor, cfg);
  const [, cm] = cursor.split('-').map(Number);

  const selStatus = statusFor(sel, cfg);
  const a = state.assignments[sel];
  const [role, setRole] = useState<Role>('caixa');
  const [caixa, setCaixa] = useState('');
  const [note, setNote] = useState('');

  const pick = (d: ISODate) => {
    if (editing) { update((st) => ({ ...st, schedule: toggleMonthOff(st.schedule, d) })); return; }
    setSel(d);
    const cur = state.assignments[d];
    setRole(cur?.role ?? 'caixa');
    setCaixa(cur?.caixa ?? '');
    setNote(cur?.note ?? '');
    setSwapWith('');
  };

  const saveAssignment = (photo?: string) =>
    update((s) => ({
      ...s,
      assignments: { ...s.assignments, [sel]: { role, caixa: role === 'caixa' ? caixa : undefined, note: note || undefined, photo: photo ?? s.assignments[sel]?.photo } },
    }));

  const onPhoto = async (file?: File) => {
    if (!file) return;
    try {
      const data = await compressImage(file);
      saveAssignment(data);
      say('Foto anexada.');
    } catch (e) {
      say((e as Error).message);
    }
  };

  const doRequest = () => {
    if (!swapWith) return say('Escolha o outro dia da troca.');
    const other = statusFor(swapWith, cfg);
    if (selStatus === other) return say('A troca precisa ser entre um dia de trabalho e uma folga.');
    const [toOff, toWork] = selStatus === 'work' ? [sel, swapWith] : [swapWith, sel];
    const r = requestSwap(cfg, { id: uid(), today, toWork, toOff, withWho, reason });
    if (r.error) return say(r.error);
    update((st) => ({ ...st, schedule: r.cfg }));
    setSwapWith(''); setReason(''); setWithWho('');
    say('Pedido criado. A escala só muda quando a gerência autorizar.');
  };
  const swaps = [...(cfg.swaps ?? [])].sort((x, y) => (x.status === 'pedida' ? -1 : 1) - (y.status === 'pedida' ? -1 : 1) || y.createdAt.localeCompare(x.createdAt));
  const decide = (id: string, st: 'autorizada' | 'negada' | 'cancelada') => {
    const who = st === 'cancelada' ? '' : window.prompt('Quem decidiu (nome da gerência)?', st === 'autorizada' ? '' : '') ?? '';
    if (st !== 'cancelada' && !who.trim()) return say('Informe quem autorizou/negou.');
    update((state0) => ({ ...state0, schedule: decideSwap(state0.schedule, id, st, who.trim(), today) }));
  };

  return (
    <>
      <PageHead title="Escala" sub="Escala 5x2 do mês, folgas compradas e trocas com autorização." />

      <SundayOffNote />
      <RosterCard />

      <Fold title="Ciclo automático (usado quando não há escala do mês)">
        <div className="form-grid cols">
          <Field id="s-work" label="Dias de trabalho seguidos">
            <input id="s-work" type="number" min={1} max={14} value={cfg.work} onChange={(e) => update((s) => ({ ...s, schedule: { ...s.schedule, work: Math.max(1, Number(e.target.value) || 1) } }))} />
          </Field>
          <Field id="s-off" label="Dias de folga seguidos">
            <input id="s-off" type="number" min={1} max={7} value={cfg.off} onChange={(e) => update((s) => ({ ...s, schedule: { ...s.schedule, off: Math.max(1, Number(e.target.value) || 1) } }))} />
          </Field>
          <Field id="s-anchor" label="Uma folga real (primeiro dia dela)">
            <input id="s-anchor" type="date" value={cfg.configured ? cfg.anchorOff : ''} onChange={(e) => e.target.value && update((s) => ({ ...s, schedule: withAnchor(s.schedule, e.target.value) }))} />
          </Field>
        </div>
        {!cfg.configured && <p className="banner">Informe uma folga real acima e o app calcula todas as outras.</p>}
        <p className="muted">Ao mudar a folga real, os ajustes e trocas anteriores são limpos.</p>
      </Fold>

      <section className="card" aria-labelledby="h-cal">
        <div className="row between">
          <button className="btn small" onClick={() => shiftMonth(-1)} aria-label="Mês anterior">‹</button>
          <h2 id="h-cal">{MONTHS[cm - 1]} {cursor.slice(0, 4)}</h2>
          <button className="btn small" onClick={() => shiftMonth(1)} aria-label="Próximo mês">›</button>
        </div>
        <p className="muted">{summary.workDays} dias de trabalho · {summary.offDays} folgas{summary.adjusted ? ` · ${summary.adjusted} ajustado(s)` : ''}{(cfg.bought ?? []).filter((d) => d.startsWith(monthKey0)).length ? ` · ${(cfg.bought ?? []).filter((d) => d.startsWith(monthKey0)).length} comprada(s)` : ''}</p>
        {monthly ? <p className="sub">Escala do mês: {monthly.source === 'papel' ? 'copiada do papel' : 'deduzida dos pontos — confira'}.</p> : <p className="banner">Sem escala do mês. Toque em “Marcar as folgas do papel” e toque nos dias com X.</p>}
        {canRoster && <div className="row"><button className={`btn small${editing ? ' primary' : ''}`} aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Pronto' : 'Marcar as folgas do papel'}</button></div>}
        {editing && <p className="sub">Toque nos dias marcados com X na escala do papel (a folga do domingo também).</p>}
        {warns.map((w) => <div key={w} className="callout warn" role="alert">{w}</div>)}
        <div className="cal" role="grid" aria-label="Calendário da escala">
          {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((l, i) => <div key={i} className="dh" aria-hidden="true">{l}</div>)}
          {Array.from({ length: blanks }, (_, i) => <div key={`b${i}`} className="day empty" />)}
          {Array.from({ length: days }, (_, i) => {
            const d = addDays(cursor, i);
            const st = statusFor(d, cfg);
            return (
              <button
                key={d}
                className={`day ${st} ${d === today ? 'today' : ''} ${d === sel ? 'sel' : ''}`}
                onClick={() => pick(d)}
                aria-label={`${formatLong(d)}: ${st === 'off' ? 'folga' : 'trabalho'}${cfg.overrides[d] ? ' (ajustado)' : ''}${isBought(cfg, d) ? ' (folga comprada)' : ''}`}
                aria-pressed={d === sel}
              >
                <span>{i + 1}</span>
                <small>{isBought(cfg, d) ? 'comprada' : st === 'off' ? 'folga' : initials(state.assignments[d])}{cfg.overrides[d] ? '*' : ''}</small>
              </button>
            );
          })}
        </div>
        <p className="muted">* = ajuste manual/troca. Letras: C = caixa, AP = apoio.</p>
      </section>

      <section className="card" aria-labelledby="h-day">
        <h2 id="h-day">{formatLong(sel)}</h2>
        <p>Status: <strong className={`status-${selStatus}`}>{selStatus === 'off' ? 'Folga' : 'Trabalho'}</strong></p>
        {isBought(cfg, sel) && <p className="sub">Folga comprada: você trabalha e recebe por este dia.</p>}
        <div className="row">
          {(selStatus === 'off' || isBought(cfg, sel)) && (
            isBought(cfg, sel)
              ? <button className="btn small" onClick={() => update((st) => ({ ...st, schedule: unbuyOff(st.schedule, sel) }))}>Desfazer folga comprada</button>
              : <button className="btn small" onClick={() => { update((st) => ({ ...st, schedule: buyOff(st.schedule, sel) })); say('Folga comprada: o dia virou trabalho.'); }}>Folga comprada (vou trabalhar)</button>
          )}
        </div>

        <h3>Pedir troca de folga</h3>
        <p className="sub">Toda troca precisa de pedido e autorização. {selStatus === 'off' ? 'Este dia (folga) passaria a ser trabalho; escolha o dia de trabalho que viraria folga.' : 'Este dia (trabalho) viraria folga; escolha a folga que passaria a ser trabalho.'}</p>
        <div className="form-grid cols">
          <Field id="sw-d" label="Outro dia da troca"><input id="sw-d" type="date" value={swapWith} onChange={(e) => setSwapWith(e.target.value)} /></Field>
          <Field id="sw-w" label="Trocou com quem? (opcional)"><input id="sw-w" value={withWho} onChange={(e) => setWithWho(e.target.value)} /></Field>
          <Field id="sw-r" label="Motivo (opcional)"><input id="sw-r" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </div>
        <button className="btn small" onClick={doRequest}>Criar pedido de troca</button>

        {canRoster && (
          <Fold title="Ajuste direto (gerência)">
            <p className="sub">Muda o dia sem pedido, para correções da escala. Para trocas, use o pedido acima.</p>
            <button className="btn small" onClick={() => update((st) => ({ ...st, schedule: setOverride(st.schedule, sel, selStatus === 'off' ? 'work' : 'off') }))}>
              Marcar como {selStatus === 'off' ? 'trabalho' : 'folga'}
            </button>
          </Fold>
        )}

        {selStatus === 'work' && (
          <>
            <h3>Função do dia</h3>
            <div className="form-grid cols">
              <Field id="a-role" label="Função">
                <select id="a-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  <option value="caixa">Caixa</option>
                  <option value="apoio">Apoio</option>
                  <option value="outro">Outra</option>
                </select>
              </Field>
              {role === 'caixa' && (
                <Field id="a-caixa" label="Qual caixa?">
                  <input id="a-caixa" value={caixa} onChange={(e) => setCaixa(e.target.value)} placeholder="ex.: 2" />
                </Field>
              )}
              <Field id="a-note" label="Observação">
                <input id="a-note" value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
            </div>
            <div className="row">
              <button className="btn primary" onClick={() => { saveAssignment(); say('Função salva.'); }}>Salvar função</button>
              <label className="btn" style={{ cursor: 'pointer' }}>
                📷 Tirar foto da escala
                <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(e) => onPhoto(e.target.files?.[0])} />
              </label>
              <label className="btn ghost" style={{ cursor: 'pointer' }}>
                Escolher da galeria
                <input className="sr-only" type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files?.[0])} />
              </label>
              {a && (
                <button className="btn danger" onClick={() => confirmAction('Remover a função deste dia?') && update((s) => { const x = { ...s.assignments }; delete x[sel]; return { ...s, assignments: x }; })}>
                  Remover
                </button>
              )}
            </div>
            {a?.photo && <img src={a.photo} alt="Foto da escala anexada" style={{ maxWidth: '100%', borderRadius: 12 }} />}
            <p className="muted">A foto fica guardada junto do dia para consulta. A leitura automática do texto da foto não está incluída nesta versão.</p>
          </>
        )}
      </section>
      {swaps.length > 0 && (
        <section className="card" aria-labelledby="h-sw">
          <h2 id="h-sw">Pedidos de troca</h2>
          <ul className="list">
            {swaps.map((r) => (
              <li key={r.id} className="item">
                <div className="stack" style={{ flex: 1 }}>
                  <strong>Folga de {r.toWork.slice(8)}/{r.toWork.slice(5, 7)} → {r.toOff.slice(8)}/{r.toOff.slice(5, 7)}</strong>
                  <span className="sub">{r.status === 'pedida' ? 'Aguardando autorização' : r.status === 'autorizada' ? `Autorizada${r.decidedBy ? ` por ${r.decidedBy}` : ''} em ${r.decidedAt?.split('-').reverse().join('/')}` : r.status === 'negada' ? `Negada${r.decidedBy ? ` por ${r.decidedBy}` : ''}` : 'Cancelada'}{r.withWho ? ` · com ${r.withWho}` : ''}{r.reason ? ` · ${r.reason}` : ''}</span>
                </div>
                {r.status === 'pedida' && (
                  <div className="row">
                    <button className="btn small" onClick={async () => { try { await navigator.clipboard.writeText(swapMessage(r, state.myName)); say('Texto copiado.'); } catch { say('Não consegui copiar.'); } }}>Copiar pedido</button>
                    {canRoster && <button className="btn small primary" onClick={() => decide(r.id, 'autorizada')}>Autorizada</button>}
                    {canRoster && <button className="btn small" onClick={() => decide(r.id, 'negada')}>Negada</button>}
                    <button className="btn small danger" onClick={() => decide(r.id, 'cancelada')}>Cancelar</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="sub">A escala só muda depois de “Autorizada”. Autorizar aqui registra a decisão da gerência; não substitui a autorização formal.</p>
        </section>
      )}
      {toast}
    </>
  );
}
