import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Message } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { chronological, keys, upsertMessage, useBots, useMessages } from '../core/queries.ts';
import { allowsReply, getRenderer } from '../plugins/registry.ts';
import { Avatar } from '../ui/Avatar.tsx';
import { Bubble, HighBadge } from '../ui/Bubble.tsx';
import { InlineButtons } from '../ui/InlineButtons.tsx';
import { IconBack, IconSend } from '../ui/icons.tsx';
import { clock } from '../ui/time.ts';
import { useWide } from '../ui/useWide.ts';
import { ConversationsPane } from './Conversations.tsx';

const MODE: Record<string, string> = { webhook: 'conectado por webhook', polling: 'recebe por polling', ws: 'conectado ao vivo' };

function dayLabel(unix: number) {
  const d = new Date(unix * 1000);
  const t = new Date();
  if (d.toDateString() === t.toDateString()) return 'Hoje';
  if (d.toDateString() === new Date(t.getTime() - 86_400_000).toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });
}

function MessageItem({ m, botId, byId, onReply }: { m: Message; botId: number; byId: Map<number, Message>; onReply: (m: Message) => void }) {
  const mine = !m.from.is_bot;
  const R = getRenderer(m.type);
  const quoted = m.reply_to_message_id ? byId.get(m.reply_to_message_id) : undefined;
  return (
    <div data-msg={m.message_id} style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: mine ? 'flex-end' : 'flex-start' }}>
      <Bubble mine={mine} high={m.priority === 'high'}>
        {m.priority === 'high' && <HighBadge />}
        {quoted && <div style={{ borderLeft: '3px solid var(--accent)', borderRadius: 0, paddingLeft: 8, fontSize: 13, opacity: 0.8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>{quoted.text}</div>}
        <R message={m} botId={botId} />
        <span style={{ fontSize: 11, opacity: 0.7, alignSelf: 'flex-end' }}>{m.edit_date ? 'editada · ' : ''}{clock(m.date)}</span>
      </Bubble>
      {!mine && (
        <div style={{ width: '86%', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <InlineButtons message={m} botId={botId} />
          {allowsReply(m) && <button type="button" className="btn" style={{ alignSelf: 'flex-start', minHeight: 44, fontSize: 13, padding: '0 14px' }} onClick={() => onReply(m)}>Responder</button>}
        </div>
      )}
    </div>
  );
}

export function Chat() {
  const botId = Number(useParams().botId);
  const api = useApi();
  const qc = useQueryClient();
  const bot = useBots().data?.find((b) => b.id === botId);
  const q = useMessages(botId);
  const list = chronological(q.data);
  const byId = new Map(list.map((m) => [m.message_id, m]));
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastId = list.at(-1)?.message_id;
  const lastRead = useRef<number | undefined>(undefined);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [lastId]);
  useEffect(() => {
    if (!lastId || lastRead.current === lastId) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    lastRead.current = lastId;
    void api.read(botId, lastId).then(() => qc.invalidateQueries({ queryKey: keys.conversations })).catch(() => {});
  }, [api, botId, lastId, qc]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setSending(true);
    setError(null);
    try {
      const m = await api.reply(botId, t, replyTo?.message_id);
      upsertMessage(qc, botId, m);
      setText('');
      setReplyTo(null);
    } catch { setError('Não foi possível enviar. Tente de novo.'); }
    finally { setSending(false); }
  }

  const name = bot?.name ?? 'Conversa';
  const wide = useWide();
  return (
    <div style={{ display: 'flex', height: '100%' }}>
    {wide && <ConversationsPane activeId={botId} />}
    <div style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <header style={{ flexShrink: 0, zIndex: 5, background: 'var(--surface)', borderBottom: '1px solid var(--border)', padding: 'calc(10px + env(safe-area-inset-top)) 12px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
        {!wide && <Link to="/conversas" aria-label="Voltar" style={{ color: 'var(--text)', width: 'var(--touch)', height: 'var(--touch)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IconBack /></Link>}
        <Avatar name={name} />
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{name}</h1>
          {bot && <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 700 }}>{MODE[bot.delivery_mode]}</span>}
        </div>
      </header>

      <main style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 14px 8px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ width: '100%', maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {q.hasNextPage && <button type="button" className="btn" style={{ alignSelf: 'center' }} onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>Carregar anteriores</button>}
        {q.isLoading && <p className="muted" style={{ textAlign: 'center' }}>Carregando…</p>}
        {!q.isLoading && list.length === 0 && <p className="muted" style={{ textAlign: 'center' }}>Nenhuma mensagem ainda. Mande algo pelo bot pra começar.</p>}
        {list.map((m, i) => {
          const day = dayLabel(m.date);
          const showDay = i === 0 || dayLabel(list[i - 1].date) !== day;
          return (
            <Fragment key={m.message_id}>
              {showDay && <div style={{ alignSelf: 'center', background: 'var(--surface-2)', color: 'var(--text-2)', fontSize: 12, fontWeight: 700, borderRadius: 12, padding: '4px 12px' }}>{day}</div>}
              <MessageItem m={m} botId={botId} byId={byId} onReply={setReplyTo} />
            </Fragment>
          );
        })}
        <div ref={endRef} />
        </div>
      </main>

      <form onSubmit={send} style={{ flexShrink: 0, width: '100%', maxWidth: 848, margin: '0 auto', padding: '8px 12px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {replyTo && (
          <div className="card" style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Respondendo a: {replyTo.text}</span>
            <button type="button" className="btn" style={{ minHeight: 36 }} onClick={() => setReplyTo(null)}>Cancelar</button>
          </div>
        )}
        {error && <span role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</span>}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label htmlFor="msg" className="sr-only">Mensagem</label>
          <input id="msg" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Mensagem para ${name}`} autoComplete="off" style={{ flex: 1, minWidth: 0, height: 52, borderRadius: 26, border: '1px solid var(--border)', background: 'var(--surface-2)', padding: '0 18px', fontSize: 16, outline: 'none' }} />
          <button type="submit" aria-label="Enviar" disabled={sending} style={{ width: 52, height: 52, borderRadius: 26, border: 'none', background: 'var(--accent)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IconSend /></button>
        </div>
      </form>
    </div>
    </div>
  );
}
