import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { Message } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { chronological, keys, upsertMessage, useBots, useMessages } from '../core/queries.ts';
import { allowsReply, getRenderer } from '../plugins/registry.ts';
import { Avatar } from '../ui/Avatar.tsx';
import { InlineButtons } from '../ui/InlineButtons.tsx';
import { IconBack, IconSend } from '../ui/icons.tsx';
import { clock } from '../ui/time.ts';
import { useWide } from '../ui/useWide.ts';
import { ConversationsPane } from './Conversations.tsx';

const STATUS: Record<string, string> = { webhook: 'online', polling: 'online', ws: 'online agora' };
const GROUP_GAP = 5 * 60; // seconds: same sender within 5 min = same group

function dayLabel(unix: number) {
  const d = new Date(unix * 1000);
  const t = new Date();
  if (d.toDateString() === t.toDateString()) return 'Hoje';
  if (d.toDateString() === new Date(t.getTime() - 86_400_000).toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });
}

interface ItemProps {
  m: Message;
  botId: number;
  botName: string;
  quoted?: Message;
  first: boolean;
  selected: boolean;
  onSelect: () => void;
  onReply: (m: Message) => void;
}

function MessageItem({ m, botId, botName, quoted, first, selected, onSelect, onReply }: ItemProps) {
  const mine = !m.from.is_bot;
  const R = getRenderer(m.type);
  const high = m.priority === 'high';
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(m.text); setCopied(true); } catch { /* ignore */ } };
  return (
    <div data-msg={m.message_id} className={`msg-row ${mine ? 'mine' : 'bot'}`} style={{ marginTop: first ? 8 : 2 }}>
      <div className="msg-stack">
        <div className={`bubble${first ? ' tail' : ''}${high ? ' high' : ''}`} role="button" tabIndex={0} aria-expanded={selected} aria-label={undefined} onClick={onSelect} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}>
          {high && <span className="tag">● Alta prioridade</span>}
          {quoted && <span className="quote"><b>{quoted.from.is_bot ? botName : 'Você'}</b><span>{quoted.text}</span></span>}
          <R message={m} botId={botId} />
          <span className="meta">{m.edit_date ? 'editada · ' : ''}{clock(m.date)}</span>
        </div>
        {!mine && <InlineButtons message={m} botId={botId} attached />}
      </div>
      {selected && (
        <div className="msg-actions">
          {!mine && allowsReply(m) && <button type="button" onClick={() => onReply(m)}>Responder</button>}
          <button type="button" onClick={copy}>{copied ? 'Copiado' : 'Copiar'}</button>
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
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastId = list.at(-1)?.message_id;
  const lastRead = useRef<number | undefined>(undefined);
  const wide = useWide();

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [lastId]);
  useEffect(() => {
    if (!lastId || lastRead.current === lastId) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    lastRead.current = lastId;
    void api.read(botId, lastId).then(() => qc.invalidateQueries({ queryKey: keys.conversations })).catch(() => {});
  }, [api, botId, lastId, qc]);

  function startReply(m: Message) {
    setReplyTo(m);
    setSelected(null);
    inputRef.current?.focus();
  }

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
  return (
    <div style={{ display: 'flex', height: '100%' }}>
      {wide && <ConversationsPane activeId={botId} />}
      <div style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column' }}>
        <header style={{ flexShrink: 0, zIndex: 5, background: 'var(--nav-bg)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)', borderBottom: '1px solid var(--border)', padding: 'calc(8px + env(safe-area-inset-top)) 10px 8px', display: 'flex', alignItems: 'center', gap: 8 }}>
          {!wide && <Link to="/conversas" aria-label="Voltar" style={{ color: 'var(--text)', width: 'var(--touch)', height: 'var(--touch)', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 999 }}><IconBack /></Link>}
          <Avatar name={name} size={42} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <h1 style={{ margin: 0, fontSize: 17, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</h1>
            <span style={{ fontSize: 12.5, color: 'var(--text-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--accent)' }} />
              {bot ? `bot · ${STATUS[bot.delivery_mode]}` : 'bot'}{bot?.muted ? ' · silenciado' : ''}
            </span>
          </div>
        </header>

        <main onClick={(e) => { if (e.target === e.currentTarget) setSelected(null); }} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '6px 12px 10px' }}>
          <div style={{ width: '100%', maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column' }}>
            {q.hasNextPage && <button type="button" className="btn" style={{ alignSelf: 'center', marginTop: 8 }} onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>Carregar anteriores</button>}
            {q.isLoading && <p className="muted" style={{ textAlign: 'center' }}>Carregando…</p>}
            {!q.isLoading && list.length === 0 && (
              <div style={{ margin: '48px auto', textAlign: 'center', maxWidth: 300, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <Avatar name={name} size={64} />
                <strong style={{ fontSize: 17 }}>Nenhuma mensagem ainda</strong>
                <span className="muted" style={{ fontSize: 14 }}>Quando o {name} mandar algo, aparece aqui.</span>
              </div>
            )}
            {list.map((m, i) => {
              const prev = list[i - 1];
              const day = dayLabel(m.date);
              const newDay = !prev || dayLabel(prev.date) !== day;
              const first = newDay || prev.from.is_bot !== m.from.is_bot || m.date - prev.date > GROUP_GAP;
              return (
                <Fragment key={m.message_id}>
                  {newDay && <div className="day-pill">{day}</div>}
                  <MessageItem
                    m={m}
                    botId={botId}
                    botName={name}
                    quoted={m.reply_to_message_id ? byId.get(m.reply_to_message_id) : undefined}
                    first={first}
                    selected={selected === m.message_id}
                    onSelect={() => setSelected((s) => (s === m.message_id ? null : m.message_id))}
                    onReply={startReply}
                  />
                </Fragment>
              );
            })}
            <div ref={endRef} style={{ height: 4 }} />
          </div>
        </main>

        <form onSubmit={send} style={{ flexShrink: 0, width: '100%', maxWidth: 848, margin: '0 auto', padding: '6px 10px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {replyTo && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: '6px 6px 6px 12px' }}>
              <span className="quote" style={{ flex: 1, minWidth: 0, margin: 0 }}><b>Respondendo a {replyTo.from.is_bot ? name : 'você'}</b><span>{replyTo.text}</span></span>
              <button type="button" aria-label="Cancelar resposta" onClick={() => setReplyTo(null)} style={{ width: 40, height: 40, borderRadius: 20, border: 'none', background: 'transparent', color: 'var(--text-2)', fontSize: 20 }}>×</button>
            </div>
          )}
          {error && <span role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</span>}
          <div className="composer">
            <div className="composer-field">
              <label htmlFor="msg" className="sr-only">Mensagem</label>
              <input id="msg" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Mensagem" autoComplete="off" enterKeyHint="send" />
            </div>
            <button type="submit" className="send-btn" aria-label="Enviar" disabled={sending || !text.trim()}><IconSend /></button>
          </div>
        </form>
      </div>
    </div>
  );
}
