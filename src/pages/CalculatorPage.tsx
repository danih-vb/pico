import { useState } from 'react';
import { Field, PageHead } from '../components/ui';
import { brl, cartTotals, change } from '../domain/pricing';
import type { CartLine } from '../domain/pricing';
import { useStore } from '../store';

/** Avalia expressões simples (+ − × ÷ e parênteses não suportados) sem usar eval. */
export function evaluate(expr: string): number | null {
  const tokens = expr.match(/\d+\.?\d*|\.\d+|[+\-*/]/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s/g, '')) return null;
  const nums: number[] = [];
  const ops: string[] = [];
  const apply = () => {
    const b = nums.pop()!;
    const a = nums.pop()!;
    const op = ops.pop()!;
    nums.push(op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b);
  };
  const prec = (o: string) => (o === '+' || o === '-' ? 1 : 2);
  let expectNum = true;
  for (const t of tokens) {
    if (/^[+\-*/]$/.test(t)) {
      if (expectNum) {
        if (t === '-') { nums.push(0); } else return null;
      }
      while (ops.length && prec(ops[ops.length - 1]) >= prec(t)) apply();
      ops.push(t);
      expectNum = true;
    } else {
      nums.push(parseFloat(t));
      expectNum = false;
    }
  }
  if (expectNum) return null;
  while (ops.length) apply();
  const r = nums[0];
  return Number.isFinite(r) ? Math.round(r * 1e9) / 1e9 : null;
}

function BasicCalc() {
  const [expr, setExpr] = useState('');
  const [shown, setShown] = useState('0');
  const press = (k: string) => {
    if (k === 'C') { setExpr(''); setShown('0'); return; }
    if (k === '⌫') { const e = expr.slice(0, -1); setExpr(e); setShown(e || '0'); return; }
    if (k === '=') {
      const r = evaluate(expr);
      if (r === null) { setShown('Erro'); setExpr(''); return; }
      setShown(String(r).replace('.', ',')); setExpr(String(r)); return;
    }
    const e = expr + k;
    setExpr(e); setShown(e.replace(/\*/g, '×').replace(/\//g, '÷').replace(/\./g, ','));
  };
  const keys = ['C', '⌫', '/', '*', '7', '8', '9', '-', '4', '5', '6', '+', '1', '2', '3', '=', '0', '.'];
  const label = (k: string) => (k === '*' ? '×' : k === '/' ? '÷' : k === '.' ? ',' : k);
  return (
    <section className="card" aria-labelledby="h-calc">
      <h2 id="h-calc">Calculadora</h2>
      <div className="calc">
        <div className="screen" role="status" aria-live="polite">{shown}</div>
        {keys.map((k) => (
          <button key={k} className={`btn ${k === '=' ? 'primary' : ''}`} style={k === '0' ? { gridColumn: 'span 2' } : undefined} onClick={() => press(k)} aria-label={k === '⌫' ? 'Apagar' : k === 'C' ? 'Limpar' : label(k)}>{label(k)}</button>
        ))}
      </div>
    </section>
  );
}

function PriceCalc() {
  const { state } = useStore();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState('');

  const add = (id: string) => setLines((ls) => (ls.some((l) => l.itemId === id) ? ls.map((l) => (l.itemId === id ? { ...l, qty: l.qty + 1 } : l)) : [...ls, { itemId: id, qty: 1, meia: 0 }]));
  const totals = cartTotals(lines, state.prices, discount);
  const byId = new Map(state.prices.map((p) => [p.id, p]));

  return (
    <section className="card" aria-labelledby="h-pc">
      <h2 id="h-pc">Calculadora de preços</h2>
      {state.prices.every((p) => p.price === 0) && <p className="banner info">Os preços estão zerados — preencha na aba Preços para a conta fazer sentido.</p>}
      <div className="row" role="group" aria-label="Adicionar item">
        {state.prices.map((p) => <button key={p.id} className="btn small" onClick={() => add(p.id)}>+ {p.name}</button>)}
      </div>
      <ul className="list">
        {lines.map((l) => {
          const item = byId.get(l.itemId);
          if (!item) return null;
          return (
            <li key={l.itemId} className="item">
              <strong>{item.name}</strong>
              <div className="row">
                <label className="sub" htmlFor={`q-${l.itemId}`}>Qtd</label>
                <input id={`q-${l.itemId}`} type="number" min={0} style={{ width: 70 }} value={l.qty} onChange={(e) => setLines((ls) => ls.map((x) => (x.itemId === l.itemId ? { ...x, qty: Math.max(0, Number(e.target.value)) } : x)))} />
                {item.category === 'ingresso' && (
                  <>
                    <label className="sub" htmlFor={`m-${l.itemId}`}>Meia</label>
                    <input id={`m-${l.itemId}`} type="number" min={0} max={l.qty} style={{ width: 70 }} value={l.meia ?? 0} onChange={(e) => setLines((ls) => ls.map((x) => (x.itemId === l.itemId ? { ...x, meia: Math.min(x.qty, Math.max(0, Number(e.target.value))) } : x)))} />
                  </>
                )}
                <button className="btn small danger" aria-label={`Remover ${item.name}`} onClick={() => setLines((ls) => ls.filter((x) => x.itemId !== l.itemId))}>✕</button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="form-grid cols">
        <Field id="pc-d" label="Desconto (%)"><input id="pc-d" type="number" min={0} max={100} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></Field>
        <Field id="pc-p" label="Valor recebido"><input id="pc-p" type="number" min={0} step={0.01} value={paid} onChange={(e) => setPaid(e.target.value)} /></Field>
      </div>
      <p>Subtotal {brl(totals.subtotal)} · Desconto {brl(totals.discount)}</p>
      <p className="big">{brl(totals.total)}</p>
      {paid !== '' && (change(totals.total, Number(paid)) >= 0
        ? <p>Troco: <strong>{brl(change(totals.total, Number(paid)))}</strong></p>
        : <p className="lvl-critico">Faltam {brl(-change(totals.total, Number(paid)))}</p>)}
      <button className="btn" onClick={() => { setLines([]); setPaid(''); setDiscount(0); }}>Limpar</button>
    </section>
  );
}

export function CalculatorPage() {
  return (
    <>
      <PageHead title="Calculadoras" sub="Conta rápida e total de venda com meia-entrada, desconto e troco." />
      <div className="grid2">
        <BasicCalc />
        <PriceCalc />
      </div>
    </>
  );
}
