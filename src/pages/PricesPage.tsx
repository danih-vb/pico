import { useState } from 'react';
import { useAuth } from '../auth';
import { can } from '../domain/auth';
import { Field, PageHead, confirmAction } from '../components/ui';
import { brl } from '../domain/pricing';
import { DAY_GROUP_LABEL, NORMAL, OTHER_TICKETS, PLUS, dayGroup } from '../domain/tickets';
import type { DayGroup, TicketTech } from '../domain/tickets';
import { todayISO } from '../domain/dates';
import type { PriceItem } from '../domain/types';
import { uid, useStore } from '../store';

type Tab = 'ingressos' | 'precos' | 'meia' | 'planos';

export function PricesPage() {
  const { state, update } = useStore();
  const { user } = useAuth();
  const canEdit = can(user?.role ?? 'admin', 'editPrices');
  const [tab, setTab] = useState<Tab>('ingressos');

  return (
    <>
      <PageHead title="Preços e regras" sub="Tudo editável — preencha com a tabela real da sua unidade." />
      <div className="tabs" role="group" aria-label="Seção">
        <button aria-pressed={tab === 'ingressos'} onClick={() => setTab('ingressos')}>Ingressos</button>
        <button aria-pressed={tab === 'precos'} onClick={() => setTab('precos')}>Itens e bomboniere</button>
        <button aria-pressed={tab === 'meia'} onClick={() => setTab('meia')}>Meia-entrada</button>
        <button aria-pressed={tab === 'planos'} onClick={() => setTab('planos')}>Planos</button>
      </div>

      {!canEdit && <p className="sub">Somente consulta: preços e regras são alterados pela gerência.</p>}
      <fieldset disabled={!canEdit} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'grid', gap: 16 }}>
      {tab === 'ingressos' && <TicketTables />}

      {tab === 'precos' && <ItemsTab />}

      {tab === 'meia' && (
        <section className="card">
          <p className="banner info">Pontos de partida baseados na regra geral do Brasil (Lei 12.933/2013). Confira com o material de treinamento e ajuste.</p>
          <ul className="list">
            {state.meiaRules.map((r) => (
              <li key={r.id} className="item" style={{ display: 'grid' }}>
                <div className="row between">
                  <input aria-label="Grupo" style={{ flex: 1, minWidth: 160, fontWeight: 700 }} value={r.group} onChange={(e) => update((s) => ({ ...s, meiaRules: s.meiaRules.map((x) => (x.id === r.id ? { ...x, group: e.target.value } : x)) }))} />
                  <label className="row">
                    <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={r.allowed} onChange={(e) => update((s) => ({ ...s, meiaRules: s.meiaRules.map((x) => (x.id === r.id ? { ...x, allowed: e.target.checked } : x)) }))} />
                    <span className={r.allowed ? 'lvl-baixo' : 'lvl-critico'}>{r.allowed ? 'Pode' : 'Não pode / a definir'}</span>
                  </label>
                </div>
                <Field id={`req-${r.id}`} label="Documento / requisito">
                  <input id={`req-${r.id}`} value={r.requirement} onChange={(e) => update((s) => ({ ...s, meiaRules: s.meiaRules.map((x) => (x.id === r.id ? { ...x, requirement: e.target.value } : x)) }))} />
                </Field>
                <Field id={`note-${r.id}`} label="Observação">
                  <input id={`note-${r.id}`} value={r.note ?? ''} onChange={(e) => update((s) => ({ ...s, meiaRules: s.meiaRules.map((x) => (x.id === r.id ? { ...x, note: e.target.value } : x)) }))} />
                </Field>
                <button className="btn small danger" onClick={() => confirmAction('Excluir esta regra?') && update((s) => ({ ...s, meiaRules: s.meiaRules.filter((x) => x.id !== r.id) }))}>Excluir regra</button>
              </li>
            ))}
          </ul>
          <button className="btn" onClick={() => update((s) => ({ ...s, meiaRules: [...s.meiaRules, { id: uid(), group: 'Novo grupo', requirement: '', allowed: true }] }))}>+ Adicionar regra</button>
        </section>
      )}

      {tab === 'planos' && (
        <section className="card">
          <ul className="list">
            {state.plans.map((p) => (
              <li key={p.id} className="item" style={{ display: 'grid' }}>
                <input aria-label="Nome do plano" style={{ fontWeight: 700 }} value={p.name} onChange={(e) => update((s) => ({ ...s, plans: s.plans.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) }))} />
                <textarea aria-label="Descrição" value={p.description} onChange={(e) => update((s) => ({ ...s, plans: s.plans.map((x) => (x.id === p.id ? { ...x, description: e.target.value } : x)) }))} />
                <button className="btn small danger" onClick={() => confirmAction('Excluir este plano?') && update((s) => ({ ...s, plans: s.plans.filter((x) => x.id !== p.id) }))}>Excluir plano</button>
              </li>
            ))}
          </ul>
          <button className="btn" onClick={() => update((s) => ({ ...s, plans: [...s.plans, { id: uid(), name: 'Novo plano', description: '' }] }))}>+ Adicionar plano</button>
        </section>
      )}
      </fieldset>
    </>
  );
}

function TicketTables() {
  const now = dayGroup(todayISO());
  const groups = Object.keys(DAY_GROUP_LABEL) as DayGroup[];
  return (
    <>
      <p className="banner info">Tabela do site da Moviecom Araraquara. A linha de hoje fica destacada. Pré-estreia usa preço de fim de semana/feriado. Valores incluem ECAD.</p>
      {(['2D', '3D'] as TicketTech[]).map((tech) => (
        <section key={tech} className="card" aria-label={`Ingressos ${tech}`}>
          <h2>Sessões {tech}</h2>
          <div className="table-scroll">
            <table className="ptable">
              <thead><tr><th>Dia</th><th>Inteira</th><th>Meia</th><th>M+ Black</th><th>M+ Blue</th></tr></thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g} className={g === now ? 'now' : ''}>
                    <td>{DAY_GROUP_LABEL[g]}{g === now ? ' · hoje' : ''}</td>
                    <td>{brl(NORMAL[tech][g][0])}</td>
                    <td>{brl(NORMAL[tech][g][1])}</td>
                    <td>{brl(PLUS[tech][g][0])}</td>
                    <td>{brl(PLUS[tech][g][1])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <section className="card">
        <h2>Outras opções vistas na compra</h2>
        <ul className="list">
          {OTHER_TICKETS.map((o) => <li key={o.name} className="item"><strong>{o.name}</strong><span className="muted">{o.note}</span></li>)}
        </ul>
        <p className="muted">Quinta no Moviecom+ 2D aparece em duas linhas no site (Blue R$ 20 e R$ 18); a tabela usa 17/18. Confirme com a gerência.</p>
      </section>
    </>
  );
}

function ItemsTab() {
  const { state, update } = useStore();
  const [q, setQ] = useState('');
  const [onlyStore, setOnlyStore] = useState(true);
  const patch = (id: string, f: Partial<PriceItem>) => update((s) => ({ ...s, prices: s.prices.map((x) => (x.id === id ? { ...x, ...f, manual: true } : x)) }));
  const items = state.prices.filter((p) => p.category !== 'ingresso' && p.name.toLowerCase().includes(q.toLowerCase()) && (!onlyStore || !p.loyalty));
  const groups = new Map<string, PriceItem[]>();
  for (const p of items) groups.set(p.group ?? 'Meus itens', [...(groups.get(p.group ?? 'Meus itens') ?? []), p]);
  const hiddenLoyalty = state.prices.filter((p) => p.loyalty).length;
  return (
    <>
      <section className="card">
        <input aria-label="Buscar item" placeholder="Buscar produto…" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="row">
          <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={onlyStore} onChange={(e) => setOnlyStore(e.target.checked)} />
          <span>Só o que vale no balcão (esconde itens exclusivos Moviecom+{hiddenLoyalty ? `, ${hiddenLoyalty}` : ''})</span>
        </label>
        <p className="muted">Preço de balcão, sem taxa de serviço (a taxa existe só na compra online). Se você editar um valor, o coletor não o sobrescreve.</p>
      </section>
      {[...groups.entries()].map(([g, list]) => (
        <section key={g} className="card" aria-label={g}>
          <h2>{g} <span className="chip">{list.length}</span></h2>
          <ul className="list">
            {list.map((p) => (
              <li key={p.id} className="item" style={{ display: 'grid' }}>
                <div className="row between">
                  <input aria-label="Nome" style={{ flex: 1, minWidth: 140, fontWeight: 700 }} value={p.name} onChange={(e) => patch(p.id, { name: e.target.value })} />
                  <input aria-label={`Preço de ${p.name}`} type="number" min={0} step={0.01} style={{ width: 96 }} value={p.price} onChange={(e) => patch(p.id, { price: Number(e.target.value) })} />
                  <button className="btn small danger" aria-label={`Excluir ${p.name}`} onClick={() => confirmAction(`Excluir “${p.name}”?`) && update((s) => ({ ...s, prices: s.prices.filter((x) => x.id !== p.id) }))}>✕</button>
                </div>
                {p.detail && <p className="muted" style={{ fontSize: '.85rem' }}>{p.detail}</p>}
                <div className="chips">
                  <span className="chip">{brl(p.price)}</span>
                  {p.loyalty && <span className="chip tech">{p.loyalty}</span>}
                  {p.manual && <span className="chip warn">editado por você</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <button className="btn" onClick={() => update((s) => ({ ...s, prices: [...s.prices, { id: uid(), name: 'Novo item', category: 'bomboniere', price: 0, manual: true }] }))}>+ Adicionar item</button>
    </>
  );
}
