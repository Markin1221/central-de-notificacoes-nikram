import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { BotDto } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { keys, useBots } from '../core/queries.ts';
import { Screen } from '../ui/Screen.tsx';
import { Avatar } from '../ui/Avatar.tsx';
import { Button } from '../ui/Button.tsx';
import { Field } from '../ui/Field.tsx';
import { IconCopy } from '../ui/icons.tsx';

function TokenCard({ name, token, onClose }: { name: string; token: string; onClose: () => void }) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const curl = `curl "${origin}/bot${token}/sendMessage?text=${encodeURIComponent('Olá')}"`;
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (what: string, v: string) => { try { await navigator.clipboard.writeText(v); setCopied(what); } catch { setCopied(null); } };
  const code = { background: 'var(--bg)', borderRadius: 14, padding: '10px 12px', fontFamily: 'ui-monospace, monospace', fontSize: 13, overflowWrap: 'anywhere' as const, color: 'var(--accent)' };
  return (
    <section aria-label={`Token do ${name}`} className="card" style={{ borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <strong>Token do {name}</strong>
      <span className="muted" style={{ fontSize: 13 }}>Guarde agora: ele só aparece uma vez. Quem tiver o token manda mensagens em nome do bot.</span>
      <code style={code}>{token}</code>
      <Button onClick={() => copy('token', token)}><IconCopy />{copied === 'token' ? 'Copiado' : 'Copiar token'}</Button>
      <span className="muted" style={{ fontSize: 13 }}>Teste do terminal:</span>
      <code style={{ ...code, color: 'var(--text)' }}>{curl}</code>
      <Button onClick={() => copy('curl', curl)}><IconCopy />{copied === 'curl' ? 'Copiado' : 'Copiar comando'}</Button>
      <Button variant="primary" onClick={onClose}>Já guardei</Button>
    </section>
  );
}

function BotRow({ b, onToken }: { b: BotDto; onToken: (name: string, t: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: keys.bots }), qc.invalidateQueries({ queryKey: keys.conversations })]);
  const alarm = async () => { await api.bots.update(b.id, { alarm: !b.alarm }); await refresh(); };
  const mute = async () => { await api.bots.update(b.id, { muted: !b.muted }); await refresh(); };
  const regen = async () => {
    if (!window.confirm(`Gerar novo token para ${b.name}? O token antigo para de funcionar na hora.`)) return;
    onToken(b.name, await api.bots.regenerate(b.id));
  };
  const remove = async () => {
    if (!window.confirm(`Apagar o bot "${b.name}" e todas as mensagens dele? Isso não pode ser desfeito.`)) return;
    await api.bots.remove(b.id);
    await refresh();
  };
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Avatar name={b.name} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800 }}>{b.name}</div>
          <div className="muted" style={{ fontSize: 12 }}>{b.muted ? 'Silenciado · ' : ''}{b.alarm ? '🚨 Alarme ligado · ' : ''}entrega: {b.delivery_mode}</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Button aria-label={`${b.muted ? 'Ativar som de' : 'Silenciar'} ${b.name}`} onClick={mute} style={{ flex: '1 1 100px' }}>{b.muted ? 'Ativar som' : 'Silenciar'}</Button>
        <Button aria-label={`${b.alarm ? 'Desligar' : 'Ligar'} alarme de ${b.name}`} aria-pressed={b.alarm} variant={b.alarm ? 'primary' : 'default'} onClick={alarm} style={{ flex: '1 1 100px' }}>{b.alarm ? 'Alarme ligado' : 'Ligar alarme'}</Button>
        <Button aria-label={`Novo token para ${b.name}`} onClick={regen} style={{ flex: '1 1 100px' }}>Novo token</Button>
        <Button aria-label={`Apagar ${b.name}`} variant="danger" onClick={remove} style={{ flex: '1 1 100px' }}>Apagar</Button>
      </div>
      {b.alarm && <span className="muted" style={{ fontSize: 13 }}>Mensagens com prioridade alta tocam alarme: tela cheia com som no app aberto, despertador no app Android e notificação repetida no iPhone (a cada 15 s, depois a cada minuto, por até 2 h) até você abrir a conversa.</span>}
    </div>
  );
}

export function Bots() {
  const api = useApi();
  const qc = useQueryClient();
  const { data, isLoading } = useBots();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<{ name: string; token: string } | null>(null);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.bots.create(name.trim());
      setShown({ name: r.bot.name, token: r.token });
      setName('');
      await qc.invalidateQueries({ queryKey: keys.bots });
    } catch (err) { setError((err as { status?: number }).status === 403 ? 'Você chegou ao limite de bots' : 'Não foi possível criar'); }
    finally { setBusy(false); }
  }

  return (
    <Screen title="Bots">
      {shown && <TokenCard {...shown} onClose={() => setShown(null)} />}
      <form onSubmit={create} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Field label="Nome do bot" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Deploy, Loja, Servidor" maxLength={64} error={error} />
        <Button variant="primary" type="submit" loading={busy}>Criar</Button>
      </form>
      {isLoading && <p className="muted">Carregando…</p>}
      {data?.map((b) => <BotRow key={b.id} b={b} onToken={(n, t) => setShown({ name: n, token: t })} />)}
    </Screen>
  );
}
