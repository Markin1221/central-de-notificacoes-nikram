import type { ReactNode } from 'react';
import { BottomNav, SideNav } from './BottomNav.tsx';
import { useWide } from './useWide.ts';

/** Full-height app frame (100dvh): content scrolls inside, navigation never floats over it. */
export function AppShell({ children }: { children: ReactNode }) {
  const wide = useWide();
  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: wide ? 'row' : 'column', overflow: 'hidden' }}>
      {wide && <SideNav />}
      <div style={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain' }}>{children}</div>
      {!wide && <BottomNav />}
    </div>
  );
}
