import { useState, type CSSProperties, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { BotDto } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { keys, useBots } from '../core/queries.ts';
import { Screen } from '../ui/Screen.tsx';
import { Avatar } from '../ui/Avatar.tsx';
import { PhotoRow } from '../ui/PhotoRow.tsx';
import { Button } from '../ui/Button.tsx';
import { Field } from '../ui/Field.tsx';
import { IconAlarm, IconBell, IconChevron, IconCopy, IconKey, IconTrash } from '../ui/icons.tsx';

function TokenCard({ name, token, onClose }: { name: string; token: string; onClose: () => void }) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const curl = `curl "${origin}/bot${token}/sendMessage?text=${encodeURIComponent('Olá')}"`;
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (what: string, v: string) => { try { await navigator.clipboard.writeText(v); setCopied(what); } catch { setCopied(null); } };
  return (
    <section aria-label={`Token do ${name}`} className="card stack" style={{ borderColor: 'var(--accent)' }}>
      <h2>Token do {name}</h2>
      <span className="hint">Guarde agora: ele só aparece uma vez. Quem tiver o token manda mensagens em nome do bot.</span>
      <code className="code" style={{ color: 'var(--accent)' }}>{token}</code>
      <Button onClick={() => copy('token', token)}><IconCopy />{copied === 'token' ? 'Copiado' : 'Copiar token'}</Button>
      <span className="hint">Para testar, rode no terminal:</span>
      <code className="code">{curl}</code>
      <Button onClick={() => copy('curl', curl)}><IconCopy />{copied === 'curl' ? 'Copiado' : 'Copiar comando'}</Button>
      <Button variant="primary" onClick={onClose}>Já guardei</Button>
    </section>
  );
}

const CONNECTION: Record<BotDto['delivery_mode'], string> = { polling: 'Polling', webhook: 'Webhook', ws: 'Ao vivo' };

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
  const state = [CONNECTION[b.delivery_mode], b.muted && 'silenciado', b.alarm && 'alarme ligado'].filter(Boolean).join(', ');
  return (
    <details className="bot-card">
      <summary className="row" style={{ '--inset': '74px' } as CSSProperties}>
        <Avatar name={b.name} src={b.avatar} />
        <span className="grow"><strong className="ell">{b.name}</strong><span className="hint">{state}</span></span>
        <span className="chev" style={{ display: 'flex', color: 'var(--text-2)' }}><IconChevron /></span>
      </summary>
      <div className="body">
        <PhotoRow has={!!b.avatar} of={b.name} onChange={async (photo) => { await api.bots.update(b.id, { photo }); await refresh(); }} />
        <button type="button" className="row" aria-label={`${b.muted ? 'Ativar som de' : 'Silenciar'} ${b.name}`} aria-pressed={!b.muted} onClick={mute}>
          <IconBell /><span className="grow"><strong>Notificar no aparelho</strong></span><span className="switch" />
        </button>
        <button type="button" className="row" aria-label={`${b.alarm ? 'Desligar' : 'Ligar'} alarme de ${b.name}`} aria-pressed={b.alarm} onClick={alarm}>
          <IconAlarm /><span className="grow"><strong>Alarme nos urgentes</strong><span className="hint">Toca e repete até você abrir a conversa</span></span><span className="switch" />
        </button>
        <div className="quiet">
          <Button aria-label={`Novo token para ${b.name}`} onClick={regen}><IconKey />Novo token</Button>
          <Button aria-label={`Apagar ${b.name}`} variant="danger" onClick={remove}><IconTrash />Apagar</Button>
        </div>
      </div>
    </details>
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
      <form onSubmit={create} className="card create">
        <Field label="Nome do bot" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Deploy, Loja, Servidor" maxLength={64} error={error} />
        <Button variant="primary" type="submit" loading={busy}>Criar</Button>
      </form>
      {isLoading && <p className="muted">Carregando…</p>}
      {!!data?.length && <div className="list">{data.map((b) => <BotRow key={b.id} b={b} onToken={(n, t) => setShown({ name: n, token: t })} />)}</div>}
    </Screen>
  );
}
