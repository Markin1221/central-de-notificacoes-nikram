import type { ReactNode } from 'react';

export function Screen({ title, actions, children, wide = false }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; footer?: ReactNode; pattern?: boolean; wide?: boolean }) {
  return (
    <div style={{ minHeight: '100%', width: '100%', maxWidth: wide ? 1100 : 760, margin: '0 auto', display: 'flex', flexDirection: 'column', paddingTop: 'env(safe-area-inset-top)' }}>
      {(title || actions) && (
        <header style={{ padding: '20px 20px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {typeof title === 'string' ? <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: -0.5 }}>{title}</h1> : title}
          {actions && <div style={{ display: 'flex', gap: 8 }}>{actions}</div>}
        </header>
      )}
      <main style={{ flex: 1, padding: '0 16px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</main>
    </div>
  );
}
