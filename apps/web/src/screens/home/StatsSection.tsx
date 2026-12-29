import type { ConversationDto } from '@central/shared';

const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() / 1000; };

export function StatsSection({ list }: { list: ConversationDto[] }) {
  const pending = list.filter((c) => c.pending_actions > 0).length;
  const unread = list.reduce((n, c) => n + c.unread, 0);
  const high = list.filter((c) => c.last_message?.priority === 'high' && c.last_message.date >= startOfDay()).length;
  const cell = (n: number, label: string, color?: string) => <div><strong className={n ? undefined : 'zero'} style={n ? { color } : undefined}>{n}</strong><span className="hint">{label}</span></div>;
  return (
    <section aria-label="Resumo" className="figures">
      {cell(pending, 'esperam você')}
      {cell(unread, 'não lidas')}
      {cell(high, high === 1 ? 'urgente hoje' : 'urgentes hoje', 'var(--danger)')}
    </section>
  );
}
