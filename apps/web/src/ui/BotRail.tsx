import { NavLink } from 'react-router';
import { useConversations } from '../core/queries.ts';
import { Avatar } from './Avatar.tsx';
import { IconPlus } from './icons.tsx';
import { NAV } from './BottomNav.tsx';

/** Preset B: Discord-like column of bots (one icon per bot + unread count). */
export function BotRail({ withMainNav }: { withMainNav: boolean }) {
  const { data } = useConversations();
  const cell = { width: 48, height: 48, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' as const };
  return (
    <div style={{ width: 72, flexShrink: 0, height: '100%', overflowY: 'auto', background: 'var(--nav-bg)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 'calc(14px + env(safe-area-inset-top)) 0 calc(14px + env(safe-area-inset-bottom))' }}>
      {withMainNav && (
        <nav aria-label="Principal" style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
          {NAV.map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end} aria-label={label} title={label} style={({ isActive }) => ({ ...cell, height: 44, color: isActive ? 'var(--accent)' : 'var(--text-2)', background: isActive ? 'var(--accent-soft)' : 'transparent' })}><Icon /></NavLink>
          ))}
          <div style={{ width: 32, height: 2, borderRadius: 1, background: 'var(--border)', margin: '4px 0' }} />
        </nav>
      )}
      <nav aria-label="Seus bots" style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
        {data?.map((c) => (
          <NavLink key={c.bot.id} to={`/c/${c.bot.id}`} title={c.bot.name} aria-label={c.bot.name} style={({ isActive }) => ({ ...cell, borderRadius: 16, outline: isActive ? '2px solid var(--accent)' : 'none', outlineOffset: 2, textDecoration: 'none' })}>
            <Avatar name={c.bot.name} src={c.bot.avatar} size={48} />
            {c.unread > 0 && <span aria-label={`${c.unread} não lidas`} style={{ position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, background: 'var(--danger)', color: '#fff', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px', border: '2px solid var(--bg)' }}>{c.unread}</span>}
          </NavLink>
        ))}
        <NavLink to="/bots" aria-label="Novo bot" style={{ ...cell, borderRadius: 24, border: '1.5px dashed var(--border-strong)', color: 'var(--accent)' }}><IconPlus /></NavLink>
      </nav>
    </div>
  );
}
