import { eq } from 'drizzle-orm';
import { messagePreview, type Message } from '@central/shared';
import type { Deps } from '../app.ts';
import type { Bot } from '../bots/tokens.ts';
import { pushSubscriptions } from '../db/schema.ts';
import type { PushNotification } from './provider.ts';

const truncate = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + '…');

/** Sends push notifications for a new bot message, honoring mute/priority/disable_notification. */
export async function onBotMessage(deps: Pick<Deps, 'db' | 'push'>, bot: Bot, message: Message, opts: { disableNotification?: boolean; alarm?: boolean } = {}) {
  if (bot.muted || message.priority === 'low' || opts.disableNotification) return;
  const alarm = !!opts.alarm;
  const n: PushNotification = {
    title: alarm ? `🚨 URGENTE · ${bot.name}` : bot.name,
    body: truncate(messagePreview(message), 140),
    urgency: message.priority === 'high' ? 'high' : 'normal',
    data: { botId: bot.id, messageId: message.message_id },
    silent: false,
    ...(alarm ? { alarm: true, tag: `alarm-${message.message_id}-0` } : {}),
  };
  await sendToOwner(deps, bot.ownerId, n);
}

/** Sends one notification to every device of a user; drops subscriptions the provider reports gone. */
export async function sendToOwner(deps: Pick<Deps, 'db' | 'push'>, userId: number, n: PushNotification, only?: 'webpush' | 'fcm') {
  const all = await deps.db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  const subs = only ? all.filter((s) => s.provider === only) : all;
  await Promise.all(subs.map(async (sub) => {
    const provider = deps.push.find((p) => p.name === sub.provider);
    if (!provider) return;
    const r = await provider.send(sub, n).catch((e) => { console.error('push', (e as Error).message); });
    if (r === 'gone') await deps.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
  }));
}
