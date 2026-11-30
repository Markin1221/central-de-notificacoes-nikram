import { and, eq, gte, lt, sql } from 'drizzle-orm';
import type { Deps } from '../app.ts';
import type { Db } from '../db/client.ts';
import { bots, messages, updates } from '../db/schema.ts';
import { ApiError } from '../http.ts';

export const tooMany = (retryAfter: number) => new ApiError(429, `Too Many Requests: retry after ${retryAfter}`, { retry_after: retryAfter });

/** MAX_MSGS_PER_DAY counts bot_to_user messages of all the owner's bots since 00:00 UTC. */
export async function checkDailyQuota(deps: Deps, ownerId: number) {
  const max = deps.config.MAX_MSGS_PER_DAY;
  if (max <= 0) return;
  const now = deps.clock();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [{ n }] = await deps.db.select({ n: sql<number>`count(*)::int` }).from(messages).innerJoin(bots, eq(bots.id, messages.botId))
    .where(and(eq(bots.ownerId, ownerId), eq(messages.direction, 'bot_to_user'), gte(messages.createdAt, dayStart)));
  if (n >= max) throw tooMany(Math.ceil((dayStart.getTime() + 86_400_000 - now.getTime()) / 1000));
}

/** Deletes messages and updates older than `days` (0 = keep forever). */
export async function pruneRetention(db: Db, days: number, now: Date) {
  if (days <= 0) return;
  const cutoff = new Date(now.getTime() - days * 86_400_000);
  await db.delete(messages).where(lt(messages.createdAt, cutoff));
  await db.delete(updates).where(lt(updates.createdAt, cutoff));
}

export function startRetentionJob(db: Db, days: number, everyMs = 3_600_000) {
  if (days <= 0) return { stop() {} };
  const timer = setInterval(() => { pruneRetention(db, days, new Date()).catch((e) => console.error('retention', e)); }, everyMs);
  return { stop: () => clearInterval(timer) };
}
