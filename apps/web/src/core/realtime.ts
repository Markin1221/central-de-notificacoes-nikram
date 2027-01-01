import type { QueryClient } from '@tanstack/react-query';
import type { ClientEvent } from '@central/shared';
import { keys, removeMessage, upsertMessage } from './queries.ts';

export interface RealtimeOptions {
  url: string;
  WebSocketImpl?: typeof WebSocket;
  backoffMs?: (attempt: number) => number;
  onEvent?: (e: ClientEvent) => void;
}

const defaultBackoff = (n: number) => Math.min(30_000, 1000 * 2 ** n);

export function wsUrl(path = '/api/v1/ws') {
  const { protocol, host } = window.location;
  return `${protocol === 'https:' ? 'wss' : 'ws'}://${host}${path}`;
}

/** Keeps the query cache live; on reconnect or when the app comes back to the foreground, refetches everything. */
export function startRealtime(qc: QueryClient, opts: RealtimeOptions) {
  const WS = opts.WebSocketImpl ?? WebSocket;
  const backoff = opts.backoffMs ?? defaultBackoff;
  let ws: WebSocket | null = null;
  let attempt = 0;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hadConnection = false;

  const handle = (e: ClientEvent) => {
    opts.onEvent?.(e);
    switch (e.kind) {
      case 'message.new':
      case 'message.edited':
        upsertMessage(qc, e.botId, e.message);
        if (e.kind === 'message.new' && e.message.priority === 'high') void qc.invalidateQueries({ queryKey: ['alarms'] });
        break;
      case 'message.deleted':
        removeMessage(qc, e.botId, e.message_id);
        break;
    }
    if (e.kind !== 'callback.answered') void qc.invalidateQueries({ queryKey: keys.conversations });
  };

  const connect = () => {
    if (stopped) return;
    ws = new WS(opts.url);
    ws.onopen = () => {
      if (hadConnection || attempt > 0) void qc.invalidateQueries();
      hadConnection = true;
      attempt = 0;
    };
    ws.onmessage = (m) => { try { handle(JSON.parse(String(m.data))); } catch { /* ignore malformed */ } };
    ws.onclose = () => {
      ws = null;
      if (stopped || document.visibilityState === 'hidden') return; // a forgotten tab must not keep waking the server; push covers it
      timer = setTimeout(connect, backoff(attempt++));
    };
  };

  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    void qc.invalidateQueries();
    if (!ws) { clearTimeout(timer); connect(); }
  };
  document.addEventListener('visibilitychange', onVisible);
  connect();

  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      ws?.close();
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
}
