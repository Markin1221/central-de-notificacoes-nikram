import { and, asc, eq, isNull, lte, lt, sql } from 'drizzle-orm';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { bots, updates } from '../db/schema.ts';
import { toUpdate } from './queue.ts';

export interface WorkerDeps { db: Db; config: Config; clock: () => Date; fetch: typeof fetch }

export const backoffMs = (attempts: number) => Math.min(2 ** attempts, 3600) * 1000;

/** One pass: delivers due webhook updates. Exported for tests; the worker calls it on an interval. */
export async function runWebhookTick(d: WorkerDeps, batch = 50): Promise<number> {
  const now = d.clock();
  const max = d.config.WEBHOOK_MAX_ATTEMPTS;
  return d.db.transaction(async (tx) => {
    const rows = await tx.select({ u: updates, url: bots.webhookUrl, secret: bots.webhookSecret })
      .from(updates).innerJoin(bots, eq(bots.id, updates.botId))
      .where(and(eq(bots.deliveryMode, 'webhook'), isNull(updates.deliveredAt), lt(updates.attempts, max), lte(updates.nextAttemptAt, now)))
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

export function startWebhookWorker(d: WorkerDeps, intervalMs = 1000) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await runWebhookTick(d); } catch (e) { console.error('webhook worker', e); } finally { running = false; }
  }, intervalMs);
  return { stop: () => clearInterval(timer) };
}

export const pendingCount = async (db: Db, botId: number) =>
  (await db.select({ n: sql<number>`count(*)::int` }).from(updates).where(eq(updates.botId, botId)))[0].n;
