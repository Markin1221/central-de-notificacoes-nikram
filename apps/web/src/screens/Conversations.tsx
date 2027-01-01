import { Link } from 'react-router';
import { messagePreview, type ConversationDto } from '@central/shared';
import { useConversations } from '../core/queries.ts';
import { Screen } from '../ui/Screen.tsx';
import { useWide } from '../ui/useWide.ts';
import { Avatar } from '../ui/Avatar.tsx';
import { relativeTime } from '../ui/time.ts';
import { Count } from '../ui/BottomNav.tsx';
import { IconChat, IconMuted } from '../ui/icons.tsx';

export function ConversationRow({ c, active }: { c: ConversationDto; active?: boolean }) {
  const m = c.last_message;
  return (
    <Link to={`/c/${c.bot.id}`} aria-current={active ? 'page' : undefined} className={`row conv${c.unread ? ' unread' : ''}${active ? ' active' : ''}`}>
      <Avatar name={c.bot.name} src={c.bot.avatar} size={50} />
      <div className="grow">
        <div className="top">
          <span className="name ell">{c.bot.name}</span>
          {c.bot.muted && <span aria-label="Silenciado" className="muted-ic"><IconMuted /></span>}
          {m && <span className="time">{relativeTime(m.date)}</span>}
        </div>
        <div className="bottom">
          <span className="preview">{m ? (m.from.is_bot ? '' : 'Você: ') + messagePreview(m) : 'Sem mensagens'}</span>
          {c.unread > 0 && <Count n={c.unread} />}
        </div>
      </div>
    </Link>
  );
}

function List({ activeId }: { activeId?: number }) {
  const { data, isLoading } = useConversations();
  return (
    <>
      {isLoading && <p className="muted">Carregando…</p>}
      {data?.length === 0 && <p className="muted">Nenhuma conversa ainda. Quando um bot enviar uma mensagem, ela aparece aqui.</p>}
      {!!data?.length && <div className="list">{data.map((c) => <ConversationRow key={c.bot.id} c={c} active={c.bot.id === activeId} />)}</div>}
    </>
  );
}

/** Left pane of the split view on tablet/desktop. */
export function ConversationsPane({ activeId }: { activeId?: number }) {
  return (
    <aside style={{ width: 360, flexShrink: 0, borderRight: '1px solid var(--border)', height: '100%', overflowY: 'auto', padding: '20px 12px' }}>
      <h1 style={{ margin: '0 8px 14px', fontSize: 26, fontWeight: 700 }}>Conversas</h1>
      <List activeId={activeId} />
    </aside>
  );
}

export function Conversations() {
  const wide = useWide();
  if (wide) {
    return (
      <div style={{ display: 'flex', height: '100%' }}>
        <ConversationsPane />
        <div className="muted" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}><IconChat />Escolha uma conversa para abrir aqui.</div>
      </div>
    );
  }
  return <Screen title="Conversas"><List /></Screen>;
}
