import { Hono } from 'hono';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { userData } from '../db/schema.ts';
import { ApiError, validate } from '../http.ts';
import { requireUser, type AuthEnv } from '../auth/middleware.ts';

const MAX = 64 * 1024;
const Key = z.string().regex(/^[a-z0-9:_-]{1,64}$/);

/** Dados livres por usuário e chave, para o app sincronizar entre aparelhos (ex.: progresso do roteiro). */
export const dataRoutes = new Hono<AuthEnv>();
dataRoutes.use('/data/*', requireUser);

dataRoutes.get('/data/:key', async (c) => {
  const { db } = c.get('deps');
  const key = validate(Key, c.req.param('key'));
  const [row] = await db.select().from(userData).where(and(eq(userData.userId, c.get('user').id), eq(userData.key, key)));
  return c.json({ data: row?.data ?? null, updated_at: row ? row.updatedAt.toISOString() : null });
});

dataRoutes.put('/data/:key', async (c) => {
  const { db, hub, clock } = c.get('deps');
  const key = validate(Key, c.req.param('key'));
  const raw = await c.req.text();
  if (raw.length > MAX) throw new ApiError(413, 'Data is too big');
  let body: unknown;
  try { body = JSON.parse(raw); } catch { body = {}; }
  const { data } = validate(z.object({ data: z.record(z.string(), z.unknown()) }), body);
  const userId = c.get('user').id;
  await db.insert(userData).values({ userId, key, data, updatedAt: clock() })
    .onConflictDoUpdate({ target: [userData.userId, userData.key], set: { data, updatedAt: clock() } });
  hub.toUser(userId, { kind: 'data.changed', key });
  return c.body(null, 204);
});
