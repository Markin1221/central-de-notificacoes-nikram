import { useState } from 'react';
import type { Message } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { safeUrl } from '../plugins/format.ts';

/** Bot keyboard. `attached` = Telegram-style keys glued under the bubble (chat); otherwise full buttons (home cards). */
export function InlineButtons({ message, botId, attached = false }: { message: Message; botId: number; attached?: boolean }) {
  const api = useApi();
  const [state, setState] = useState<{ busy?: string; done?: string; error?: string }>({});
  const rows = message.reply_markup?.inline_keyboard ?? [];
  if (!rows.length) return null;

  async function press(data: string) {
    setState({ busy: data });
    try { await api.press(botId, message.message_id, data); setState({ done: data }); }
    catch { setState({ error: 'Não foi possível enviar' }); }
  }

  const btnClass = (first: boolean) => (attached ? 'kb-btn' : first ? 'btn btn-primary' : 'btn');
  return (
    <div className={attached ? 'kb' : undefined} style={attached ? undefined : { display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map((row, i) => (
        <div key={i} className={attached ? 'kb-row' : undefined} style={attached ? undefined : { display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {row.map((b, j) => {
            const style = attached ? undefined : { flex: '1 1 120px', minWidth: 0 };
            if ('url' in b) {
              const href = safeUrl(b.url);
              return href
                ? <a key={j} className={btnClass(false)} href={href} target="_blank" rel="noopener noreferrer" style={{ ...style, textDecoration: 'none' }}>{b.text} <span className="ext" aria-hidden="true">↗</span></a>
                : <span key={j} className={btnClass(false)} aria-disabled="true" style={style}>{b.text}</span>;
            }
            const chosen = state.done === b.callback_data;
            return (
              <button key={j} type="button" className={btnClass(i === 0 && j === 0) + (attached && chosen ? ' chosen' : '')} style={style} disabled={!!state.busy && !state.done} aria-busy={state.busy === b.callback_data && !state.done ? true : undefined} onClick={() => press(b.callback_data)}>
                {chosen && <span aria-hidden="true">✓</span>}{b.text}
              </button>
            );
          })}
        </div>
      ))}
      {state.done && <span className={attached ? 'kb-note' : 'muted'} role="status" style={attached ? undefined : { fontSize: 13 }}>Enviado</span>}
      {state.error && <span role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{state.error}</span>}
    </div>
  );
}
