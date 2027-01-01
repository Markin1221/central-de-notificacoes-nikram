import { Hono } from 'hono';
import { z } from 'zod';
import { and, count, eq } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { bots } from '../db/schema.ts';
import { ApiError, readJson, validate } from '../http.ts';
import { requireUser, type AuthEnv } from '../auth/middleware.ts';
import { generateToken, type Bot } from './tokens.ts';
import { readPicture, replaceAvatar } from '../images/images.ts';
import type { Db } from '../db/client.ts';

export const botDto = (b: Bot) => ({ id: b.id, name: b.name, avatar: b.avatar, muted: b.muted, default_priority: b.defaultPriority, delivery_mode: b.deliveryMode, alarm: b.alarm });

const Create = z.object({ name: z.string().min(1).max(64), avatar: z.string().max(2048).optional() });
const Patch = z.object({ name: z.string().min(1).max(64).optional(), avatar: z.string().max(2048).nullable().optional(), photo: z.string().min(1).nullable().optional(), muted: z.boolean().optional(), default_priority: z.enum(['low', 'normal', 'high']).optional(), alarm: z.boolean().optional() });

export async function ownedBot(db: Db, userId: number, id: string | number): Promise<Bot> {
  const n = Number(id);
  if (!Number.isInteger(n)) throw new ApiError(404, 'Bot not found');
  const [b] = await db.select().from(bots).where(and(eq(bots.id, n), eq(bots.ownerId, userId)));
  if (!b) throw new ApiError(404, 'Bot not found');
  return b;
}

export const botRoutes = new Hono<AuthEnv>();
botRoutes.use('/bots/*', requireUser);
botRoutes.use('/bots', requireUser);

botRoutes.get('/bots', async (c) => {
  const rows = await c.get('deps').db.select().from(bots).where(eq(bots.ownerId, c.get('user').id)).orderBy(bots.id);
  return c.json(rows.map(botDto));
});

botRoutes.post('/bots', async (c) => {
  const { db, config } = c.get('deps');
  const user = c.get('user');
  const body = validate(Create, await readJson(c));
  if (config.MAX_BOTS_PER_USER > 0) {
    const [{ n }] = await db.select({ n: count() }).from(bots).where(eq(bots.ownerId, user.id));
    if (n >= config.MAX_BOTS_PER_USER) throw new ApiError(403, 'Bot limit reached');
  }
  const result = await db.transaction(async (tx) => {
    const [b] = await tx.insert(bots).values({ ownerId: user.id, name: body.name, avatar: body.avatar, tokenHash: 'pending-' + randomBytes(16).toString('hex') }).returning();
    const t = generateToken(b.id);
    const [u] = await tx.update(bots).set({ tokenHash: t.hash }).where(eq(bots.id, b.id)).returning();
    return { bot: u, token: t.token };
  });
  return c.json({ bot: botDto(result.bot), token: result.token }, 201);
});

botRoutes.patch('/bots/:id', async (c) => {
  const { db, config } = c.get('deps');
  const b = await ownedBot(db, c.get('user').id, c.req.param('id'));
  const body = validate(Patch, await readJson(c));
  const pic = body.photo ? await readPicture(body.photo, config) : null;
  const u = await db.transaction(async (tx) => {
    const avatar = body.photo === undefined ? body.avatar : await replaceAvatar(tx, b.ownerId, b.avatar, pic);
    return (await tx.update(bots).set({ name: body.name, avatar, muted: body.muted, defaultPriority: body.default_priority, alarm: body.alarm }).where(eq(bots.id, b.id)).returning())[0];
  });
  return c.json(botDto(u));
});

botRoutes.post('/bots/:id/token', async (c) => {
  const { db } = c.get('deps');
  const b = await ownedBot(db, c.get('user').id, c.req.param('id'));
  const t = generateToken(b.id);
  await db.update(bots).set({ tokenHash: t.hash }).where(eq(bots.id, b.id));
  return c.json({ token: t.token });
});

botRoutes.delete('/bots/:id', async (c) => {
  const { db } = c.get('deps');
  const b = await ownedBot(db, c.get('user').id, c.req.param('id'));
  await db.transaction(async (tx) => {
    await replaceAvatar(tx, b.ownerId, b.avatar, null);
    await tx.delete(bots).where(eq(bots.id, b.id));
  });
  return c.body(null, 204);
});
