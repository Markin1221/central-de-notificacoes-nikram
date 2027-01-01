import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { makeSendMessageSchema, makeSendPhotoSchema, InlineKeyboardMarkup, Priority } from '@central/shared';
import type { AppEnv, Deps } from '../app.ts';
import { resolveBot, type Bot } from '../bots/tokens.ts';
import { ApiError } from '../http.ts';
import { parseParams } from './parse.ts';
import { ok, botValidate } from './envelope.ts';
import { imageResponse, readPicture } from '../images/images.ts';
import { createFromBot, editFromBot, deleteFromBot, findLiveMessage, changePriority } from '../messages/service.ts';

export type BotMethod = (ctx: { deps: Deps; bot: Bot; params: Record<string, unknown>; c: Context }) => Promise<unknown>;

const MessageIdOnly = z.object({ message_id: z.number({ required_error: 'message_id is required', invalid_type_error: 'message_id is required' }).int() });
const Edit = MessageIdOnly.extend({ text: z.string({ required_error: 'message text is empty' }).min(1, 'message text is empty'), reply_markup: InlineKeyboardMarkup.optional(), priority: Priority.optional() });
const SetPriority = MessageIdOnly.extend({ priority: Priority });

export const methods: Record<string, BotMethod> = {
  getMe: async ({ bot }) => ({ id: bot.id, is_bot: true, name: bot.name }),
  sendMessage: async ({ deps, bot, params }) => createFromBot(deps, bot, botValidate(makeSendMessageSchema(deps.config.MAX_TEXT_LENGTH || Infinity), { priority: bot.defaultPriority, ...params })),
  sendPhoto: async ({ deps, bot, params }) => {
    const { caption, ...p } = botValidate(makeSendPhotoSchema(deps.config.MAX_TEXT_LENGTH || Infinity), { priority: bot.defaultPriority, ...params });
    return createFromBot(deps, bot, { ...p, text: caption }, await readPicture(params.photo, deps.config, 'Bad Request: '));
  },
  /** Answers with the image itself, not JSON. */
  getPhoto: async ({ deps, bot, params }) => imageResponse(deps.db, botValidate(z.object({ photo_id: z.string() }), params).photo_id, bot.ownerId),
  editMessageText: async ({ deps, bot, params }) => {
    const p = botValidate(Edit, params);
    if (deps.config.MAX_TEXT_LENGTH > 0 && p.text.length > deps.config.MAX_TEXT_LENGTH) throw new ApiError(400, 'Bad Request: message is too long');
    return editFromBot(deps, bot, p.message_id, p.text, p.reply_markup, p.priority);
  },
  answerCallbackQuery: async ({ deps, bot, params }) => {
    const p = botValidate(z.object({ callback_query_id: z.string({ required_error: 'callback_query_id is required' }), text: z.string().max(200).optional() }), params);
    const messageId = Number(p.callback_query_id.split(':')[0]);
    if (!Number.isInteger(messageId) || !(await findLiveMessage(deps, bot.id, messageId))) throw new ApiError(400, 'Bad Request: query is too old or query ID is invalid');
    deps.hub.toUser(bot.ownerId, { kind: 'callback.answered', botId: bot.id, callback_query_id: p.callback_query_id, text: p.text });
    return true;
  },
  setMessagePriority: async ({ deps, bot, params }) => {
    const p = botValidate(SetPriority, params);
    const row = await findLiveMessage(deps, bot.id, p.message_id);
    if (!row || row.direction !== 'bot_to_user') throw new ApiError(400, 'Bad Request: message to edit not found');
    return changePriority(deps, bot, row, p.priority, 'bot');
  },
  deleteMessage: async ({ deps, bot, params }) => deleteFromBot(deps, bot, botValidate(MessageIdOnly, params).message_id),
};

export type BotHook = (ctx: { deps: Deps; bot: Bot; method: string; c: Context }) => Promise<void>;
export const beforeMethod: BotHook[] = [];

export const botApiRoutes = new Hono<AppEnv>();

botApiRoutes.all('/:seg/:method', async (c, next) => {
  const seg = c.req.param('seg');
  if (!seg.startsWith('bot')) return next();
  const deps = c.get('deps');
  const bot = await resolveBot(deps.db, seg.slice(3));
  if (!bot) throw new ApiError(401, 'Unauthorized');
  const name = c.req.param('method');
  const fn = Object.hasOwn(methods, name) ? methods[name] : undefined;
  if (!fn) throw new ApiError(404, 'Not Found');
  for (const h of beforeMethod) await h({ deps, bot, method: name, c });
  const params = await parseParams(c);
  const result = await fn({ deps, bot, params, c });
  return result instanceof Response ? result : ok(c, result);
});

import { getUpdates, setWebhook, deleteWebhook, getWebhookInfo } from '../updates/polling.ts';
Object.assign(methods, { getUpdates, setWebhook, deleteWebhook, getWebhookInfo });

import { checkDailyQuota, tooMany } from '../limits/quotas.ts';
const SENDING = new Set(['sendMessage', 'sendPhoto', 'editMessageText']);
beforeMethod.push(async ({ deps, bot, method }) => {
  if (!SENDING.has(method)) return;
  const rl = deps.limits.bot.hit(`bot:${bot.id}`);
  if (!rl.allowed) throw tooMany(rl.retryAfter);
  if (method !== 'editMessageText') await checkDailyQuota(deps, bot.ownerId);
});
