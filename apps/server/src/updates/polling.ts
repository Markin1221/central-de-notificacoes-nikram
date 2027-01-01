import { z } from 'zod';
import { eq } from 'drizzle-orm';
import type { BotMethod } from '../botapi/routes.ts';
import { botValidate } from '../botapi/envelope.ts';
import { ApiError } from '../http.ts';
import { bots } from '../db/schema.ts';
import { claimUpdates, confirmUpTo, toUpdate } from './queue.ts';
import { pendingCount } from './webhook-worker.ts';

const GetUpdates = z.object({
  offset: z.number().int().optional(),
  limit: z.number().int().min(1, 'limit must be between 1 and 100').max(100, 'limit must be between 1 and 100').default(100),
  timeout: z.number().int().min(0, 'timeout must be between 0 and 50').max(50, 'timeout must be between 0 and 50').default(0),
});

export const getUpdates: BotMethod = async ({ deps, bot, params }) => {
  const p = botValidate(GetUpdates, params);
  if (bot.deliveryMode === 'webhook') throw new ApiError(409, "Conflict: can't use getUpdates method while webhook is active; use deleteWebhook to delete the webhook first");
  if (p.offset !== undefined) await confirmUpTo(deps.db, bot.id, p.offset);
  const deadline = Date.now() + p.timeout * 1000;
  for (;;) {
    const rows = await claimUpdates(deps.db, bot.id, p.limit, deps.clock());
    const left = deadline - Date.now();
    if (rows.length || left <= 0) return rows.map(toUpdate);
    await deps.hub.waitBot(bot.id, Math.min(left, 1000));
  }
};

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$)/i;

const SetWebhook = z.object({ url: z.string({ required_error: 'url is required' }), secret_token: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/, 'secret_token is invalid').optional() });

export const setWebhook: BotMethod = async ({ deps, bot, params }) => {
  const p = botValidate(SetWebhook, params);
  if (p.url === '') return deleteWebhook({ deps, bot, params, c: undefined as any });
  let u: URL;
  try { u = new URL(p.url); } catch { throw new ApiError(400, 'Bad Request: invalid webhook URL specified'); }
  const strict = deps.config.NODE_ENV === 'production';
  if (u.protocol !== 'https:' && (strict || u.protocol !== 'http:')) throw new ApiError(400, 'Bad Request: bad webhook: HTTPS url must be provided for webhook');
  if (strict && PRIVATE_HOST.test(u.hostname)) throw new ApiError(400, 'Bad Request: bad webhook: IP address is not allowed');
  await deps.db.update(bots).set({ webhookUrl: u.toString(), webhookSecret: p.secret_token ?? null, deliveryMode: 'webhook', lastErrorMessage: null, lastErrorAt: null }).where(eq(bots.id, bot.id));
  deps.hub.wakeWorkers(); // updates queued while polling are now due
  return true;
};

export const deleteWebhook: BotMethod = async ({ deps, bot }) => {
  await deps.db.update(bots).set({ webhookUrl: null, webhookSecret: null, deliveryMode: 'polling' }).where(eq(bots.id, bot.id));
  return true;
};

export const getWebhookInfo: BotMethod = async ({ deps, bot }) => {
  const [b] = await deps.db.select().from(bots).where(eq(bots.id, bot.id));
  return {
    url: b.webhookUrl ?? '',
    pending_update_count: await pendingCount(deps.db, bot.id),
    ...(b.lastErrorAt ? { last_error_date: Math.floor(b.lastErrorAt.getTime() / 1000), last_error_message: b.lastErrorMessage } : {}),
  };
};
