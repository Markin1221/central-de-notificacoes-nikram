import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv } from '../app.ts';
import type { users } from '../db/schema.ts';
import { ApiError } from '../http.ts';
import { COOKIE_NAME, findSessionUser } from './sessions.ts';
import { tooMany } from '../limits/quotas.ts';

export type User = typeof users.$inferSelect;
export type AuthEnv = AppEnv & { Variables: AppEnv['Variables'] & { user: User; sessionId: string } };

export function sessionIdFrom(cookie: string | undefined, authorization: string | undefined, query?: string) {
  if (authorization?.startsWith('Bearer ')) return authorization.slice(7).trim();
  return cookie ?? query ?? null;
}

export const requireUser: MiddlewareHandler<AuthEnv> = async (c, next) => {
  if (c.get('user')) return next();
  const { db, clock } = c.get('deps');
  const sid = sessionIdFrom(getCookie(c, COOKIE_NAME), c.req.header('authorization'));
  const user = sid ? await findSessionUser(db, sid, clock()) : null;
  if (!user) throw new ApiError(401, 'Unauthorized');
  const rl = c.get('deps').limits.user.hit(`user:${user.id}`);
  if (!rl.allowed) throw tooMany(rl.retryAfter);
  c.set('user', user);
  c.set('sessionId', sid!);
  await next();
};

export const requireAdmin: MiddlewareHandler<AuthEnv> = async (c, next) => {
  if (c.get('user').role !== 'admin') throw new ApiError(403, 'Forbidden');
  await next();
};
