import type { ReactNode } from 'react';

export function Bubble({ mine, children, high }: { mine?: boolean; children: ReactNode; high?: boolean }) {
  return (
    <div style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%', minWidth: 0, background: mine ? 'var(--mine)' : 'var(--surface-2)', color: mine ? 'var(--on-mine)' : 'var(--text)', borderRadius: mine ? 'var(--radius-bubble-mine)' : 'var(--radius-bubble)', padding: '10px 12px', border: high ? '1px solid var(--danger)' : undefined, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {children}
    </div>
  );
}

export const HighBadge = () => <span style={{ background: 'var(--danger-soft)', color: 'var(--on-danger-soft)', fontSize: 11, fontWeight: 800, borderRadius: 10, padding: '2px 9px', alignSelf: 'flex-start' }}>Alta</span>;
