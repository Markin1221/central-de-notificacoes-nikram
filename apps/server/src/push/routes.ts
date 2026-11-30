import { Hono } from 'hono';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { pushSubscriptions } from '../db/schema.ts';
import { readJson, validate } from '../http.ts';
import { requireUser, type AuthEnv } from '../auth/middleware.ts';
import { ensureVapidKeys } from './vapid.ts';

const Sub = z.discriminatedUnion('provider', [
  z.object({ provider: z.literal('webpush'), endpoint: z.string().url(), keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }) }),
  z.object({ provider: z.literal('fcm'), token: z.string().min(1) }),
]);

export const pushRoutes = new Hono<AuthEnv>();

pushRoutes.get('/push/vapid', async (c) => {
  const { db, config } = c.get('deps');
  return c.json({ publicKey: (await ensureVapidKeys(db, config)).publicKey });
});

pushRoutes.post('/push/subscriptions', requireUser, async (c) => {
  const { db } = c.get('deps');
  const b = validate(Sub, await readJson(c));
  const endpoint = b.provider === 'webpush' ? b.endpoint : `fcm:${b.token}`;
  await db.insert(pushSubscriptions)
    .values({ userId: c.get('user').id, provider: b.provider, endpoint, keys: b.provider === 'webpush' ? b.keys : null, token: b.provider === 'fcm' ? b.token : null })
    .onConflictDoUpdate({ target: [pushSubscriptions.userId, pushSubscriptions.endpoint], set: { keys: b.provider === 'webpush' ? b.keys : null } });
  return c.body(null, 201);
});

pushRoutes.delete('/push/subscriptions', requireUser, async (c) => {
  const { endpoint } = validate(z.object({ endpoint: z.string().min(1) }), await readJson(c));
  await c.get('deps').db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, c.get('user').id), eq(pushSubscriptions.endpoint, endpoint)));
  return c.body(null, 204);
});
