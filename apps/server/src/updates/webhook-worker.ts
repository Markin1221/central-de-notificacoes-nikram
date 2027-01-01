import { and, asc, eq, isNull, lte, lt, sql } from 'drizzle-orm';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { bots, updates } from '../db/schema.ts';
import { toUpdate } from './queue.ts';
import { startDueWorker } from '../realtime/due-worker.ts';
import type { Hub } from '../realtime/hub.ts';

export interface WorkerDeps { db: Db; config: Config; clock: () => Date; fetch: typeof fetch }

export const backoffMs = (attempts: number) => Math.min(2 ** attempts, 3600) * 1000;

const pendingWebhook = (max: number) => and(eq(bots.deliveryMode, 'webhook'), isNull(updates.deliveredAt), lt(updates.attempts, max));

/** One pass: delivers due webhook updates. Exported for tests; the worker calls it on an interval. */
export async function runWebhookTick(d: WorkerDeps, batch = 50): Promise<number> {
  const now = d.clock();
  const max = d.config.WEBHOOK_MAX_ATTEMPTS;
  return d.db.transaction(async (tx) => {
    const rows = await tx.select({ u: updates, url: bots.webhookUrl, secret: bots.webhookSecret })
      .from(updates).innerJoin(bots, eq(bots.id, updates.botId))
      .where(and(pendingWebhook(max), lte(updates.nextAttemptAt, now)))
      .orderBy(asc(updates.id)).limit(batch).for('update', { of: updates, skipLocked: true });
    for (const { u, url, secret } of rows) {
      let error: string | null = null;
      try {
        const headers: Record<string, string> = { 'content-type': 'application/json' };
        if (secret) headers['X-Central-Secret'] = secret;
        const res = await d.fetch(url!, { method: 'POST', headers, body: JSON.stringify(toUpdate(u)), signal: AbortSignal.timeout(10_000) });
        if (!res.ok) error = `Wrong response from the webhook: ${res.status}`;
      } catch (e) {
        error = `Connection failed: ${(e as Error).message}`;
      }
      if (!error) {
        await tx.delete(updates).where(eq(updates.id, u.id));
      } else {
        const attempts = u.attempts + 1;
        await tx.update(updates).set({ attempts, nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)) }).where(eq(updates.id, u.id));
        await tx.update(bots).set({ lastErrorMessage: error, lastErrorAt: now }).where(eq(bots.id, u.botId));
      }
    }
    return rows.length;
  });
}

export const nextWebhookDue = async (d: WorkerDeps): Promise<Date | null> =>
  (await d.db.select({ at: updates.nextAttemptAt }).from(updates).innerJoin(bots, eq(bots.id, updates.botId))
    .where(pendingWebhook(d.config.WEBHOOK_MAX_ATTEMPTS)).orderBy(asc(updates.nextAttemptAt)).limit(1))[0]?.at ?? null;

export const startWebhookWorker = (d: WorkerDeps & { hub: Hub }) => startDueWorker(d.hub, 'webhook worker', () => runWebhookTick(d), () => nextWebhookDue(d));

export const pendingCount = async (db: Db, botId: number) =>
  (await db.select({ n: sql<number>`count(*)::int` }).from(updates).where(eq(updates.botId, botId)))[0].n;
