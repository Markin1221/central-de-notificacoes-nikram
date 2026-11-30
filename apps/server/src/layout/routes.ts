import { Hono } from 'hono';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { parseLayout } from '@central/shared';
import { userLayouts } from '../db/schema.ts';
import { ApiError, validate } from '../http.ts';
import { requireUser, type AuthEnv } from '../auth/middleware.ts';

const MAX = 16 * 1024;
const DeviceId = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

export const layoutRoutes = new Hono<AuthEnv>();
layoutRoutes.use('/layout', requireUser);

layoutRoutes.get('/layout', async (c) => {
  const { db } = c.get('deps');
  const userId = c.get('user').id;
  const device = c.req.query('device');
  const rows = await db.select().from(userLayouts).where(eq(userLayouts.userId, userId));
  const account = rows.find((r) => r.scope === 'account');
  const dev = device ? rows.find((r) => r.scope === 'device' && r.deviceId === device) : undefined;
  return c.json({ account: account ? parseLayout(account.config) : null, device: dev ? parseLayout(dev.config) : null });
});

layoutRoutes.put('/layout', async (c) => {
  const { db, hub, clock } = c.get('deps');
  const raw = await c.req.text();
  if (raw.length > MAX) throw new ApiError(413, 'Layout is too big');
  let body: unknown;
  try { body = JSON.parse(raw); } catch { body = {}; }
  const b = validate(z.object({ scope: z.enum(['account', 'device']), device_id: DeviceId.optional(), config: z.unknown() }), body);
  if (b.scope === 'device' && !b.device_id) throw new ApiError(400, 'device_id is required');
  const userId = c.get('user').id;
  const deviceId = b.scope === 'device' ? b.device_id! : '';
  const config = parseLayout(b.config);
  await db.insert(userLayouts).values({ userId, scope: b.scope, deviceId, config, updatedAt: clock() })
    .onConflictDoUpdate({ target: [userLayouts.userId, userLayouts.scope, userLayouts.deviceId], set: { config, updatedAt: clock() } });
  hub.toUser(userId, { kind: 'layout.changed', scope: b.scope, device_id: deviceId });
  return c.body(null, 204);
});

layoutRoutes.delete('/layout', async (c) => {
  const { db, hub } = c.get('deps');
  const userId = c.get('user').id;
  const scope = c.req.query('scope') === 'account' ? 'account' : 'device';
  const deviceId = scope === 'device' ? validate(DeviceId, c.req.query('device')) : '';
  await db.delete(userLayouts).where(and(eq(userLayouts.userId, userId), eq(userLayouts.scope, scope), eq(userLayouts.deviceId, deviceId)));
  hub.toUser(userId, { kind: 'layout.changed', scope, device_id: deviceId });
  return c.body(null, 204);
});

