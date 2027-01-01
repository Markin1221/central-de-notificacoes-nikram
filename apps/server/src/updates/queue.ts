import { and, asc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import type { Update } from '@central/shared';
import type { Deps } from '../app.ts';
import type { Db } from '../db/client.ts';
import { bots, updates } from '../db/schema.ts';

export type UpdateRow = typeof updates.$inferSelect;

export const toUpdate = (row: UpdateRow): Update => ({ update_id: row.id, ...(row.payload as object) } as Update);

/** Stores an update for the bot and wakes whoever is waiting (long poll, ws, webhook worker). */
export async function enqueue(deps: Deps, botId: number, kind: 'message' | 'callback_query', payload: Record<string, unknown>): Promise<number> {
  const [row] = await deps.db.insert(updates).values({ botId, kind, payload, nextAttemptAt: deps.clock(), createdAt: deps.clock() }).returning();
  const [bot] = await deps.db.select({ mode: bots.deliveryMode }).from(bots).where(eq(bots.id, botId));
  if (bot?.mode === 'ws' && deps.hub.toBot(botId, toUpdate(row))) {
    await deps.db.delete(updates).where(eq(updates.id, row.id));
  }
  deps.hub.wakeBot(botId);
  if (bot?.mode === 'webhook') deps.hub.wakeWorkers();
  return row.id;
}

export const LEASE_MS = 30_000;

/**
 * Claims pending updates with SKIP LOCKED so concurrent pollers never get the same one.
 * `delivered_at` is a lease: an update handed out but never confirmed (offset) comes back after LEASE_MS.
 */
export async function claimUpdates(db: Db, botId: number, limit: number, now: Date): Promise<UpdateRow[]> {
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(updates)
      .where(and(eq(updates.botId, botId), or(isNull(updates.deliveredAt), lt(updates.deliveredAt, new Date(now.getTime() - LEASE_MS)))))
      .orderBy(asc(updates.id)).limit(limit).for('update', { skipLocked: true });
    if (!rows.length) return [];
    await tx.update(updates).set({ deliveredAt: now }).where(sql`${updates.id} in ${rows.map((r) => r.id)}`);
    return rows;
  });
}

/** Telegram semantics: an offset confirms (deletes) every update with a lower id. */
export const confirmUpTo = (db: Db, botId: number, offset: number) =>
  db.delete(updates).where(and(eq(updates.botId, botId), lt(updates.id, offset)));

