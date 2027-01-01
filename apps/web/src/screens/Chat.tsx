import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { messagePreview, type Message } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { chronological, keys, upsertMessage, useBots, useMessages } from '../core/queries.ts';
import { allowsReply, getRenderer } from '../plugins/registry.ts';
import { Avatar, botIdentity } from '../ui/Avatar.tsx';
import { InlineButtons } from '../ui/InlineButtons.tsx';
import { MessagePhoto } from '../ui/MessagePhoto.tsx';
import { shrinkPhoto } from '../core/photo.ts';
import { ShapeBubble } from '../ui/ShapeBubble.tsx';
import { IconBack, IconPhoto, IconSend } from '../ui/icons.tsx';
import { clock } from '../ui/time.ts';
import { useWide } from '../ui/useWide.ts';
import { ConversationsPane } from './Conversations.tsx';

const STATUS: Record<string, string> = { webhook: 'online', polling: 'online', ws: 'online agora' };
const PRIOS: [Message['priority'], string][] = [['low', 'Baixa'], ['normal', 'Normal'], ['high', 'Alta']];
const GROUP_GAP = 5 * 60; // seconds: same sender within 5 min = same group

const S = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
const IcReply = () => <svg {...S}><path d="M9 14L4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 6 6v5" /></svg>;
const IcCopy = () => <svg {...S}><rect x="9" y="9" width="12" height="12" rx="2.5" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></svg>;
const IcDown = () => <svg {...S}><path d="M6 9l6 6 6-6" /></svg>;
const IcClose = () => <svg {...S} style={{ width: 20, height: 20 }}><path d="M6 6l12 12M18 6L6 18" /></svg>;
const Ticks = () => <svg viewBox="0 0 18 12" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 6.5l3.2 3.2L10.5 2.5M7.5 9.2l.5.5L16.5 2.5" /></svg>;

function dayLabel(unix: number) {
  const d = new Date(unix * 1000);
  const t = new Date();
  if (d.toDateString() === t.toDateString()) return 'Hoje';
  if (d.toDateString() === new Date(t.getTime() - 86_400_000).toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
}

function jumpTo(id: number) {
  const el = document.querySelector<HTMLElement>(`[data-msg="${id}"]`);
  if (!el) return;
  el.scrollIntoView({ block: 'center' });
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}

interface ItemProps {
  m: Message;
  botId: number;
  botName: string;
  botAvatar?: string | null;
  quoted?: Message;
  first: boolean;
  last: boolean;
  enter: boolean;
  selected: boolean;
  onSelect: () => void;
  onReply: (m: Message) => void;
  onPriority?: (m: Message, p: Message['priority']) => void;
}

function MessageItem({ m, botId, botName, botAvatar, quoted, first, last, enter, selected, onSelect, onReply, onPriority }: ItemProps) {
  const mine = !m.from.is_bot;
  const R = getRenderer(m.type);
  const high = m.priority === 'high';
  const note = m.type === 'notification' || high;
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(m.text); setCopied(true); } catch { /* clipboard blocked */ } };
  const shape = !m.photo && (m.type === 'conversation' || m.type === 'notification') && typeof document !== 'undefined' && document.documentElement.dataset.bubble === 'shape';
  const cls = ['bubble', m.photo && 'has-photo', first && 'tail', last && 'end', note && 'note', high && 'high', m.priority === 'low' && 'low'].filter(Boolean).join(' ');
  return (
    <div data-msg={m.message_id} className={`msg-row ${mine ? 'mine' : 'bot'}${enter ? ' msg-enter' : ''}${selected ? ' selected' : ''}`} style={{ marginTop: first ? 14 : 2 }}>
      {!mine && <div className="msg-av">{first && <Avatar name={botName} src={botAvatar} size={34} />}</div>}
      <div className="msg-col">
        <div className="msg-stack">
          {shape && quoted && (
            <>
              <span className="reply-label"><IcReply />{mine ? `Você respondeu ${quoted.from.is_bot ? botName : 'a si mesmo'}` : `${botName} respondeu ${quoted.from.is_bot ? '' : 'você'}`.trim()}</span>
              <button type="button" className="reply-ghost" onClick={() => jumpTo(quoted.message_id)} aria-label={`Ir para a mensagem citada de ${quoted.from.is_bot ? botName : 'você'}`}>{messagePreview(quoted)}</button>
            </>
          )}
          {shape ? (
            <ShapeBubble className={[note && 'note', high && 'high', m.priority === 'low' && 'low'].filter(Boolean).join(' ')} radius={20} onClick={onSelect}>
              {high && <span className="tag-in">Alta prioridade{'\n'}</span>}<span style={{ overflowWrap: 'anywhere' }}>{m.text}</span>
            </ShapeBubble>
          ) : <div className={cls} role="button" tabIndex={0} aria-expanded={selected} onClick={onSelect} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}>
            {high && <span className="tag">Alta prioridade</span>}
            {quoted && (
              <button type="button" className="quote" onClick={(e) => { e.stopPropagation(); jumpTo(quoted.message_id); }} aria-label={`Ir para a mensagem citada de ${quoted.from.is_bot ? botName : 'você'}`}>
                <IcReply /><b>{quoted.from.is_bot ? botName : 'Você'}</b><span>{messagePreview(quoted)}</span>
              </button>
            )}
            {m.photo && <MessagePhoto photo={m.photo} alt={m.text} />}
            {m.text && <R message={m} botId={botId} />}
            <span className="meta">{m.edit_date ? 'editada ' : ''}{clock(m.date)}{mine && <Ticks />}</span>
          </div>}
          {!mine && <InlineButtons message={m} botId={botId} attached />}
        </div>
        {shape && (last || selected || m.edit_date) && <span className="msg-foot">{m.edit_date ? 'editada ' : ''}{clock(m.date)}{mine && <Ticks />}</span>}
        {selected && (
          <div className="msg-actions">
            {!mine && allowsReply(m) && <button type="button" onClick={() => onReply(m)}><IcReply />Responder</button>}
            {m.text && <button type="button" onClick={copy}><IcCopy />{copied ? 'Copiado' : 'Copiar'}</button>}
          </div>
        )}
        {selected && !mine && onPriority && (
          <div className="msg-prio" role="group" aria-label="Prioridade">
            {PRIOS.map(([p, label]) => (
              <button key={p} type="button" aria-pressed={m.priority === p} className={m.priority === p ? `on ${p}` : p} onClick={() => onPriority(m, p)}>{label}</button>
            ))}
          </div>
        )}
      </div>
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
  const [photo, setPhoto] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [away, setAway] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const seen = useRef<Set<number> | null>(null);
  const lastId = list.at(-1)?.message_id;
  const lastMine = list.at(-1) ? !list.at(-1)!.from.is_bot : false;
  const lastRead = useRef<number | undefined>(undefined);
  const wide = useWide();

  // Messages already loaded on first paint don't animate; ones that arrive later do.
  if (seen.current === null && list.length) seen.current = new Set(list.map((m) => m.message_id));

  const toBottom = (smooth = true) => {
    const el = scrollRef.current;
    if (el) el.scrollTo?.({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
  };
  useLayoutEffect(() => {
    if (!lastId) return;
    if (!away || lastMine) toBottom(seen.current?.has(lastId) === false);
    seen.current?.add(lastId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);
  useEffect(() => {
    if (!lastId || lastRead.current === lastId) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    lastRead.current = lastId;
    void api.read(botId, lastId).then(() => qc.invalidateQueries({ queryKey: keys.conversations })).catch(() => {});
  }, [api, botId, lastId, qc]);

  function onScroll() {
    const el = scrollRef.current;
    if (el) setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 240);
  }

  async function changePriority(m: Message, priority: Message['priority']) {
    if (m.priority === priority) return;
    try { upsertMessage(qc, botId, await api.setPriority(botId, m.message_id, priority)); }
    catch { setError('Não foi possível mudar a prioridade. Tente de novo.'); }
  }

  function startReply(m: Message) {
    setReplyTo(m);
    setSelected(null);
    inputRef.current?.focus();
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    try { setPhoto(await shrinkPhoto(file, 1600)); inputRef.current?.focus(); }
    catch { setError('Não deu pra abrir essa foto. Tente outra.'); }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if ((!t && !photo) || sending) return;
    setSending(true);
    setError(null);
    try {
      const m = await api.reply(botId, t, replyTo?.message_id, ...(photo ? [photo] : []));
      upsertMessage(qc, botId, m);
      setText('');
      setPhoto(null);
      if (inputRef.current) inputRef.current.style.height = 'auto';
      setReplyTo(null);
    } catch { setError('A mensagem não foi enviada. Confira a conexão e tente de novo.'); }
    finally { setSending(false); }
  }

  const name = bot?.name ?? 'Conversa';
  const sameGroup = (a: Message | undefined, b: Message | undefined) =>
    !!a && !!b && !a.reply_markup?.inline_keyboard?.length && a.from.is_bot === b.from.is_bot && Math.abs(b.date - a.date) <= GROUP_GAP && dayLabel(a.date) === dayLabel(b.date);

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      {wide && <ConversationsPane activeId={botId} />}
      <div style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', '--bot': botIdentity(name).color } as CSSProperties}>
        <header className="chat-head">
          {!wide && <Link to="/conversas" aria-label="Voltar" className="icon-btn" style={{ width: 'var(--touch)', height: 'var(--touch)', color: 'var(--text)' }}><IconBack /></Link>}
          {wide && <span style={{ width: 6 }} />}
          <Avatar name={name} src={bot?.avatar} size={42} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <h1>{name}</h1>
            <span className="sub">{bot ? STATUS[bot.delivery_mode] : 'bot'}{bot?.muted ? ', silenciado' : ''}</span>
          </div>
        </header>

        <div className="chat-wall" style={{ flex: 1, minHeight: 0 }}>
          <main ref={scrollRef} className="chat-scroll" onScroll={onScroll} onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('msg-list')) setSelected(null); }}>
            <div className="msg-list" style={{ width: '100%', maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', minHeight: '100%', justifyContent: 'flex-end' }}>
              {q.hasNextPage && <button type="button" className="btn" style={{ alignSelf: 'center', marginTop: 8 }} onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}>Carregar anteriores</button>}
              {q.isLoading && <p className="muted" style={{ textAlign: 'center' }}>Carregando…</p>}
              {!q.isLoading && list.length === 0 && (
                <div className="chat-empty">
                  <Avatar name={name} src={bot?.avatar} size={64} />
                  <strong style={{ fontSize: 17 }}>Nenhuma mensagem ainda</strong>
                  <span className="muted" style={{ fontSize: 14 }}>Quando {name} enviar uma notificação, ela aparece aqui.</span>
                </div>
              )}
              {list.map((m, i) => {
                const prev = list[i - 1];
                const next = list[i + 1];
                const day = dayLabel(m.date);
                const newDay = !prev || dayLabel(prev.date) !== day;
                return (
                  <Fragment key={m.message_id}>
                    {newDay && <div className="day-pill">{day}</div>}
                    <MessageItem
                      m={m}
                      botId={botId}
                      botName={name}
                      botAvatar={bot?.avatar}
                      quoted={m.reply_to_message_id ? byId.get(m.reply_to_message_id) : undefined}
                      first={!sameGroup(prev, m)}
                      last={!sameGroup(m, next)}
                      enter={seen.current !== null && !seen.current.has(m.message_id)}
                      selected={selected === m.message_id}
                      onSelect={() => setSelected((s) => (s === m.message_id ? null : m.message_id))}
                      onReply={startReply}
                      onPriority={changePriority}
                    />
                  </Fragment>
                );
              })}
            </div>
          </main>
          {away && <button type="button" className="to-bottom" aria-label="Ir para a última mensagem" onClick={() => toBottom()}><IcDown /></button>}
        </div>

        <form onSubmit={send} className="composer-bar">
          <div className="composer-inner">
            {replyTo && (
              <div className="reply-card">
                <span className="quote"><IcReply /><b>Respondendo a {replyTo.from.is_bot ? name : 'você'}</b><span>{messagePreview(replyTo)}</span></span>
                <button type="button" className="icon-btn" aria-label="Cancelar resposta" onClick={() => setReplyTo(null)}><IcClose /></button>
              </div>
            )}
            {photo && (
              <div className="photo-draft">
                <img src={photo} alt="Foto que vai ser enviada" />
                <button type="button" className="icon-btn" aria-label="Tirar foto da mensagem" onClick={() => setPhoto(null)}><IcClose /></button>
              </div>
            )}
            {error && <span role="alert" style={{ color: 'var(--danger)', fontSize: 13, padding: '0 6px' }}>{error}</span>}
            <div className="composer">
              <label className="icon-btn photo-pick" style={{ width: 44, height: 48 }}>
                <IconPhoto />
                <input type="file" accept="image/*" className="sr-only" aria-label="Escolher foto" disabled={sending} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f); }} />
              </label>
              <div className="composer-field">
                <label htmlFor="msg" className="sr-only">Mensagem</label>
                <textarea id="msg" ref={inputRef} rows={1} value={text} placeholder={`Mensagem para ${name}`} autoComplete="off" enterKeyHint="send"
                  onChange={(e) => { setText(e.target.value); const el = e.target; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 140) + 'px'; }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
              </div>
              <button type="submit" className="send-btn" aria-label="Enviar" disabled={sending || (!text.trim() && !photo)}><IconSend /></button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
