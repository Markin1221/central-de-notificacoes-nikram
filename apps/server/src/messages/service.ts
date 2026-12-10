import { and, eq, isNull } from 'drizzle-orm';
import type { Message, SendMessageParams, InlineKeyboardMarkup } from '@central/shared';
import type { Deps } from '../app.ts';
import { messages, users } from '../db/schema.ts';
import type { Bot } from '../bots/tokens.ts';
import { ApiError } from '../http.ts';
import { onBotMessage } from '../push/dispatch.ts';
import type { Priority } from '@central/shared';
import { isAlarm, nextAlarmDelay } from '../alarm/alarm.ts';

export type MessageRow = typeof messages.$inferSelect;

const unix = (d: Date) => Math.floor(d.getTime() / 1000);

export function toApiMessage(row: MessageRow, bot: Pick<Bot, 'id' | 'name' | 'ownerId'>, ownerName = 'Você'): Message {
  const fromBot = row.direction === 'bot_to_user';
  return {
    message_id: row.id,
    date: unix(row.createdAt),
    text: row.text,
    parse_mode: (row.parseMode as Message['parse_mode']) ?? null,
    type: row.type,
    payload: row.payload ?? null,
    priority: row.priority,
    reply_markup: (row.replyMarkup as InlineKeyboardMarkup | null) ?? null,
    reply_to_message_id: row.replyToId,
    from: fromBot ? { id: bot.id, is_bot: true, name: bot.name } : { id: bot.ownerId, is_bot: false, name: ownerName },
    ...(row.editedAt ? { edit_date: unix(row.editedAt) } : {}),
  };
}

export async function findLiveMessage(deps: Deps, botId: number, id: number) {
  const [row] = await deps.db.select().from(messages).where(and(eq(messages.id, id), eq(messages.botId, botId), isNull(messages.deletedAt)));
  return row ?? null;
}

export async function createFromBot(deps: Deps, bot: Bot, p: SendMessageParams): Promise<Message> {
  const { db, config, clock, hub } = deps;
  if (p.chat_id !== undefined && Number(p.chat_id) !== bot.ownerId) throw new ApiError(400, 'Bad Request: chat not found');
  if (p.payload !== undefined && config.MAX_PAYLOAD_BYTES > 0 && Buffer.byteLength(JSON.stringify(p.payload)) > config.MAX_PAYLOAD_BYTES) throw new ApiError(400, 'Bad Request: payload is too big');
  if (p.reply_to_message_id !== undefined && !(await findLiveMessage(deps, bot.id, p.reply_to_message_id))) throw new ApiError(400, 'Bad Request: message to reply not found');
  const [row] = await db.insert(messages).values({
    botId: bot.id, direction: 'bot_to_user', type: p.type, text: p.text, parseMode: p.parse_mode,
    payload: p.payload ?? null, priority: p.priority, replyMarkup: p.reply_markup ?? null, replyToId: p.reply_to_message_id, createdAt: clock(),
    alarmNextAt: isAlarm(bot, p.priority, p.disable_notification) ? new Date(clock().getTime() + nextAlarmDelay(0)!) : null,
  }).returning();
  const msg = toApiMessage(row, bot);
  hub.toUser(bot.ownerId, { kind: 'message.new', botId: bot.id, message: msg });
  await onBotMessage(deps, bot, msg, { disableNotification: p.disable_notification, alarm: !!row.alarmNextAt });
  return msg;
}

export async function editFromBot(deps: Deps, bot: Bot, id: number, text: string, replyMarkup?: InlineKeyboardMarkup, priority?: Priority) {
  const row = await findLiveMessage(deps, bot.id, id);
  if (!row || row.direction !== 'bot_to_user') throw new ApiError(400, 'Bad Request: message to edit not found');
  const [u] = await deps.db.update(messages).set({ text, replyMarkup: replyMarkup ?? row.replyMarkup, editedAt: deps.clock() }).where(eq(messages.id, id)).returning();
  if (priority && priority !== u.priority) return changePriority(deps, bot, u, priority, 'bot');
  const msg = toApiMessage(u, bot);
  deps.hub.toUser(bot.ownerId, { kind: 'message.edited', botId: bot.id, message: msg });
  return msg;
}

/**
 * Changes the priority of a message that already arrived. Raised to high by the bot on a bot with
 * the alarm on (and still unread) → the alarm starts now. Anything below high → the alarm stops.
 * The user raising it in the app does not ring: they are already looking at it.
 */
export async function changePriority(deps: Deps, bot: Bot, row: MessageRow, priority: Priority, by: 'bot' | 'user') {
  const ring = by === 'bot' && priority === 'high' && row.priority !== 'high' && !row.readAt && isAlarm(bot, 'high');
  const [u] = await deps.db.update(messages).set({
    priority,
    ...(priority !== 'high' ? { alarmNextAt: null } : {}),
    ...(ring ? { alarmNextAt: new Date(deps.clock().getTime() + nextAlarmDelay(0)!), alarmCount: 0 } : {}),
  }).where(eq(messages.id, row.id)).returning();
  const msg = toApiMessage(u, bot);
  deps.hub.toUser(bot.ownerId, { kind: 'message.edited', botId: bot.id, message: msg });
  if (ring) await onBotMessage(deps, bot, msg, { alarm: true });
  return msg;
}

export async function deleteFromBot(deps: Deps, bot: Bot, id: number) {
  const row = await findLiveMessage(deps, bot.id, id);
  if (!row) throw new ApiError(400, 'Bad Request: message to delete not found');
  await deps.db.update(messages).set({ deletedAt: deps.clock(), alarmNextAt: null }).where(eq(messages.id, id));
  deps.hub.toUser(bot.ownerId, { kind: 'message.deleted', botId: bot.id, message_id: id });
  return true;
}

export async function ownerName(deps: Deps, ownerId: number) {
  const [u] = await deps.db.select({ name: users.name }).from(users).where(eq(users.id, ownerId));
  return u?.name ?? 'Você';
}
