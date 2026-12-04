import { useMemo, useState } from 'react';
import { Fold, PageHead } from '../components/ui';
import { CARDS, DUVIDAS, QUESTIONS, RULES } from '../data/treino';
import { todayISO } from '../domain/dates';
import { DAILY_GOAL, answerQuestion, badges, buildDaily, levelInfo, liveStreak, mastered, normalizeTraining, shuffledOptions, weakThemes } from '../domain/training';
import type { Question } from '../domain/training';
import { normTitle } from '../domain/titles';
import { useStore } from '../store';

type Tab = 'quiz' | 'estudar' | 'consulta' | 'duvidas';

const ok = { background: 'color-mix(in srgb, var(--ok) 18%, var(--surface))', borderColor: 'var(--ok)' } as const;
const bad = { background: 'color-mix(in srgb, var(--crit) 16%, var(--surface))', borderColor: 'var(--crit)' } as const;

function Header() {
  const { state } = useStore();
  const t = normalizeTraining(state.training);
  const today = todayISO();
  const lv = levelInfo(t.xp);
  const done = t.today.date === today ? t.today.done.length : 0;
  const streak = liveStreak(t, today);
  return (
    <section className="card hero" aria-label="Seu progresso">
      <div className="row between">
        <div>
          <strong>{lv.name}</strong> <span className="sub">· {t.xp} XP{lv.to !== null ? ` (faltam ${lv.to - t.xp} para o próximo nível)` : ''}</span>
        </div>
        <span className="badge" title="Dias seguidos cumprindo a meta">🔥 {streak} {streak === 1 ? 'dia' : 'dias'}</span>
      </div>
      <div className="meter" role="progressbar" aria-label="Nível" aria-valuenow={Math.round(lv.progress * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${lv.progress * 100}%` }} /></div>
      <div className="row between">
        <span className="sub">Meta de hoje: {Math.min(done, DAILY_GOAL)}/{DAILY_GOAL}</span>
        <span className="sub">{mastered(t)} de {QUESTIONS.length} dominadas</span>
      </div>
      <div className="meter" role="progressbar" aria-label="Meta diária" aria-valuenow={Math.min(done, DAILY_GOAL)} aria-valuemin={0} aria-valuemax={DAILY_GOAL}><span style={{ width: `${(Math.min(done, DAILY_GOAL) / DAILY_GOAL) * 100}%` }} /></div>
    </section>
  );
}

function Quiz() {
  const { state, update } = useStore();
  const today = todayISO();
  const t0 = normalizeTraining(state.training);
  const doneNow = t0.today.date === today ? t0.today.done : [];
  // fila do dia fixada na abertura (as respostas mudam as caixas e embaralhariam a ordem)
  const [extra, setExtra] = useState(0);
  const [queueIds, setQueueIds] = useState<string[]>(() => {
    const target = Math.max(0, DAILY_GOAL - doneNow.length);
    return buildDaily(QUESTIONS, t0, today, DAILY_GOAL + doneNow.length).filter((q) => !doneNow.includes(q.id)).slice(0, target).map((q) => q.id);
  });
  const [picked, setPicked] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ gained: number; goal: boolean; levelUp: boolean } | null>(null);
  const [session, setSession] = useState({ right: 0, total: 0 });

  const byId = useMemo(() => new Map(QUESTIONS.map((q) => [q.id, q])), []);
  const q: Question | undefined = queueIds.map((id) => byId.get(id)).find((x): x is Question => !!x && !doneNow.includes(x.id));
  const opts = useMemo(() => (q ? shuffledOptions(q, today) : []), [q, today]);

  const choose = (original: number) => {
    if (!q || picked !== null) return;
    const r = answerQuestion(t0, q, original, today);
    update((s) => ({ ...s, training: r.state }));
    setPicked(original);
    setFeedback({ gained: r.xpGained, goal: r.goalReached, levelUp: r.levelUp });
    setSession((x) => ({ right: x.right + (r.correct ? 1 : 0), total: x.total + 1 }));
  };
  const next = () => { setPicked(null); setFeedback(null); };
  const more = () => {
    const have = new Set([...doneNow, ...queueIds]);
    const add = buildDaily(QUESTIONS, t0, today, 40).filter((x) => !have.has(x.id)).slice(0, 10).map((x) => x.id);
    setQueueIds((ids) => [...ids, ...add]);
    setExtra((e) => e + 1);
  };

  if (!q) {
    return (
      <section className="card" aria-live="polite">
        <h2>{session.total > 0 ? 'Treino do dia concluído! 🎉' : 'Nada pendente por agora'}</h2>
        {session.total > 0 && <p>Você acertou <strong>{session.right}</strong> de {session.total} nesta rodada. As erradas voltam amanhã para revisão.</p>}
        <p className="muted">Quer treinar mais? As perguntas extras também rendem XP.</p>
        <button className="btn primary" onClick={more}>Mais 10 perguntas{extra ? ` (rodada ${extra + 1})` : ''}</button>
      </section>
    );
  }

  const answered = picked !== null;
  const position = Math.min(doneNow.length + (answered ? 0 : 1), Math.max(DAILY_GOAL, doneNow.length + 1));
  return (
    <section className="card" aria-labelledby="qz">
      <div className="row between">
        <span className="badge">{q.tema}</span>
        <span className="sub">Pergunta {position}</span>
      </div>
      <h2 id="qz">{q.pergunta}</h2>
      <div className="stack" role="group" aria-label="Alternativas">
        {opts.map((o) => {
          const style = !answered ? undefined : o.original === q.correta ? ok : o.original === picked ? bad : undefined;
          return (
            <button key={o.original} className="btn" style={{ textAlign: 'left', justifyContent: 'flex-start', whiteSpace: 'normal', ...style }} onClick={() => choose(o.original)} disabled={answered && o.original !== picked && o.original !== q.correta} aria-pressed={picked === o.original}>
              {o.text}
            </button>
          );
        })}
      </div>
      {answered && feedback && (
        <div className={`banner ${picked === q.correta ? 'info' : ''}`} role="status">
          <strong>{picked === q.correta ? `Certo! +${feedback.gained} XP` : `Quase. Resposta certa: ${q.opcoes[q.correta]} (+${feedback.gained} XP)`}</strong>
          <p className="sub">{q.explicacao} <em>({q.fonte})</em></p>
          {feedback.goal && <p><strong>Meta do dia batida! 🔥 Bônus de sequência.</strong></p>}
          {feedback.levelUp && <p><strong>Subiu de nível! 🎖️</strong></p>}
        </div>
      )}
      {answered && <button className="btn primary" onClick={next} autoFocus>Próxima</button>}
    </section>
  );
}

function Estudar() {
  const { state } = useStore();
  const t = normalizeTraining(state.training);
  const [q, setQ] = useState('');
  const temas = useMemo(() => [...new Set(CARDS.map((c) => c.tema))].sort((a, b) => a.localeCompare(b, 'pt-BR')), []);
  const list = CARDS.filter((c) => normTitle(`${c.tema} ${c.titulo} ${c.pontos.join(' ')}`).includes(normTitle(q)));
  const weak = weakThemes(QUESTIONS, t).slice(0, 3);
  const bs = badges(t, QUESTIONS.length);
  return (
    <>
      {weak.length > 0 && (
        <p className="banner info">Temas para reforçar: {weak.map((w) => `${w.tema} (${Math.round(w.rate * 100)}% de acerto)`).join(' · ')}</p>
      )}
      <section className="card" aria-labelledby="bd">
        <h2 id="bd">Conquistas</h2>
        <div className="row">
          {bs.map((b) => <span key={b.id} className="badge" title={b.hint} style={{ opacity: b.earned ? 1 : 0.45 }}>{b.earned ? '🏅' : '🔒'} {b.label}</span>)}
        </div>
      </section>
      <input type="search" aria-label="Buscar nos resumos" placeholder={`Buscar entre ${CARDS.length} resumos (${temas.length} temas)…`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="stack">
        {list.map((c, i) => (
          <Fold key={`${c.titulo}-${i}`} title={<><strong>{c.titulo}</strong> <span className="sub">· {c.tema}</span></>}>
            <ul>{c.pontos.map((p, j) => <li key={j}>{p}</li>)}</ul>
            <p className="sub">Fonte: {c.fonte}</p>
          </Fold>
        ))}
        {list.length === 0 && <p className="muted">Nenhum resumo encontrado.</p>}
      </div>
    </>
  );
}

const Steps = ({ items }: { items: { nome: string; passos: string[]; fonte?: string }[] }) => (
  <>
    {items.map((p) => (
      <Fold key={p.nome} title={<strong>{p.nome}</strong>}>
        <ol>{p.passos.map((x, i) => <li key={i}>{x}</li>)}</ol>
        {p.fonte && <p className="sub">Fonte: {p.fonte}</p>}
      </Fold>
    ))}
  </>
);

function Consulta() {
  const b = RULES.bilheteria;
  const o = RULES.outros;
  const conduta = (o.conduta as { proibido?: string[] } | undefined)?.proibido ?? [];
  return (
    <div className="stack">
      <p className="sub">Resumo dos manuais para consulta rápida (fora do expediente: o Manual de Conduta proíbe usar o celular durante o trabalho).</p>
      {b.meiaEntrada && (
        <Fold title={<strong>Meia-entrada: quem e com qual documento</strong>}>
          <ul>{b.meiaEntrada.map((m) => <li key={m.quem}><strong>{m.quem}:</strong> {m.documento}{m.observacoes ? ` — ${m.observacoes}` : ''}</li>)}</ul>
        </Fold>
      )}
      {b.classificacaoIndicativa && (
        <Fold title={<strong>Classificação indicativa</strong>}>
          <ul>{b.classificacaoIndicativa.map((c) => <li key={c.classificacao}><strong>{c.classificacao}:</strong> {c.regra}</li>)}</ul>
        </Fold>
      )}
      {b.moviecomMais && (
        <Fold title={<strong>Moviecom+ (níveis e Prime)</strong>}>
          {b.moviecomMais.niveis.map((n) => (
            <div key={n.nome}>
              <h3>{n.nome}</h3>
              <p className="sub">Como chegar: {n.como_atingir}{n.manter ? ` · Manter: ${n.manter}` : ''}</p>
              <ul>{n.beneficios.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          ))}
          {b.moviecomMais.observacoes?.length ? <ul>{b.moviecomMais.observacoes.map((x, i) => <li key={i}>{x}</li>)}</ul> : null}
        </Fold>
      )}
      {b.procedimentos && <Steps items={b.procedimentos} />}
      {o.bomboniere && <Steps items={o.bomboniere} />}
      {b.frasesPadrao && (
        <Fold title={<strong>Frases padrão de atendimento</strong>}>
          <ul>{b.frasesPadrao.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </Fold>
      )}
      {conduta.length > 0 && (
        <Fold title={<strong>Manual de Conduta: o que é proibido</strong>}>
          <ul>{conduta.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </Fold>
      )}
    </div>
  );
}

function Duvidas() {
  return (
    <section className="card">
      <h2>Confirmar com a gerência</h2>
      <p className="sub">Pontos em que o texto digitalizado dos manuais estava ilegível ou se contradizia. Não confie neles até confirmar.</p>
      <ul>{DUVIDAS.map((d, i) => <li key={i}><span className="sub">[{d.origem}]</span> {d.texto}</li>)}</ul>
    </section>
  );
}

export function TrainingPage() {
  const [tab, setTab] = useState<Tab>('quiz');
  return (
    <>
      <PageHead title="Treino" sub="Perguntas diárias dos manuais para fixar o conteúdo, com XP e sequência." />
      <Header />
      <div className="tabs" role="group" aria-label="Seção do treino">
        {([['quiz', 'Quiz do dia'], ['estudar', 'Estudar'], ['consulta', 'Consulta'], ['duvidas', 'Dúvidas']] as const).map(([k, l]) => (
          <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'quiz' && <Quiz />}
      {tab === 'estudar' && <Estudar />}
      {tab === 'consulta' && <Consulta />}
      {tab === 'duvidas' && <Duvidas />}
    </>
  );
}
