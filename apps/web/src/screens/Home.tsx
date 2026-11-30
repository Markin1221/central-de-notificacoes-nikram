import { Link } from 'react-router';
import type { ConversationDto } from '@central/shared';
import { useConversations } from '../core/queries.ts';
import { getRenderer } from '../plugins/registry.ts';
import { Screen } from '../ui/Screen.tsx';
import { Avatar } from '../ui/Avatar.tsx';
import { Bubble, HighBadge } from '../ui/Bubble.tsx';
import { InlineButtons } from '../ui/InlineButtons.tsx';
import { relativeTime } from '../ui/time.ts';
import { IconPlus } from '../ui/icons.tsx';
import { ConversationRow } from './Conversations.tsx';

function PendingCard({ c }: { c: ConversationDto }) {
  const m = c.last_message!;
  const R = getRenderer(m.type);
  return (
    <article className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Link to={`/c/${c.bot.id}`} style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'inherit', textDecoration: 'none' }}>
        <Avatar name={c.bot.name} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 16 }}>{c.bot.name}</div>
          <div className="muted" style={{ fontSize: 12 }}>{relativeTime(m.date)}</div>
        </div>
        {m.priority === 'high' && <HighBadge />}
      </Link>
      <Bubble><R message={m} botId={c.bot.id} /></Bubble>
      <InlineButtons message={m} botId={c.bot.id} />
    </article>
  );
}

export function Home() {
  const { data, isLoading } = useConversations();
  const list = data ?? [];
  const pending = list.filter((c) => c.pending_actions > 0 && c.last_message);
  const rest = list.filter((c) => !pending.includes(c));
  return (
    <Screen wide title="Central" actions={<Link to="/bots" className="btn-icon" aria-label="Novo bot" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--accent)', color: 'var(--on-accent)', border: 'none' }}><IconPlus /></Link>}>
      {isLoading && <p className="muted">Carregando…</p>}
      {!isLoading && list.length === 0 && (
        <div className="card" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12, padding: 24 }}>
          <strong style={{ fontSize: 18 }}>Nenhum bot ainda</strong>
          <span className="muted">Crie um bot, copie o token e mande a primeira mensagem do seu projeto.</span>
          <Link to="/bots" className="btn btn-primary" style={{ textDecoration: 'none' }}>Criar bot</Link>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 16, alignItems: 'start' }}>
      {pending.length > 0 && (
        <section aria-labelledby="pend" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 id="pend" style={{ margin: '0 4px', fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>Precisam de você · {pending.length}</h2>
          {pending.map((c) => <PendingCard key={c.bot.id} c={c} />)}
        </section>
      )}
      {rest.length > 0 && (
        <section aria-labelledby="rest" style={{ display: 'flex', flexDirection: 'column' }}>
          <h2 id="rest" style={{ margin: '6px 4px', fontSize: 13, fontWeight: 700, color: 'var(--text-2)' }}>Conversas</h2>
          {rest.map((c) => <ConversationRow key={c.bot.id} c={c} />)}
        </section>
      )}
      </div>
    </Screen>
  );
}
