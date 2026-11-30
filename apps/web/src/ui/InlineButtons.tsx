import { useState } from 'react';
import type { Message } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { safeUrl } from '../plugins/format.ts';

export function InlineButtons({ message, botId }: { message: Message; botId: number }) {
  const api = useApi();
  const [state, setState] = useState<{ busy?: string; done?: string; error?: string }>({});
  const rows = message.reply_markup?.inline_keyboard ?? [];
  if (!rows.length) return null;

  async function press(data: string) {
    setState({ busy: data });
    try { await api.press(botId, message.message_id, data); setState({ done: data }); }
    catch { setState({ error: 'Não foi possível enviar' }); }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map((row, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {row.map((b, j) => {
            const first = i === 0 && j === 0;
            const style = { flex: '1 1 120px', minWidth: 0 };
            if ('url' in b) {
              const href = safeUrl(b.url);
              return href
                ? <a key={j} className="btn" href={href} target="_blank" rel="noopener noreferrer" style={{ ...style, textDecoration: 'none' }}>{b.text} ↗</a>
                : <span key={j} className="btn" aria-disabled="true" style={style}>{b.text}</span>;
            }
            return (
              <button key={j} type="button" className={first ? 'btn btn-primary' : 'btn'} style={style} disabled={!!state.busy} aria-busy={state.busy === b.callback_data || undefined} onClick={() => press(b.callback_data)}>
                {b.text}
              </button>
            );
          })}
        </div>
      ))}
      {state.done && <span className="muted" role="status" style={{ fontSize: 13 }}>Enviado</span>}
      {state.error && <span role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{state.error}</span>}
    </div>
  );
}
