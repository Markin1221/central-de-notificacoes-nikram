import type { ConversationDto } from '@central/shared';

const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() / 1000; };

export function StatsSection({ list }: { list: ConversationDto[] }) {
  const pending = list.filter((c) => c.pending_actions > 0).length;
  const unread = list.reduce((n, c) => n + c.unread, 0);
  const high = list.filter((c) => c.last_message?.priority === 'high' && c.last_message.date >= startOfDay()).length;
  const tile = (n: number, label: string, tone: 'accent' | 'plain' | 'danger') => (
    <div className="card" style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, background: tone === 'accent' ? 'var(--accent-soft)' : tone === 'danger' ? 'var(--danger-soft)' : 'var(--surface)' }}>
      <span style={{ fontFamily: 'var(--font-heading)', fontSize: 28, fontWeight: 800, color: tone === 'accent' ? 'var(--accent)' : tone === 'danger' ? 'var(--danger)' : 'var(--text)' }}>{n}</span>
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)' }}>{label}</span>
    </div>
  );
  return (
    <section aria-label="Resumo" style={{ display: 'flex', gap: 10 }}>
      {tile(pending, 'precisam de você', 'accent')}
      {tile(unread, 'não lidas', 'plain')}
      {tile(high, 'alertas altos', 'danger')}
    </section>
  );
}
