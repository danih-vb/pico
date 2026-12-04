import { useState } from 'react';
import { useAuth } from '../auth';
import { ROLE_LABEL, can, tempPin, validPin, weakPassword } from '../domain/auth';
import type { Role } from '../domain/auth';
import { applyTheme, getTheme } from '../components/theme';
import type { Theme } from '../components/theme';
import { Field, Fold, PageHead, confirmAction, useToast } from '../components/ui';
import { WEEKDAYS_SHORT } from '../domain/dates';
import { DEMO_MOVIES, demoSessions } from '../domain/demo';
import { accuracy } from '../domain/stress';
import { peakAccuracy } from '../domain/feedback';
import { historyCSV, historyStats } from '../domain/history';
import { useStore } from '../store';

function AccessCard() {
  const { auth, user, lock, addProfile, removeProfile, changePin, resetPin, setLockMin } = useAuth();
  const [toast, say] = useToast();
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('equipe');
  const isAdmin = !user || can(user.role, 'manageUsers');

  const add = async () => {
    if (!name.trim()) return say('Informe o nome.');
    const pin = tempPin();
    await addProfile(name, role, pin, true);
    setName('');
    window.alert(`Senha temporária de ${name.trim()}: ${pin}\n\nAnote e entregue agora: ela não aparece de novo. A pessoa troca no primeiro acesso.`);
  };
  const reset = async (id: string, who: string) => {
    if (!confirmAction(`Gerar uma senha temporária nova para ${who}?`)) return;
    const pin = await resetPin(id);
    window.alert(`Nova senha temporária de ${who}: ${pin}\n\nEle será trocado no próximo acesso.`);
  };
  const mine = async () => {
    if (!user) return;
    const p = window.prompt('Nova senha (6 a 32 caracteres):') ?? '';
    if (!p) return;
    if (!validPin(p) || weakPassword(p)) return say('Senha fraca ou inválida: use 6 ou mais caracteres, sem sequências.');
    await changePin(user.id, p);
    say('Senha alterada.');
  };

  return (
    <section className="card" aria-labelledby="h-ac">
      <h2 id="h-ac">Meu acesso</h2>
      <p className="muted">
        {user ? `${user.name} · ${ROLE_LABEL[user.role]}.` : ''} A senha fica só neste aparelho e protege a tela; não é um login de servidor.
      </p>
      <div className="row">
        <button className="btn small" onClick={() => void mine()}>Trocar minha senha</button>
        <button className="btn small" onClick={lock}>Sair / bloquear</button>
      </div>
      {isAdmin && (
        <Fold title="Pessoas e permissões (administrador)">
          <ul className="list">
            {auth.profiles.map((p) => (
              <li key={p.id} className="item">
                <div className="stack"><strong>{p.name}</strong><span className="sub">{ROLE_LABEL[p.role]}{p.mustChange ? ' · senha temporária (ainda não trocou)' : ''}</span></div>
                <div className="row">
                  <button className="btn small" onClick={() => void reset(p.id, p.name)}>Senha temporária</button>
                  <button className="btn small" onClick={() => confirmAction(`Remover ${p.name}?`) && removeProfile(p.id)}>Remover</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="form-grid cols">
            <Field id="ac-n" label="Nome da nova pessoa"><input id="ac-n" value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field id="ac-r" label="Cargo">
              <select id="ac-r" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </Field>
          </div>
          <button className="btn primary" onClick={() => void add()}>Criar com senha temporária</button>
          <Field id="ac-l" label="Bloquear depois de (minutos sem usar; 0 = nunca)">
            <input id="ac-l" type="number" min={0} max={120} value={auth.lockMin} onChange={(e) => setLockMin(Number(e.target.value) || 0)} />
          </Field>
          <p className="sub">Cada aparelho guarda as próprias senhas: trocar ou resetar aqui vale só neste aparelho. Para senha única em todos os aparelhos seria preciso um servidor de login.</p>
        </Fold>
      )}
      {toast}
    </section>
  );
}

export function SettingsPage() {
  const { user } = useAuth();
  const role = user?.role ?? 'admin';
  const { state, update, reset, exportPackage, importPackage, importJSON, mergeCatalog, syncFromCollector } = useStore();
  const [toast, say] = useToast();
  const [backup, setBackup] = useState('');
  const [perm, setPerm] = useState<string>('Notification' in window ? Notification.permission : 'unsupported');
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const pickTheme = (t: Theme) => { applyTheme(t); setThemeState(t); };
  const acc = accuracy(state.feedback);
  const v = state.vouchers;
  const hs = historyStats(state.history);
  const pk = peakAccuracy(state.feedback);
  const downloadCSV = () => {
    const blob = new Blob(['\ufeff' + historyCSV(state.history)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pico-historico-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const askNotif = async () => {
    if (!('Notification' in window)) return say('Este navegador não suporta notificações.');
    setPerm(await Notification.requestPermission());
  };

  const download = async () => {
    const blob = new Blob([await exportPackage()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pico-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <PageHead title="Ajustes" sub="Vouchers, avisos, dados e backup." />

      <section className="card" aria-labelledby="h-th">
        <h2 id="h-th">Aparência</h2>
        <div className="tabs" role="group" aria-label="Tema">
          {([['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']] as const).map(([k, l]) => (
            <button key={k} aria-pressed={theme === k} onClick={() => pickTheme(k)}>{l}</button>
          ))}
        </div>
        <p className="muted">Automático segue o claro/escuro do aparelho.</p>
      </section>

      <AccessCard />

      <Fold title="Histórico guardado">
        <p className="muted">
          {hs.days === 0
            ? 'Os dias que passarem (sessões, lotação, previsão) ficam guardados aqui para sempre, mesmo depois de saírem da lista de sessões.'
            : `${hs.days} dias e ${hs.sessions} sessões guardados (de ${hs.first} a ${hs.last}). ${state.feedback.length} feedbacks.`}
          {pk.total > 0 && ` Acerto do horário do pico: ${pk.hits} de ${pk.total}.`}
        </p>
        <div className="row">
          <button className="btn small" onClick={downloadCSV} disabled={hs.days === 0}>Baixar histórico (CSV)</button>
        </div>
      </Fold>

      <Fold title="Vouchers e filme da semana">
        <div className="form-grid cols">
          <Field id="v-n" label="Vouchers por mês"><input id="v-n" type="number" min={0} value={v.perMonth} onChange={(e) => update((s) => ({ ...s, vouchers: { ...s.vouchers, perMonth: Math.max(0, Number(e.target.value)) } }))} /></Field>
          <Field id="v-a" label="Avisar quando faltarem (dias)"><input id="v-a" type="number" min={1} max={28} value={v.alertDays} onChange={(e) => update((s) => ({ ...s, vouchers: { ...s.vouchers, alertDays: Math.max(1, Number(e.target.value)) } }))} /></Field>
          <Field id="v-d" label="Dia do filme da semana (a semana do cinema vai de quinta a quarta)">
            <select id="v-d" value={v.weeklyDow} onChange={(e) => update((s) => ({ ...s, vouchers: { ...s.vouchers, weeklyDow: Number(e.target.value) } }))}>
              {WEEKDAYS_SHORT.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </Field>
        </div>
      </Fold>

      <Fold title="Notificações">
        <p>Estado: <strong>{perm === 'granted' ? 'ativadas' : perm === 'denied' ? 'bloqueadas no navegador' : perm === 'unsupported' ? 'não suportadas' : 'desativadas'}</strong></p>
        <p className="muted">Os avisos aparecem quando você abre o app (uma vez por dia). Avisos com o app fechado exigem um servidor de push — veja docs/ARQUITETURA.md.</p>
        {perm !== 'granted' && perm !== 'unsupported' && <button className="btn" onClick={askNotif}>Ativar avisos</button>}
      </Fold>

      {can(role, 'dataAdmin') && <Fold title="Dados">
        <p className="muted">Última atualização: {state.lastSync ? new Date(state.lastSync).toLocaleString('pt-BR') : 'nunca'} · {state.sessions.length} sessões · {state.movies.length} filmes · {acc.total} feedbacks{acc.total ? ` (${acc.hits} acertos)` : ''}</p>
        <div className="row">
          <button className="btn" onClick={async () => say(await syncFromCollector())}>↻ Atualizar agora</button>
          <button className="btn" onClick={() => { mergeCatalog({ sessions: demoSessions(), movies: DEMO_MOVIES }); say('Dados de exemplo carregados.'); }}>Carregar dados de exemplo</button>
          <button className="btn danger" onClick={() => confirmAction('Remover todas as sessões e filmes? (escala, notas e preços continuam)') && update((s) => ({ ...s, sessions: [], movies: [] }))}>Limpar sessões e filmes</button>
        </div>
      </Fold>}

      {can(role, 'dataAdmin') && <Fold title="Backup">
        <p className="muted">Seus dados ficam só neste aparelho. O backup leva também as fotos do ponto. Guarde o arquivo em local seguro: as fotos têm CPF.</p>
        <div className="row">
          <button className="btn" onClick={() => void download()}>⬇ Exportar backup (com fotos)</button>
          <label className="btn" style={{ cursor: 'pointer' }}>
            ⬆ Restaurar de um arquivo
            <input className="sr-only" type="file" accept="application/json,.json" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (!f) return;
              try { const n = await importPackage(await f.text()); say(`Restaurado${n ? ` com ${n} foto(s)` : ''}.`); } catch { say('Arquivo inválido.'); }
            }} />
          </label>
        </div>
        <textarea aria-label="Colar backup" placeholder="Ou cole aqui o conteúdo de um backup pequeno (sem fotos)" value={backup} onChange={(e) => setBackup(e.target.value)} />
        <div className="row">
          <button className="btn" onClick={() => { try { importJSON(backup); setBackup(''); say('Backup restaurado.'); } catch { say('Backup inválido.'); } }}>Restaurar texto</button>
          <button className="btn danger" onClick={() => confirmAction('Apagar TODOS os dados do app neste aparelho?') && reset()}>Apagar tudo</button>
        </div>
      </Fold>}
      {toast}
    </>
  );
}
