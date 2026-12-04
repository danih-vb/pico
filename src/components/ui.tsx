import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { LEVEL_LABEL, levelOf } from '../domain/stress';
import { Icon } from './Icon';
import type { Session } from '../domain/types';

export function Badge({ score }: { score: number }) {
  const lvl = levelOf(score);
  return (
    <span className={`badge lvl-${lvl}`}>
      <Icon name={`nivel-${lvl}`} size={22} />
      {LEVEL_LABEL[lvl]} · {score}
    </span>
  );
}

export function Meter({ score }: { score: number }) {
  const lvl = levelOf(score);
  return (
    <div className={`lvl-${lvl}`}>
      <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label="Nível de estresse previsto">
        <span style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

export function Field({ label, children, id }: { label: string; children: ReactNode; id: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

export function PageHead({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}

/** Mensagem curta e temporária (feedback visível de que a ação funcionou). */
export function useToast(): [ReactNode, (msg: string) => void] {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  return [msg ? <div className="toast" role="status">{msg}</div> : null, setMsg];
}

export function confirmAction(text: string): boolean {
  return window.confirm(text);
}

/** Versão e etiquetas da sessão (Dublado, Legendado, 3D, Infinity Vision, Últimos lugares…). */
export function SessionChips({ s }: { s: Pick<Session, 'version' | 'tags'> }) {
  const tags = s.tags ?? [];
  if (!s.version && tags.length === 0) return null;
  return (
    <span className="chips">
      {s.version && <span className="chip">{s.version}</span>}
      {tags.map((t) => <span key={t} className={`chip ${/3d|infinity/i.test(t) ? 'tech' : /últimos|ultimos/i.test(t) ? 'warn' : ''}`}>{t}</span>)}
    </span>
  );
}

/** Seção que abre e fecha — esconde o que não é urgente e deixa a tela limpa. */
export function Fold({ title, children, open }: { title: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details className="fold" open={open}>
      <summary>{title}</summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
