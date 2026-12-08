import { NavLink } from 'react-router';
import { useConversations } from '../core/queries.ts';
import { IconBot, IconChat, IconHome, IconRoteiro, IconSettings } from './icons.tsx';

export const NAV = [
  { to: '/', label: 'Início', Icon: IconHome, end: true },
  { to: '/conversas', label: 'Conversas', Icon: IconChat },
  { to: '/bots', label: 'Bots', Icon: IconBot },
  { to: '/roteiro', label: 'Roteiro', Icon: IconRoteiro },
  { to: '/ajustes', label: 'Ajustes', Icon: IconSettings },
];

export function useUnread() {
  const { data } = useConversations();
  return (data ?? []).reduce((n, c) => n + c.unread, 0);
}

const Badge = ({ n }: { n: number }) => <span aria-label={`${n} não lidas`} style={{ position: 'absolute', top: -4, right: 6, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 10, fontWeight: 800, borderRadius: 8, minWidth: 16, height: 16, padding: '0 4px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid var(--surface)' }}>{n}</span>;

/** Phone navigation: last row of the app shell (not fixed), so it sits exactly at the bottom of the visible area. */
export function BottomNav() {
  const unread = useUnread();
  return (
    <nav aria-label="Principal" style={{ flexShrink: 0, background: 'var(--nav-bg)', backdropFilter: 'blur(18px) saturate(1.4)', WebkitBackdropFilter: 'blur(18px) saturate(1.4)', borderTop: '1px solid var(--border)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div style={{ height: 'var(--nav-height)', display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
        {NAV.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, minWidth: 64, minHeight: 52, justifyContent: 'center' }}>
            {({ isActive }) => (
              <>
                <span style={{ position: 'relative', width: 'calc(var(--icon-size) * 2.4)', height: 'calc(var(--icon-size) * 1.4)', borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: isActive ? 'var(--accent-soft)' : 'transparent', color: isActive ? 'var(--accent)' : 'var(--text-2)', transition: 'background .2s ease' }}>
                  <Icon />
                  {to === '/conversas' && unread > 0 && <Badge n={unread} />}
                </span>
                <span style={{ fontSize: 'var(--nav-label)', fontWeight: isActive ? 800 : 600, color: isActive ? 'var(--text)' : 'var(--text-2)' }}>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/** Tablet/desktop navigation. */
export function SideNav() {
  const unread = useUnread();
  return (
    <nav aria-label="Principal" style={{ width: 232, flexShrink: 0, borderRight: '1px solid var(--border)', background: 'var(--nav-bg)', display: 'flex', flexDirection: 'column', gap: 6, padding: '24px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 18px' }}>
        <img src="/icons/icon-192.png" alt="" width={36} height={36} style={{ borderRadius: 10 }} />
        <span style={{ fontSize: 20, fontWeight: 800 }}>Central</span>
      </div>
      {NAV.map(({ to, label, Icon, end }) => (
        <NavLink key={to} to={to} end={end} style={({ isActive }) => ({ position: 'relative', display: 'flex', alignItems: 'center', gap: 12, minHeight: 46, padding: '0 14px', borderRadius: 14, textDecoration: 'none', fontWeight: isActive ? 800 : 600, color: isActive ? 'var(--accent)' : 'var(--text-2)', background: isActive ? 'var(--accent-soft)' : 'transparent' })}>
          <Icon />
          <span style={{ flex: 1 }}>{label}</span>
          {to === '/conversas' && unread > 0 && <span aria-label={`${unread} não lidas`} style={{ background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 12, fontWeight: 800, borderRadius: 10, padding: '1px 8px' }}>{unread}</span>}
        </NavLink>
      ))}
    </nav>
  );
}
