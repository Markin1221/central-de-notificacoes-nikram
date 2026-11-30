const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <div aria-hidden="true" style={{ width: size, height: size, borderRadius: size / 2, flexShrink: 0, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: size * 0.34 }}>
      {initials(name)}
    </div>
  );
}
