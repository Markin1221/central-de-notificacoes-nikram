import { AlarmOverlay } from './AlarmOverlay.tsx';
import type { ReactNode } from 'react';
import { PRESETS } from '@central/shared';
import { useEffectiveLayout } from '../theme/store.ts';
import { BottomNav, SideNav } from './BottomNav.tsx';
import { BotRail } from './BotRail.tsx';
import { useWide } from './useWide.ts';

/**
 * Full-height app frame (100dvh): content scrolls inside, navigation never floats over it.
 * Slots keep a fixed order so switching layouts never remounts the screen (drafts survive).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const wide = useWide();
  const cfg = useEffectiveLayout();
  const nav = cfg.nav === 'auto' ? PRESETS[cfg.preset].defaultNav : cfg.nav;
  const rail = nav === 'rail';
  const row = wide || rail;
  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: row ? 'row' : 'column', overflow: 'hidden' }}>
      {wide ? <SideNav /> : null}
      {rail ? <BotRail withMainNav={!wide} /> : null}
      <div className="app-content" style={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain' }}>{children}</div>
      {!wide && !rail ? <BottomNav /> : null}
      <AlarmOverlay />
    </div>
  );
}
