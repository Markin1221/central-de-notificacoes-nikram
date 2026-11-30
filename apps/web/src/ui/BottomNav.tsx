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
    <nav aria-label="Principal" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 10, background: 'var(--nav-bg)', backdropFilter: 'blur(18px) saturate(1.4)', WebkitBackdropFilter: 'blur(18px) saturate(1.4)', borderTop: '1px solid var(--border)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div style={{ maxWidth: 560, margin: '0 auto', height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
        {items.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, minWidth: 64, minHeight: 52, justifyContent: 'center' }}>
            {({ isActive }) => (
              <>
                <span style={{ position: 'relative', width: 56, height: 30, borderRadius: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', background: isActive ? 'var(--accent-soft)' : 'transparent', color: isActive ? 'var(--accent)' : 'var(--text-2)', transition: 'background .2s ease' }}>
                  <Icon />
                  {to === '/conversas' && unread > 0 && <span aria-label={`${unread} não lidas`} style={{ position: 'absolute', top: -4, right: 6, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 10, fontWeight: 800, borderRadius: 8, minWidth: 16, height: 16, padding: '0 4px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--surface)' }}>{unread}</span>}
                </span>
                <span style={{ fontSize: 11, fontWeight: isActive ? 800 : 600, color: isActive ? 'var(--text)' : 'var(--text-2)' }}>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
