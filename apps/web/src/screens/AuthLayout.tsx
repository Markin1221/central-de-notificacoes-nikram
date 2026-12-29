import type { ReactNode } from 'react';

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="auth">
      <div>
        <div>
          <img src="/icons/icon-192.png" alt="" width={64} height={64} style={{ borderRadius: 18, display: 'block' }} />
          <h1>{title}</h1>
          <p className="muted" style={{ margin: 0 }}>{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
