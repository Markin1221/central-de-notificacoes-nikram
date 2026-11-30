import type { ReactNode } from 'react';

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="pattern-bg" style={{ minHeight: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'calc(24px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom))' }}>
      <div style={{ maxWidth: 420, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img src="/icons/icon-192.png" alt="" width={52} height={52} style={{ borderRadius: 16 }} />
          <div>
            <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: -0.5 }}>{title}</h1>
            <p className="muted" style={{ margin: 0 }}>{subtitle}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
