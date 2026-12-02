import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { bots, users } from '../db/schema.ts';

export type Bot = typeof bots.$inferSelect;

export const hashToken = (secret: string) => createHash('sha256').update(secret).digest('hex');

export function generateToken(botId: number) {
  const secret = randomBytes(32).toString('base64url');
  return { token: `${botId}:${secret}`, hash: hashToken(secret) };
}

export async function resolveBot(db: Db, rawToken: string): Promise<Bot | null> {
  const m = /^(\d{1,10}):([A-Za-z0-9_-]{16,128})$/.exec(rawToken);
  if (!m) return null;
  const [row] = await db.select({ bot: bots, disabledAt: users.disabledAt }).from(bots).innerJoin(users, eq(users.id, bots.ownerId)).where(eq(bots.id, Number(m[1])));
  if (!row || row.disabledAt) return null;
  const bot = row.bot;
  const a = Buffer.from(hashToken(m[2]), 'hex');
  const b = Buffer.from(bot.tokenHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b) ? bot : null;
}
