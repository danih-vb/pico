import { useState } from 'react';
import { Empty } from '../components/Icon';
import { Field, PageHead, confirmAction } from '../components/ui';
import { uid, useStore } from '../store';

export function NotesPage() {
  const { state, update } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const [q, setQ] = useState('');

  const notes = state.notes
    .filter((n) => (n.title + n.body).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.updated.localeCompare(a.updated));
  const open = state.notes.find((n) => n.id === openId);

  const create = () => {
    const id = uid();
    update((s) => ({ ...s, notes: [...s.notes, { id, title: 'Nova nota', body: '', updated: new Date().toISOString() }] }));
    setOpenId(id);
  };
  const patch = (id: string, p: { title?: string; body?: string }) =>
    update((s) => ({ ...s, notes: s.notes.map((n) => (n.id === id ? { ...n, ...p, updated: new Date().toISOString() } : n)) }));

  return (
    <>
      <PageHead title="Notas" sub="Procedimentos, dicas de treinamento, lembretes. Salvo automaticamente." actions={<button className="btn primary" onClick={create}>+ Nova nota</button>} />
      {open ? (
        <section className="card">
          <button className="btn small" style={{ justifySelf: 'start' }} onClick={() => setOpenId(null)}>‹ Voltar</button>
          <Field id="n-t" label="Título"><input id="n-t" value={open.title} onChange={(e) => patch(open.id, { title: e.target.value })} /></Field>
          <Field id="n-b" label="Texto"><textarea id="n-b" style={{ minHeight: 280 }} value={open.body} onChange={(e) => patch(open.id, { body: e.target.value })} /></Field>
          <button className="btn danger" onClick={() => { if (confirmAction('Excluir esta nota?')) { update((s) => ({ ...s, notes: s.notes.filter((n) => n.id !== open.id) })); setOpenId(null); } }}>Excluir nota</button>
        </section>
      ) : (
        <>
          <input aria-label="Buscar nas notas" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="list">
            {notes.length === 0 && <li><Empty art="notas">Nenhuma nota ainda.</Empty></li>}
            {notes.map((n) => (
              <li key={n.id}>
                <button className="item" style={{ width: '100%', textAlign: 'left', cursor: 'pointer', color: 'inherit' }} onClick={() => setOpenId(n.id)}>
                  <div className="stack"><strong>{n.title || 'Sem título'}</strong><span className="muted">{n.body.slice(0, 80) || 'vazia'}</span></div>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
