import type { ButtonHTMLAttributes } from 'react';

export function Button({ variant = 'default', loading, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'danger'; loading?: boolean }) {
  const cls = ['btn', variant === 'primary' && 'btn-primary', variant === 'danger' && 'btn-danger', className].filter(Boolean).join(' ');
  return <button className={cls} aria-busy={loading || undefined} disabled={loading || rest.disabled} {...rest}>{loading ? '…' : children}</button>;
}

export function IconButton({ label, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button className="btn-icon" aria-label={label} title={label} {...rest} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', ...rest.style }}>{children}</button>;
}
