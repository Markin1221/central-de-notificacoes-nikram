import { NavLink } from 'react-router';
import { useConversations } from '../core/queries.ts';
import { IconBot, IconChat, IconHome, IconSettings } from './icons.tsx';

const items = [
  { to: '/', label: 'Início', Icon: IconHome, end: true },
  { to: '/conversas', label: 'Conversas', Icon: IconChat },
  { to: '/bots', label: 'Bots', Icon: IconBot },
  { to: '/ajustes', label: 'Ajustes', Icon: IconSettings },
];

export function BottomNav() {
  const { data } = useConversations();
  const unread = (data ?? []).reduce((n, c) => n + c.unread, 0);
  return (
    <nav aria-label="Principal" style={{ position: 'fixed', left: 16, right: 16, bottom: 'calc(12px + env(safe-area-inset-bottom))', height: 66, borderRadius: 32, background: 'rgba(11,20,26,.8)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-around', zIndex: 10, maxWidth: 560, margin: '0 auto' }}>
      {items.map(({ to, label, Icon, end }) => (
        <NavLink key={to} to={to} end={end} style={({ isActive }) => ({ color: isActive ? 'var(--accent)' : 'var(--text-2)', textDecoration: 'none', fontSize: 12, fontWeight: isActive ? 800 : 700, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 60, minHeight: 48, justifyContent: 'center', position: 'relative' })}>
          <Icon />
          {label}
          {to === '/conversas' && unread > 0 && <span aria-label={`${unread} não lidas`} style={{ position: 'absolute', top: 0, right: 8, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 11, fontWeight: 800, borderRadius: 9, padding: '0 6px' }}>{unread}</span>}
        </NavLink>
      ))}
    </nav>
  );
}
