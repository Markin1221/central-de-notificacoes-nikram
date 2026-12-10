export interface PushPayload { title: string; body: string; data?: { botId: number; messageId: number }; silent?: boolean; alarm?: boolean; tag?: string }

export const notificationTarget = (data: { botId: number; messageId: number } | undefined) => (data?.botId ? `/c/${data.botId}` : '/');

export function notificationOptions(p: PushPayload): NotificationOptions & { renotify?: boolean; vibrate?: number[] } {
  if (p.alarm) {
    // A fresh tag per repeat makes every repeat sound again; it stays until tapped.
    return { body: p.body, data: p.data, tag: p.tag ?? `alarm-${p.data?.messageId}`, renotify: true, requireInteraction: true, silent: false, vibrate: [800, 300, 800, 300, 800, 300, 800], icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' };
  }
  return { body: p.body, data: p.data, tag: p.data ? `bot-${p.data.botId}` : undefined, renotify: true, silent: !!p.silent, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' };
}
