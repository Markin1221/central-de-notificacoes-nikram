import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import type { HomeSection } from '@central/shared';
import { useEffectiveLayout } from '../theme/store.ts';
import { StatsSection } from './home/StatsSection.tsx';
import type { ConversationDto } from '@central/shared';
import { useConversations } from '../core/queries.ts';
import { getRenderer } from '../plugins/registry.ts';
import { Screen } from '../ui/Screen.tsx';
import { Avatar, botIdentity } from '../ui/Avatar.tsx';
import { MessagePhoto } from '../ui/MessagePhoto.tsx';
import { InlineButtons } from '../ui/InlineButtons.tsx';
import { relativeTime } from '../ui/time.ts';
import { IconPlus } from '../ui/icons.tsx';
import { ConversationRow } from './Conversations.tsx';

function PendingCard({ c }: { c: ConversationDto }) {
  const m = c.last_message!;
  const R = getRenderer(m.type);
  return (
    <article className="ask" style={{ '--bot': botIdentity(c.bot.name).color } as CSSProperties}>
      <Link to={`/c/${c.bot.id}`}>
        <div className="who">
          <Avatar name={c.bot.name} src={c.bot.avatar} size={44} />
          <div><strong>{c.bot.name}</strong><span className="hint">{relativeTime(m.date)}</span></div>
          {m.priority === 'high' && <span className="tag-high">Alta</span>}
        </div>
        {m.text && <div className="what"><R message={m} botId={c.bot.id} /></div>}
      </Link>
      {m.photo && <MessagePhoto photo={m.photo} alt={m.text} />}
      <InlineButtons message={m} botId={c.bot.id} />
    </article>
  );
}

export function Home() {
  const { data, isLoading } = useConversations();
  const list = data ?? [];
  const pending = list.filter((c) => c.pending_actions > 0 && c.last_message)
    .sort((a, b) => Number(b.last_message!.priority === 'high') - Number(a.last_message!.priority === 'high'));
  const rest = list.filter((c) => !pending.includes(c));
  const cfg = useEffectiveLayout();
  const sections: Record<HomeSection, ReactNode> = {
    stats: <StatsSection key="stats" list={list} />,
    pending: pending.length > 0 ? (
      <section key="pending" aria-labelledby="pend">
        <h2 id="pend" className="sec-title" style={{ marginTop: 0 }}>Precisam de você <span className="n">{pending.length}</span></h2>
        <div className="ask-grid">{pending.map((c) => <PendingCard key={c.bot.id} c={c} />)}</div>
      </section>
    ) : null,
    conversations: rest.length > 0 ? (
      <section key="conversations" aria-labelledby="rest">
        <h2 id="rest" className="sec-title">Conversas</h2>
        <div className="list">{rest.map((c) => <ConversationRow key={c.bot.id} c={c} />)}</div>
      </section>
    ) : null,
  };
  return (
    <Screen wide title="Central" actions={<Link to="/bots" className="btn-icon" aria-label="Novo bot" ><IconPlus /></Link>}>
      {isLoading && <p className="muted">Carregando…</p>}
      {!isLoading && list.length === 0 && (
        <div className="card stack" style={{ padding: 24 }}>
          <h2>Nenhum bot ainda</h2>
          <span className="muted">Crie um bot, copie o token e mande a primeira mensagem do seu projeto.</span>
          <Link to="/bots" className="btn btn-primary">Criar bot</Link>
        </div>
      )}
      {list.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {cfg.home.sections.filter((k) => !cfg.home.hidden.includes(k)).map((k) => sections[k])}
        </div>
      )}
    </Screen>
  );
}
