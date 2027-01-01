import { activeAlarms } from '../alarm/alarm.ts';
import { Hono } from 'hono';
import { z } from 'zod';
import { and, desc, eq, isNull, lt, lte, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import type { InlineKeyboardMarkup } from '@central/shared';
import { messages } from '../db/schema.ts';
import { ApiError, readJson, validate } from '../http.ts';
import { requireUser, type AuthEnv } from '../auth/middleware.ts';
import { ownedBot } from '../bots/routes.ts';
import { readPicture } from '../images/images.ts';
import { changePriority, findLiveMessage, insertMessage, toApiMessage } from './service.ts';
import { enqueue } from '../updates/queue.ts';

export const messageRoutes = new Hono<AuthEnv>();
messageRoutes.use('/conversations', requireUser);
messageRoutes.use('/bots/:id/*', requireUser);
messageRoutes.use('/alarms', requireUser);

messageRoutes.get('/conversations', async (c) => {
  const { db } = c.get('deps');
  const user = c.get('user');
  const rows = await db.execute(sql`
    select b.id, b.name, b.avatar, b.muted, b.owner_id,
      (select row_to_json(m) from (select * from messages m where m.bot_id = b.id and m.deleted_at is null order by m.id desc limit 1) m) as last,
      (select count(*)::int from messages m where m.bot_id = b.id and m.direction = 'bot_to_user' and m.read_at is null and m.deleted_at is null) as unread,
      (select count(*)::int from (select 1 from messages m where m.bot_id = b.id and m.direction = 'bot_to_user' and m.deleted_at is null and m.priority <> 'low'
         and (m.reply_markup is not null or m.type = 'conversation')
         and m.id > coalesce((select max(u.id) from messages u where u.bot_id = b.id and u.direction = 'user_to_bot'), 0) limit 100) p) as pending
    from bots b where b.owner_id = ${user.id}`);
  const list = (rows as any[]).map((r) => {
    const last = r.last && {
      id: r.last.id, botId: r.last.bot_id, direction: r.last.direction, type: r.last.type, text: r.last.text, parseMode: r.last.parse_mode,
      payload: r.last.payload, photo: r.last.photo, priority: r.last.priority, replyMarkup: r.last.reply_markup, replyToId: r.last.reply_to_id,
      editedAt: r.last.edited_at ? new Date(r.last.edited_at) : null, deletedAt: null, readAt: null, createdAt: new Date(r.last.created_at),
    };
    return {
      bot: { id: r.id, name: r.name, avatar: r.avatar, muted: r.muted },
      last_message: last ? toApiMessage(last, { id: r.id, name: r.name, ownerId: r.owner_id }, user.name) : null,
      unread: r.unread, pending_actions: r.pending, _ts: last?.createdAt.getTime() ?? 0,
    };
  }).sort((a, b) => b._ts - a._ts).map(({ _ts, ...rest }) => rest);
  return c.json(list);
});

const ListQ = z.object({ before: z.coerce.number().int().optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });

messageRoutes.get('/bots/:id/messages', async (c) => {
  const { db } = c.get('deps');
  const user = c.get('user');
  const bot = await ownedBot(db, user.id, c.req.param('id'));
  const q = validate(ListQ, c.req.query());
  const rows = await db.select().from(messages)
    .where(and(eq(messages.botId, bot.id), isNull(messages.deletedAt), q.before ? lt(messages.id, q.before) : undefined))
    .orderBy(desc(messages.id)).limit(q.limit);
  return c.json(rows.map((r) => toApiMessage(r, bot, user.name)));
});

const Reply = z.object({ text: z.string().max(4096).default(''), photo: z.string().optional(), reply_to_message_id: z.number().int().optional() })
  .refine((b) => b.text || b.photo, 'message text is empty');

messageRoutes.post('/bots/:id/messages', async (c) => {
  const deps = c.get('deps');
  const user = c.get('user');
  const bot = await ownedBot(deps.db, user.id, c.req.param('id'));
  const body = validate(Reply, await readJson(c));
  if (body.reply_to_message_id !== undefined) {
    const target = await findLiveMessage(deps, bot.id, body.reply_to_message_id);
    if (!target) throw new ApiError(400, 'Message to reply not found');
    if (target.type === 'notification') throw new ApiError(400, 'Notifications do not accept replies');
  }
  const pic = body.photo ? await readPicture(body.photo, deps.config) : undefined;
  const row = await insertMessage(deps, user.id, { botId: bot.id, direction: 'user_to_bot', text: body.text, replyToId: body.reply_to_message_id, createdAt: deps.clock() }, pic);
  const msg = toApiMessage(row, bot, user.name);
  await enqueue(deps, bot.id, 'message', { message: msg });
  deps.hub.toUser(user.id, { kind: 'message.new', botId: bot.id, message: msg });
  return c.json(msg, 201);
});

const Callback = z.object({ message_id: z.number().int(), data: z.string().min(1) });

messageRoutes.post('/bots/:id/callback', async (c) => {
  const deps = c.get('deps');
  const user = c.get('user');
  const bot = await ownedBot(deps.db, user.id, c.req.param('id'));
  const body = validate(Callback, await readJson(c));
  const target = await findLiveMessage(deps, bot.id, body.message_id);
  const kb = target?.replyMarkup as InlineKeyboardMarkup | null | undefined;
  const found = kb?.inline_keyboard.some((row) => row.some((b) => 'callback_data' in b && b.callback_data === body.data));
  if (!target || !found) throw new ApiError(400, 'Button not found');
  const id = `${target.id}:${randomBytes(8).toString('hex')}`;
  await enqueue(deps, bot.id, 'callback_query', { callback_query: { id, data: body.data, message: toApiMessage(target, bot, user.name) } });
  return c.json({ callback_query_id: id });
});

messageRoutes.patch('/bots/:id/messages/:mid', async (c) => {
  const deps = c.get('deps');
  const bot = await ownedBot(deps.db, c.get('user').id, c.req.param('id'));
  const { priority } = validate(z.object({ priority: z.enum(['low', 'normal', 'high']) }).strict(), await readJson(c));
  const row = await findLiveMessage(deps, bot.id, Number(c.req.param('mid')));
  if (!row || row.direction !== 'bot_to_user') throw new ApiError(404, 'Message not found');
  return c.json(await changePriority(deps, bot, row, priority, 'user'));
});

messageRoutes.get('/alarms', async (c) => c.json(await activeAlarms(c.get('deps').db, c.get('user').id)));

messageRoutes.post('/bots/:id/read', async (c) => {
  const deps = c.get('deps');
  const user = c.get('user');
  const bot = await ownedBot(deps.db, user.id, c.req.param('id'));
  const { up_to_message_id } = validate(z.object({ up_to_message_id: z.number().int() }), await readJson(c));
  await deps.db.update(messages).set({ readAt: deps.clock(), alarmNextAt: null })
    .where(and(eq(messages.botId, bot.id), isNull(messages.readAt), lte(messages.id, up_to_message_id)));
  deps.hub.toUser(user.id, { kind: 'read', botId: bot.id, up_to_message_id });
  return c.body(null, 204);
});

