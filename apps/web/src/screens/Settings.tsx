import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useApi } from '../core/context.tsx';
import { useSession } from '../core/session.ts';
import { disablePush, enablePush, isPushEnabled, pushSupport, type PushSupport } from '../core/push.ts';
import { Screen } from '../ui/Screen.tsx';
import { Button } from '../ui/Button.tsx';

const NOTE: Record<Exclude<PushSupport, 'ok'>, string> = {
  'not-configured': 'As notificações do app Android ainda não estão ligadas no servidor (falta configurar o Firebase). Por enquanto, use o app pelo navegador para receber avisos.',
  'needs-install': '',
  denied: 'As notificações foram bloqueadas. Libere em Ajustes do aparelho › Central › Notificações e volte aqui.',
  unsupported: 'Este navegador não recebe notificações. No iPhone, use o Safari; no Android, o Chrome.',
};

function InstallSteps() {
  const step = { display: 'flex', gap: 10, alignItems: 'flex-start' } as const;
  const n = { width: 26, height: 26, borderRadius: 13, background: 'var(--accent)', color: 'var(--on-accent)', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 13 } as const;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span>No iPhone, as notificações só funcionam com o app instalado:</span>
      <div style={step}><span style={n}>1</span><span>No Safari, toque em <strong>Compartilhar</strong> (o quadrado com a seta para cima).</span></div>
      <div style={step}><span style={n}>2</span><span>Escolha <strong>Adicionar à Tela de Início</strong> e confirme.</span></div>
      <div style={step}><span style={n}>3</span><span>Abra a Central pelo ícone novo e volte nesta tela.</span></div>
    </div>
  );
}

export function Settings() {
  const api = useApi();
  const nav = useNavigate();
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const [support] = useState<PushSupport>(() => pushSupport());
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { void isPushEnabled().then(setEnabled).catch(() => {}); }, []);

  async function toggle() {
    setBusy(true);
    setMsg(null);
    try {
      if (enabled) { await disablePush(api); setEnabled(false); return; }
      const r = await enablePush(api);
      if (r === 'ok') setEnabled(true);
      else setMsg(r === 'needs-install' ? null : NOTE[r]);
    } catch (e) { setMsg(`Não deu pra ativar agora. Tente de novo. (detalhe: ${e instanceof Error ? e.name + ': ' + e.message : String(e)})`); }
    finally { setBusy(false); }
  }

  return (
    <Screen title="Ajustes">
      <section className="card" aria-labelledby="n" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 id="n" style={{ margin: 0, fontSize: 17 }}>Notificações</h2>
        {support === 'needs-install' ? <InstallSteps /> : (
          <>
            {enabled && <span role="status" style={{ color: 'var(--accent)', fontWeight: 700 }}>Notificações ativadas neste aparelho</span>}
            {support !== 'ok' && <span className="muted">{NOTE[support]}</span>}
            {msg && <span role="alert" style={{ color: 'var(--danger)' }}>{msg}</span>}
            {support === 'ok' && <Button variant={enabled ? 'default' : 'primary'} loading={busy} onClick={toggle}>{enabled ? 'Desativar notificações' : 'Ativar notificações'}</Button>}
          </>
        )}
      </section>
      <Link to="/ajustes/aparencia" className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', textDecoration: 'none', color: 'var(--text)', minHeight: 64 }}>
        <span><strong style={{ fontSize: 17 }}>Aparência</strong><br /><span className="muted" style={{ fontSize: 13 }}>Estilo, cores, tamanhos e navegação</span></span>
        <span aria-hidden="true" className="muted" style={{ fontSize: 22 }}>›</span>
      </Link>
      <Link to="/ajustes/api" className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', textDecoration: 'none', color: 'var(--text)', minHeight: 64 }}>
        <span><strong style={{ fontSize: 17 }}>API de bots</strong><br /><span className="muted" style={{ fontSize: 13 }}>Documentação para ler e baixar</span></span>
        <span aria-hidden="true" className="muted" style={{ fontSize: 22 }}>›</span>
      </Link>
      {user?.role === 'admin' && (
        <Link to="/ajustes/admin" className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', textDecoration: 'none', color: 'var(--text)', minHeight: 64 }}>
          <span><strong style={{ fontSize: 17 }}>Administração</strong><br /><span className="muted" style={{ fontSize: 13 }}>Usuários, convites, números e limites</span></span>
          <span aria-hidden="true" className="muted" style={{ fontSize: 22 }}>›</span>
        </Link>
      )}
      <section className="card" aria-labelledby="c" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 id="c" style={{ margin: 0, fontSize: 17 }}>Conta</h2>
        {user && <span className="muted">{user.name} · {user.email}</span>}
        <Button variant="danger" onClick={async () => { await signOut(api); nav('/login', { replace: true }); }}>Sair</Button>
      </section>
      <p className="muted" style={{ textAlign: 'center', fontSize: 12 }}>Central v0.1</p>
    </Screen>
  );
}
