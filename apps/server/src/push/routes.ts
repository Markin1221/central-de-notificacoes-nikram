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

/** Sends a test to one device and says what the push service answered. */
pushRoutes.post('/push/test', requireUser, async (c) => {
  const { db, push } = c.get('deps');
  const { endpoint } = validate(z.object({ endpoint: z.string().min(1) }), await readJson(c));
  const [sub] = await db.select().from(pushSubscriptions).where(and(eq(pushSubscriptions.userId, c.get('user').id), eq(pushSubscriptions.endpoint, endpoint)));
  const provider = sub && push.find((p) => p.name === sub.provider);
  if (!provider) return c.json({ result: 'gone' });
  const r = await provider.send(sub, { title: 'Central', body: 'As notificações estão funcionando neste aparelho.', urgency: 'high', silent: false, tag: `test-${Date.now()}`, data: { botId: 0, messageId: 0 } });
  if (r === 'gone') await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
  return c.json(typeof r === 'string' ? { result: r } : { result: 'error', error: r.error });
});

pushRoutes.delete('/push/subscriptions', requireUser, async (c) => {
  const { endpoint } = validate(z.object({ endpoint: z.string().min(1) }), await readJson(c));
  await c.get('deps').db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, c.get('user').id), eq(pushSubscriptions.endpoint, endpoint)));
  return c.body(null, 204);
});
