import { eq } from 'drizzle-orm';
import type { Message } from '@central/shared';
import type { Deps } from '../app.ts';
import type { Bot } from '../bots/tokens.ts';
import { pushSubscriptions } from '../db/schema.ts';
import type { PushNotification } from './provider.ts';

const truncate = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1) + '…');

/** Sends push notifications for a new bot message, honoring mute/priority/disable_notification. */
export async function onBotMessage(deps: Deps, bot: Bot, message: Message, opts: { disableNotification?: boolean } = {}) {
  if (bot.muted || message.priority === 'low' || opts.disableNotification) return;
  const subs = await deps.db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, bot.ownerId));
  if (!subs.length) return;
  const n: PushNotification = {
    title: bot.name,
    body: truncate(message.text, 140),
    urgency: message.priority === 'high' ? 'high' : 'normal',
    data: { botId: bot.id, messageId: message.message_id },
    silent: false,
  };
  await Promise.all(subs.map(async (sub) => {
    const provider = deps.push.find((p) => p.name === sub.provider);
    if (!provider) return;
    const r = await provider.send(sub, n).catch(() => 'ok' as const);
    if (r === 'gone') await deps.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
  }));
}
