import type { ReactNode } from 'react';

export function Screen({ title, actions, children, footer, pattern = false }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; footer?: ReactNode; pattern?: boolean }) {
  return (
    <div className={pattern ? 'pattern-bg' : undefined} style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', paddingTop: 'env(safe-area-inset-top)' }}>
      {(title || actions) && (
        <header style={{ padding: '20px 20px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {typeof title === 'string' ? <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: -0.5 }}>{title}</h1> : title}
          {actions && <div style={{ display: 'flex', gap: 8 }}>{actions}</div>}
        </header>
      )}
      <main style={{ flex: 1, padding: '0 16px', paddingBottom: footer ? 'calc(88px + env(safe-area-inset-bottom))' : 'calc(20px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</main>
      {footer}
    </div>
  );
}
