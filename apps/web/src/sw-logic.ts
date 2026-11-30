export interface PushPayload { title: string; body: string; data?: { botId: number; messageId: number }; silent?: boolean }

export const notificationTarget = (data: { botId: number; messageId: number } | undefined) => (data?.botId ? `/c/${data.botId}` : '/');

export function notificationOptions(p: PushPayload): NotificationOptions & { renotify?: boolean } {
  return { body: p.body, data: p.data, tag: p.data ? `bot-${p.data.botId}` : undefined, renotify: true, silent: !!p.silent, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' };
}
