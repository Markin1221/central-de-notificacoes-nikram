import { useState, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../core/context.tsx';
import { ApiError, type AdminConfig, type AdminUser } from '../core/api.ts';
import { useSession } from '../core/session.ts';
import { Screen } from '../ui/Screen.tsx';
import { Button } from '../ui/Button.tsx';
import { Avatar } from '../ui/Avatar.tsx';
import { IconBack } from '../ui/icons.tsx';

type Tab = 'overview' | 'users' | 'invites' | 'limits';
const TABS: [Tab, string][] = [['overview', 'Visão geral'], ['users', 'Usuários'], ['invites', 'Convites'], ['limits', 'Limites']];
const K = { stats: ['admin', 'stats'], users: (q: string) => ['admin', 'users', q], invites: ['admin', 'invites'], config: ['admin', 'config'] };
const date = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
const errText = (e: unknown) => (e instanceof ApiError ? e.description : 'Algo deu errado. Tente de novo.');

export function Admin() {
  const me = useSession((s) => s.user);
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(location.search).get('tab') as Tab) || 'overview');
  if (me && me.role !== 'admin') return <Navigate to="/ajustes" replace />;
  return (
    <Screen title={<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Link to="/ajustes" aria-label="Voltar" style={{ color: 'var(--text)', display: 'flex', width: 'var(--touch)', height: 'var(--touch)', alignItems: 'center', justifyContent: 'center' }}><IconBack /></Link><h1 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>Administração</h1></div>}>
      <div role="tablist" aria-label="Seções" className="adm-tabs">
        {TABS.map(([id, label]) => <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {tab === 'overview' && <Overview onUsers={() => setTab('users')} />}
        {tab === 'users' && <Users myId={me?.id} />}
        {tab === 'invites' && <Invites />}
        {tab === 'limits' && <Limits />}
      </div>
    </Screen>
  );
}

function Stat({ value, label, tone }: { value: number | string; label: string; tone?: 'danger' }) {
  return (
    <div className="adm-stat">
      <strong style={tone === 'danger' && value ? { color: 'var(--danger)' } : undefined}>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function Overview({ onUsers }: { onUsers: () => void }) {
  const api = useApi();
  const q = useQuery({ queryKey: K.stats, queryFn: () => api.admin.stats(), refetchInterval: 30_000 });
  if (q.isLoading) return <p className="muted">Carregando…</p>;
  if (q.isError || !q.data) return <p role="alert" style={{ color: 'var(--danger)' }}>Não foi possível carregar os números.</p>;
  const s = q.data;
  return (
    <>
      <div className="adm-grid">
        <Stat value={s.messages_24h} label="Mensagens nas últimas 24 h" />
        <Stat value={s.messages_7d} label="Mensagens em 7 dias" />
        <Stat value={s.users} label="Contas" />
        <Stat value={s.bots} label="Bots" />
        <Stat value={s.push_devices} label="Aparelhos com notificação" />
        <Stat value={s.pending_updates} label="Respostas esperando o bot buscar" />
      </div>
      {(s.bots_with_errors_24h > 0 || s.disabled > 0) && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Atenção</h2>
          {s.bots_with_errors_24h > 0 && <span>{s.bots_with_errors_24h === 1 ? '1 bot teve' : `${s.bots_with_errors_24h} bots tiveram`} erro de entrega nas últimas 24 h.</span>}
          {s.disabled > 0 && <span className="muted">{s.disabled === 1 ? '1 conta desativada' : `${s.disabled} contas desativadas`}. <button type="button" className="adm-link" onClick={onUsers}>Ver usuários</button></span>}
        </section>
      )}
      <p className="muted" style={{ fontSize: 13, margin: '0 4px' }}>{s.admins === 1 ? '1 administrador' : `${s.admins} administradores`}. Os números atualizam a cada 30 segundos.</p>
    </>
  );
}

function Users({ myId }: { myId?: number }) {
  const api = useApi();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const q = useQuery({ queryKey: K.users(query.trim()), queryFn: () => api.admin.users(query.trim()), placeholderData: (p) => p });
  return (
    <>
      <label className="sr-only" htmlFor="adm-q">Buscar por nome ou e-mail</label>
      <input id="adm-q" className="input" type="search" placeholder="Buscar por nome ou e-mail" value={query} onChange={(e) => setQuery(e.target.value)} style={{ minHeight: 48 }} />
      {q.isLoading && <p className="muted">Carregando…</p>}
      {q.data?.length === 0 && <p className="muted" style={{ textAlign: 'center' }}>Ninguém encontrado com “{query}”.</p>}
      <div className="adm-list">
        {q.data?.map((u) => <UserRow key={u.id} u={u} self={u.id === myId} open={open === u.id} onToggle={() => setOpen((o) => (o === u.id ? null : u.id))} />)}
      </div>
    </>
  );
}

function Badge({ children, tone }: { children: ReactNode; tone?: 'accent' | 'danger' }) {
  return <span className={`adm-badge${tone ? ' ' + tone : ''}`}>{children}</span>;
}

function UserRow({ u, self, open, onToggle }: { u: AdminUser; self: boolean; open: boolean; onToggle: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [pw, setPw] = useState('');
  const [note, setNote] = useState<{ ok?: string; err?: string }>({});
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['admin'] }); };
  const run = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => fn(),
    onSuccess: refresh,
    onError: (e) => setNote({ err: errText(e) }),
  });
  const act = (fn: () => Promise<unknown>, ok: string) => { setNote({}); run.mutate(async () => { await fn(); setNote({ ok }); }); };
  const regionId = `adm-u-${u.id}`;
  const guarded = self || !!u.locked; // own account or admin fixed by ADMIN_EMAILS
  return (
    <div className={`adm-row${u.disabled ? ' off' : ''}`}>
      <button type="button" className="adm-row-head" aria-expanded={open} aria-controls={regionId} onClick={onToggle}>
        <Avatar name={u.name} size={40} />
        <span style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
          <strong className="ell">{u.name}{self ? ' (você)' : ''}</strong>
          <span className="ell muted" style={{ fontSize: 13 }}>{u.email}</span>
        </span>
        <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {u.role === 'admin' && <Badge tone="accent">{u.locked ? 'Admin fixo' : 'Admin'}</Badge>}
          {u.plan === 'premium' && <Badge>Premium</Badge>}
          {u.disabled && <Badge tone="danger">Desativada</Badge>}
        </span>
      </button>
      {open && (
        <section id={regionId} aria-label={`Ações para ${u.name}`} className="adm-row-body">
          <span className="muted" style={{ fontSize: 13 }}>Criada em {date(u.created_at)} · {u.bots === 1 ? '1 bot' : `${u.bots} bots`} · {u.messages_24h} mensagens em 24 h</span>
          {u.locked && <span className="muted" style={{ fontSize: 13 }}>Admin definido em ADMIN_EMAILS no servidor. Para mudar, edite a variável no Render.</span>}
          <div className="adm-actions">
            {!guarded && <Button onClick={() => act(() => api.admin.updateUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' }), u.role === 'admin' ? 'Agora é usuário comum.' : 'Agora é admin.')}>{u.role === 'admin' ? 'Remover admin' : 'Tornar admin'}</Button>}
            <Button onClick={() => act(() => api.admin.updateUser(u.id, { plan: u.plan === 'premium' ? 'free' : 'premium' }), u.plan === 'premium' ? 'Plano mudou para Free.' : 'Plano mudou para Premium.')}>{u.plan === 'premium' ? 'Mudar para Free' : 'Mudar para Premium'}</Button>
            {!guarded && <Button onClick={() => act(() => api.admin.updateUser(u.id, { disabled: !u.disabled }), u.disabled ? 'Conta reativada.' : 'Conta desativada. A pessoa foi desconectada e os bots dela pararam.')}>{u.disabled ? 'Reativar conta' : 'Desativar conta'}</Button>}
          </div>
          <form className="adm-pw" onSubmit={(e) => { e.preventDefault(); if (pw.length >= 8) act(async () => { await api.admin.setPassword(u.id, pw); setPw(''); }, 'Senha definida. A pessoa precisa entrar de novo.'); }}>
            <label className="sr-only" htmlFor={`pw-${u.id}`}>Nova senha</label>
            <input id={`pw-${u.id}`} className="input" type="password" autoComplete="new-password" placeholder="Nova senha (mín. 8)" value={pw} onChange={(e) => setPw(e.target.value)} style={{ flex: 1, minWidth: 0, minHeight: 44 }} />
            <Button type="submit" disabled={pw.length < 8}>Definir senha</Button>
          </form>
          {!guarded && <Button variant="danger" onClick={() => { if (window.confirm(`Excluir a conta de ${u.name}? Os bots e as mensagens dela também serão apagados. Não dá para desfazer.`)) act(() => api.admin.deleteUser(u.id), 'Conta excluída.'); }}>Excluir conta</Button>}
          {note.ok && <span role="status" style={{ color: 'var(--accent)', fontSize: 13 }}>{note.ok}</span>}
          {note.err && <span role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{note.err}</span>}
        </section>
      )}
    </div>
  );
}

function Invites() {
  const api = useApi();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: K.invites, queryFn: () => api.admin.invites() });
  const [copied, setCopied] = useState<string | null>(null);
  const gen = useMutation({ mutationFn: () => api.admin.invite(), onSuccess: () => qc.invalidateQueries({ queryKey: K.invites }) });
  const revoke = useMutation({ mutationFn: (code: string) => api.admin.revokeInvite(code), onSuccess: () => qc.invalidateQueries({ queryKey: K.invites }) });
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); setCopied(url); } catch { /* clipboard blocked */ } };
  return (
    <>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="muted" style={{ fontSize: 14 }}>Cada link vale por 7 dias e serve para uma pessoa.</span>
        <Button variant="primary" loading={gen.isPending} onClick={() => gen.mutate()}>Gerar convite</Button>
      </section>
      {q.data?.length === 0 && <p className="muted" style={{ textAlign: 'center' }}>Nenhum convite ativo.</p>}
      <div className="adm-list">
        {q.data?.map((i) => (
          <div key={i.code} className="adm-row" style={{ padding: 12, gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <code className="ell" style={{ flex: 1, color: i.status === 'used' ? 'var(--text-2)' : 'var(--accent)', fontSize: 13 }}>{i.url}</code>
              {i.status === 'used' ? <Badge>Usado</Badge> : <Badge tone="accent">Ativo</Badge>}
            </div>
            <span className="muted" style={{ fontSize: 13 }}>{i.status === 'used' ? `Usado por ${i.used_by ?? 'conta excluída'}` : `Expira em ${date(i.expires_at)}`}</span>
            {i.status === 'active' && (
              <div className="adm-actions">
                <Button onClick={() => copy(i.url)}>{copied === i.url ? 'Copiado' : 'Copiar link'}</Button>
                <Button variant="danger" aria-label={`Revogar convite ${i.code}`} onClick={() => revoke.mutate(i.code)}>Revogar</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

const REG: Record<AdminConfig['registration'], string> = { open: 'Aberto para qualquer pessoa', invite: 'Só com convite', closed: 'Fechado' };
const lim = (n: number, unit = '') => (n === 0 ? 'Sem limite' : `${n.toLocaleString('pt-BR')}${unit}`);

function Limits() {
  const api = useApi();
  const q = useQuery({ queryKey: K.config, queryFn: () => api.admin.config() });
  if (!q.data) return <p className="muted">Carregando…</p>;
  const c = q.data;
  const rows: [string, string][] = [
    ['Cadastro', REG[c.registration]],
    ['Bots por conta', lim(c.max_bots_per_user)],
    ['Mensagens por dia (por conta)', lim(c.max_msgs_per_day)],
    ['Envios por minuto (por bot)', lim(c.bot_rate_per_min)],
    ['Pedidos por minuto (por conta)', lim(c.user_rate_per_min)],
    ['Tamanho máximo do texto', `${c.max_text_length.toLocaleString('pt-BR')} caracteres`],
    ['Guardar mensagens por', c.retention_days ? `${c.retention_days} dias` : 'Para sempre'],
    ['Tentativas de webhook', String(c.webhook_max_attempts)],
    ['E-mail (recuperar senha)', c.mail ? 'Ligado' : 'Desligado'],
    ['Notificação no app Android', c.fcm ? 'Ligada' : 'Desligada'],
    ['Monetização', c.monetization === 'on' ? 'Ligada' : 'Desligada'],
  ];
  return (
    <>
      <dl className="card adm-dl">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <p className="muted" style={{ fontSize: 13, margin: '0 4px' }}>Para mudar, edite as variáveis de ambiente no Render (por exemplo <code>MAX_BOTS_PER_USER</code>) e faça um novo deploy.</p>
    </>
  );
}
