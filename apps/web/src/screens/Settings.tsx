import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useApi } from '../core/context.tsx';
import { useSession } from '../core/session.ts';
import { disablePush, enablePush, isPushEnabled, pushSupport, testPush, type PushSupport } from '../core/push.ts';
import { isNative } from '../core/native.ts';
import { Screen } from '../ui/Screen.tsx';
import { Avatar } from '../ui/Avatar.tsx';
import { PhotoRow } from '../ui/PhotoRow.tsx';
import { Button } from '../ui/Button.tsx';
import { IconBook, IconChevron, IconLogout, IconPalette, IconShield } from '../ui/icons.tsx';

const NOTE: Record<Exclude<PushSupport, 'ok'>, string> = {
  'not-configured': 'As notificações do app Android ainda não estão ligadas no servidor (falta configurar o Firebase). Por enquanto, use o app pelo navegador para receber avisos.',
  'needs-install': '',
  denied: 'As notificações foram bloqueadas. Libere em Ajustes do aparelho › Central › Notificações e volte aqui.',
  unsupported: 'Este navegador não recebe notificações. No iPhone, use o Safari; no Android, o Chrome.',
};

function InstallSteps() {
  return (
    <>
      <span>No iPhone, as notificações só funcionam com o app instalado:</span>
      <ol className="steps">
        <li>No Safari, toque em <strong>Compartilhar</strong> (o quadrado com a seta para cima).</li>
        <li>Escolha <strong>Adicionar à Tela de Início</strong> e confirme.</li>
        <li>Abra a Central pelo ícone novo e volte nesta tela.</li>
      </ol>
    </>
  );
}

function NavRow({ to, icon, title, hint }: { to: string; icon: ReactNode; title: string; hint: string }) {
  return <Link to={to} className="row">{icon}<span className="grow"><strong>{title}</strong><span className="hint">{hint}</span></span><IconChevron /></Link>;
}

export function Settings() {
  const api = useApi();
  const nav = useNavigate();
  const user = useSession((s) => s.user);
  const setUser = useSession((s) => s.setUser);
  const signOut = useSession((s) => s.signOut);
  const [support] = useState<PushSupport>(() => pushSupport());
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState(false);

  useEffect(() => { void isPushEnabled().then(setEnabled).catch(() => {}); }, []);

  async function toggle() {
    setBusy(true);
    setMsg(null);
    setTested(false);
    try {
      if (enabled) { await disablePush(api); setEnabled(false); return; }
      const r = await enablePush(api);
      if (r === 'ok') setEnabled(true);
      else setMsg(r === 'needs-install' ? null : NOTE[r]);
    } catch (e) { setMsg(`Não deu pra ativar agora. Tente de novo. (detalhe: ${e instanceof Error ? e.name + ': ' + e.message : String(e)})`); }
    finally { setBusy(false); }
  }

  async function test() {
    setTesting(true);
    setMsg(null);
    setTested(false);
    try {
      const r = await testPush(api);
      if (r.result === 'ok') setTested(true);
      else setMsg(r.result === 'gone'
        ? 'O aparelho recusou a inscrição. Desative e ative as notificações de novo.'
        : `O serviço de notificações recusou o envio. (detalhe: ${r.error})`);
    } catch (e) { setMsg(`Não deu pra enviar o teste. Tente de novo. (detalhe: ${e instanceof Error ? e.message : String(e)})`); }
    finally { setTesting(false); }
  }

  return (
    <Screen title="Ajustes">
      <section className="card stack" aria-labelledby="n">
        <h2 id="n">Notificações</h2>
        {support === 'needs-install' ? <InstallSteps /> : (
          <>
            {enabled && <span role="status" className="muted">Notificações ativadas neste aparelho</span>}
            {tested && <span role="status" className="muted">Teste enviado. Se não aparecer em alguns segundos, veja Ajustes do aparelho › Notificações › Central e se o modo Foco está ligado.</span>}
            {support !== 'ok' && <span className="muted">{NOTE[support]}</span>}
            {msg && <span role="alert" style={{ color: 'var(--danger)' }}>{msg}</span>}
            {enabled && !isNative() && <Button variant="primary" loading={testing} onClick={test}>Enviar teste</Button>}
            {support === 'ok' && <Button variant={enabled ? 'default' : 'primary'} loading={busy} onClick={toggle}>{enabled ? 'Desativar notificações' : 'Ativar notificações'}</Button>}
          </>
        )}
      </section>
      <div className="list">
        <NavRow to="/ajustes/aparencia" icon={<IconPalette />} title="Aparência" hint="Estilo, cores, tamanhos e navegação" />
        <NavRow to="/ajustes/api" icon={<IconBook />} title="API de bots" hint="Documentação para ler e baixar" />
        {user?.role === 'admin' && <NavRow to="/ajustes/admin" icon={<IconShield />} title="Administração" hint="Usuários, convites, números e limites" />}
      </div>
      <section aria-labelledby="c">
        <h2 id="c" className="sec-title">Conta</h2>
        <div className="list">
          {user && <div className="row" style={{ '--inset': '74px' } as CSSProperties}><Avatar name={user.name} src={user.avatar} size={44} person /><span className="grow"><strong className="ell">{user.name}</strong><span className="hint ell">{user.email}</span></span></div>}
          {user && <PhotoRow has={!!user.avatar} of="perfil" onChange={async (photo) => setUser(await api.setPhoto(photo))} />}
          <button type="button" className="row danger" onClick={async () => { await signOut(api); nav('/login', { replace: true }); }}><IconLogout />Sair</button>
        </div>
      </section>
      <p className="hint" style={{ textAlign: 'center', margin: 0 }}>Central v0.1</p>
    </Screen>
  );
}
