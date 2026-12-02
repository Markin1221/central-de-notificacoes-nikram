import { randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { sessions, users } from '../db/schema.ts';

export const COOKIE_NAME = 'central_session';
const DAY = 86_400_000;
export const TTL = { cookie: 30 * DAY, bearer: 30 * DAY };

export const newId = () => randomBytes(32).toString('base64url');

export async function createSession(db: Db, userId: number, kind: 'cookie' | 'bearer', now: Date, userAgent?: string) {
  const id = newId();
  const expiresAt = new Date(now.getTime() + TTL[kind]);
  await db.insert(sessions).values({ id, userId, kind, expiresAt, userAgent });
  return { id, expiresAt };
}

export async function findSessionUser(db: Db, id: string, now: Date) {
  const r = await db.select({ user: users }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now), isNull(users.disabledAt))).limit(1);
  return r[0]?.user ?? null;
}

export const deleteSession = (db: Db, id: string) => db.delete(sessions).where(eq(sessions.id, id));
export const deleteUserSessions = (db: Db, userId: number) => db.delete(sessions).where(eq(sessions.userId, userId));
