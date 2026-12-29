import { NavLink, useLocation } from 'react-router';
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

export const Count = ({ n }: { n: number }) => <span className="count" aria-label={`${n} não lidas`}>{n > 99 ? '99+' : n}</span>;

/** Phone navigation: last row of the app shell (not fixed), so it sits exactly at the bottom of the visible area. */
export function BottomNav() {
  const unread = useUnread();
  // An open conversation takes the whole screen; its back button leads out.
  if (useLocation().pathname.startsWith('/c/')) return null;
  return (
    <nav aria-label="Principal" className="nav">
      <div>
        {NAV.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end}>
            <span className="ic"><Icon />{to === '/conversas' && unread > 0 && <Count n={unread} />}</span>
            {label}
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
    <nav aria-label="Principal" className="side">
      <div className="brand"><img src="/icons/icon-192.png" alt="" width={36} height={36} style={{ borderRadius: 10 }} /><span>Central</span></div>
      {NAV.map(({ to, label, Icon, end }) => (
        <NavLink key={to} to={to} end={end}><Icon />{label}{to === '/conversas' && unread > 0 && <Count n={unread} />}</NavLink>
      ))}
    </nav>
  );
}
