import { Link } from 'react-router';
import type { ConversationDto } from '@central/shared';
import { useConversations } from '../core/queries.ts';
import { Screen } from '../ui/Screen.tsx';
import { useWide } from '../ui/useWide.ts';
import { Avatar } from '../ui/Avatar.tsx';
import { relativeTime } from '../ui/time.ts';
import { IconMuted } from '../ui/icons.tsx';

export function ConversationRow({ c, active }: { c: ConversationDto; active?: boolean }) {
  const m = c.last_message;
  return (
    <Link to={`/c/${c.bot.id}`} aria-current={active ? 'page' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 8px', borderRadius: 16, background: active ? 'var(--surface-2)' : 'transparent', color: 'inherit', textDecoration: 'none', minHeight: 64 }}>
      <Avatar name={c.bot.name} size={48} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.bot.name}</span>
          {c.bot.muted && <span aria-label="Silenciado" className="muted" style={{ display: 'flex' }}><IconMuted /></span>}
        </div>
        <div className="muted" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m ? (m.from.is_bot ? '' : 'Você: ') + m.text : 'Sem mensagens'}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
        {m && <span style={{ fontSize: 12, color: c.unread ? 'var(--accent)' : 'var(--text-2)' }}>{relativeTime(m.date)}</span>}
        {c.unread > 0 && <span aria-label={`${c.unread} não lidas`} style={{ background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 12, fontWeight: 800, borderRadius: 11, minWidth: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 6px' }}>{c.unread}</span>}
      </div>
    </Link>
  );
}

function List({ activeId }: { activeId?: number }) {
  const { data, isLoading } = useConversations();
  return (
    <>
      {isLoading && <p className="muted">Carregando…</p>}
      {data?.length === 0 && <p className="muted">Nenhuma conversa ainda.</p>}
      <div>{data?.map((c) => <ConversationRow key={c.bot.id} c={c} active={c.bot.id === activeId} />)}</div>
    </>
  );
}

/** Left pane of the split view on tablet/desktop. */
export function ConversationsPane({ activeId }: { activeId?: number }) {
  return (
    <aside style={{ width: 360, flexShrink: 0, borderRight: '1px solid var(--border)', height: '100%', overflowY: 'auto', padding: '20px 12px' }}>
      <h1 style={{ margin: '0 8px 12px', fontSize: 24, fontWeight: 800 }}>Conversas</h1>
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
        <div className="muted" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>Escolha uma conversa para abrir aqui.</div>
      </div>
    );
  }
  return <Screen title="Conversas"><List /></Screen>;
}
