import { useState } from 'react';
import { useAuth } from '../auth';
import { Field, Fold, PageHead, useToast } from '../components/ui';
import { can } from '../domain/auth';
import { todayISO } from '../domain/dates';
import { RESTOCK_ITEMS } from '../domain/panorama';
import { LEVEL_LABEL, STOCK_AREAS, needsRestock, orderText } from '../domain/stock';
import type { StockArea, StockItem, StockLevel } from '../domain/stock';
import { uid, useStore } from '../store';

export function StockPage() {
  const { state, update } = useStore();
  const { user } = useAuth();
  const [toast, say] = useToast();
  const edit = !user || can(user.role, 'stockEdit');
  const who = user?.name ?? '';
  const today = todayISO();
  const [label, setLabel] = useState('');
  const [area, setArea] = useState<StockArea>('Outros');
  const done = state.restock[today] ?? [];

  const patch = (id: string, p: Partial<StockItem>) =>
    update((s) => ({ ...s, stock: s.stock.map((i) => (i.id === id ? { ...i, ...p, updated: new Date().toISOString(), by: who } : i)) }));
  const setLevel = (i: StockItem, level: StockLevel) => patch(i.id, { level, ordered: level === 'ok' ? false : i.ordered });
  const toggle = (id: string) => update((s) => {
    const cur = s.restock[today] ?? [];
    return { ...s, restock: { ...s.restock, [today]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] } };
  });

  const todo = needsRestock(state.stock);
  const text = orderText(state.stock);

  return (
    <>
      <PageHead title="Estoque" sub={edit ? 'Marque o que está baixo ou acabou. A lista de reposição se monta sozinha.' : 'Somente leitura: quem atualiza é a líder do estoque.'} />

      <section className="card" aria-labelledby="h-rep">
        <h2 id="h-rep">Repor ({todo.length})</h2>
        {todo.length === 0 ? <p className="muted">Tudo certo por enquanto.</p> : (
          <ul className="list">
            {todo.map((i) => (
              <li key={i.id} className="item">
                <div className="stack">
                  <strong>{i.label}</strong>
                  <span className="sub">{LEVEL_LABEL[i.level]}{i.note ? ` · ${i.note}` : ''}{i.ordered ? ' · pedido feito' : ''}</span>
                </div>
                {edit && <button className="btn small" onClick={() => patch(i.id, { ordered: !i.ordered })}>{i.ordered ? 'Desfazer pedido' : 'Pedido feito'}</button>}
              </li>
            ))}
          </ul>
        )}
        {todo.length > 0 && <button className="btn small" onClick={async () => { try { await navigator.clipboard.writeText(text); say('Lista copiada.'); } catch { say('Não consegui copiar.'); } }}>Copiar lista para pedir</button>}
      </section>

      {STOCK_AREAS.map((a) => {
        const items = state.stock.filter((i) => i.area === a);
        if (!items.length) return null;
        return (
          <Fold key={a} title={<>{a} <span className="muted">· {items.filter((i) => i.level !== 'ok').length} para repor</span></>} open={items.some((i) => i.level !== 'ok')}>
            <ul className="list">
              {items.map((i) => (
                <li key={i.id} className="item">
                  <div className="stack" style={{ flex: 1, minWidth: 180 }}>
                    <strong>{i.label}</strong>
                    {edit
                      ? <input aria-label={`Observação de ${i.label}`} placeholder="observação (opcional)" value={i.note ?? ''} onChange={(e) => patch(i.id, { note: e.target.value })} />
                      : i.note && <span className="sub">{i.note}</span>}
                    {i.updated && <span className="sub">Atualizado {new Date(i.updated).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}{i.by ? ` por ${i.by}` : ''}</span>}
                  </div>
                  <div className="tabs" role="group" aria-label={`Nível de ${i.label}`}>
                    {(['ok', 'baixo', 'falta'] as StockLevel[]).map((l) => (
                      <button key={l} aria-pressed={i.level === l} disabled={!edit} onClick={() => setLevel(i, l)}>{LEVEL_LABEL[l]}</button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </Fold>
        );
      })}

      <Fold title={<>Checklist do dia <span className="muted">· {done.length}/{RESTOCK_ITEMS.length}</span></>}>
        {RESTOCK_ITEMS.map((it) => (
          <label key={it.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <input type="checkbox" checked={done.includes(it.id)} disabled={!edit} onChange={() => toggle(it.id)} />
            <span><strong>{it.label}</strong><br /><span className="muted">{it.hint}</span></span>
          </label>
        ))}
      </Fold>

      {edit && (
        <Fold title="Adicionar item">
          <div className="form-grid cols">
            <Field id="st-l" label="Nome do item"><input id="st-l" value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
            <Field id="st-a" label="Área"><select id="st-a" value={area} onChange={(e) => setArea(e.target.value as StockArea)}>{STOCK_AREAS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          </div>
          <button className="btn" onClick={() => { if (!label.trim()) return say('Informe o nome.'); update((s) => ({ ...s, stock: [...s.stock, { id: uid(), label: label.trim(), area, level: 'ok' }] })); setLabel(''); }}>Adicionar</button>
        </Fold>
      )}
      {toast}
    </>
  );
}
