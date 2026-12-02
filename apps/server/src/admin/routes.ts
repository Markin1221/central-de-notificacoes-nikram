import { Hono } from 'hono';
import { z } from 'zod';
import { and, count, desc, eq, gt, ilike, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { AuthEnv } from '../auth/middleware.ts';
import { requireAdmin, requireUser } from '../auth/middleware.ts';
import { deleteUserSessions } from '../auth/sessions.ts';
import { bots, invites, messages, pushSubscriptions, updates, users } from '../db/schema.ts';
import { ApiError, readJson, validate } from '../http.ts';
import { isEnvAdmin } from './bootstrap.ts';

export const adminRoutes = new Hono<AuthEnv>();
adminRoutes.use('/admin/*', requireUser, requireAdmin);

const DAY = 86_400_000;

adminRoutes.get('/admin/stats', async (c) => {
  const { db, clock } = c.get('deps');
  const now = clock().getTime();
  const d1 = new Date(now - DAY);
  const d7 = new Date(now - 7 * DAY);
  const one = async (q: Promise<{ n: number }[]>) => Number((await q)[0]?.n ?? 0);
  const [u, admins, disabled, b, m1, m7, push, pending, failing] = await Promise.all([
    one(db.select({ n: count() }).from(users)),
    one(db.select({ n: count() }).from(users).where(eq(users.role, 'admin'))),
    one(db.select({ n: count() }).from(users).where(isNotNull(users.disabledAt))),
    one(db.select({ n: count() }).from(bots)),
    one(db.select({ n: count() }).from(messages).where(gt(messages.createdAt, d1))),
    one(db.select({ n: count() }).from(messages).where(gt(messages.createdAt, d7))),
    one(db.select({ n: count() }).from(pushSubscriptions)),
    one(db.select({ n: count() }).from(updates).where(isNull(updates.deliveredAt))),
    one(db.select({ n: count() }).from(bots).where(gt(bots.lastErrorAt, d1))),
  ]);
  return c.json({ users: u, admins, disabled, bots: b, messages_24h: m1, messages_7d: m7, push_devices: push, pending_updates: pending, bots_with_errors_24h: failing });
});

adminRoutes.get('/admin/users', async (c) => {
  const { db, clock } = c.get('deps');
  const q = (c.req.query('q') ?? '').trim().slice(0, 80);
  const d1 = new Date(clock().getTime() - DAY);
  const botCount = db.select({ ownerId: bots.ownerId, n: count().as('n') }).from(bots).groupBy(bots.ownerId).as('bc');
  const msgCount = db.select({ ownerId: bots.ownerId, n: count().as('m') }).from(messages).innerJoin(bots, eq(bots.id, messages.botId)).where(gt(messages.createdAt, d1)).groupBy(bots.ownerId).as('mc');
  const like = `%${q.replace(/[%_\\]/g, (x) => '\\' + x)}%`;
  const rows = await db.select({ u: users, bots: sql<number>`coalesce(${botCount.n}, 0)`, msgs: sql<number>`coalesce(${msgCount.n}, 0)` })
    .from(users)
    .leftJoin(botCount, eq(botCount.ownerId, users.id))
    .leftJoin(msgCount, eq(msgCount.ownerId, users.id))
    .where(q ? or(ilike(users.email, like), ilike(users.name, like)) : undefined)
    .orderBy(desc(users.createdAt), desc(users.id))
    .limit(200);
  const cfg = c.get('deps').config;
  return c.json({ users: rows.map((r) => ({ ...toDto(r.u, Number(r.bots), Number(r.msgs)), locked: isEnvAdmin(cfg, r.u.email) })) });
});

function toDto(u: typeof users.$inferSelect, botsN = 0, msgs = 0) {
  return { id: u.id, email: u.email, name: u.name, role: u.role, plan: u.plan, disabled: !!u.disabledAt, created_at: u.createdAt.toISOString(), bots: botsN, messages_24h: msgs };
}

async function locked(c: { get: (k: 'deps') => { db: any; config: any } }, id: number) {
  const { db, config } = c.get('deps');
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, id));
  return !!u && isEnvAdmin(config, u.email);
}

const Patch = z.object({ role: z.enum(['admin', 'user']).optional(), plan: z.enum(['free', 'premium']).optional(), disabled: z.boolean().optional() }).strict();

adminRoutes.patch('/admin/users/:id', async (c) => {
  const { db, clock } = c.get('deps');
  const id = Number(c.req.param('id'));
  const body = validate(Patch, await readJson(c));
  const self = c.get('user').id === id;
  if ((body.role === 'user' || body.disabled) && await locked(c, id)) throw new ApiError(400, 'This account is admin by ADMIN_EMAILS and cannot be demoted or disabled here');
  if (self && body.role === 'user') throw new ApiError(400, 'You cannot remove your own admin role');
  if (self && body.disabled) throw new ApiError(400, 'You cannot disable your own account');
  const [u] = await db.update(users).set({
    ...(body.role ? { role: body.role } : {}),
    ...(body.plan ? { plan: body.plan } : {}),
    ...(body.disabled === undefined ? {} : { disabledAt: body.disabled ? clock() : null }),
  }).where(eq(users.id, id)).returning();
  if (!u) throw new ApiError(404, 'User not found');
  if (body.disabled) await deleteUserSessions(db, id);
  return c.json({ user: toDto(u) });
});

adminRoutes.delete('/admin/users/:id', async (c) => {
  const { db } = c.get('deps');
  const id = Number(c.req.param('id'));
  if (c.get('user').id === id) throw new ApiError(400, 'You cannot delete your own account');
  if (await locked(c, id)) throw new ApiError(400, 'This account is admin by ADMIN_EMAILS and cannot be deleted here');
  const r = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  if (!r.length) throw new ApiError(404, 'User not found');
  return c.body(null, 204);
});

adminRoutes.get('/admin/invites', async (c) => {
  const { db, config, clock } = c.get('deps');
  const now = clock();
  const rows = await db.select({ i: invites, usedEmail: users.email }).from(invites).leftJoin(users, eq(users.id, invites.usedBy))
    .where(or(isNotNull(invites.usedBy), gt(invites.expiresAt, now))).orderBy(desc(invites.expiresAt)).limit(100);
  return c.json({
    invites: rows.map(({ i, usedEmail }) => ({
      code: i.code, url: `${config.PUBLIC_URL}/register?invite=${i.code}`, expires_at: i.expiresAt.toISOString(),
      used_by: usedEmail ?? null, status: i.usedBy ? 'used' : 'active',
    })),
  });
});

adminRoutes.delete('/admin/invites/:code', async (c) => {
  const { db } = c.get('deps');
  const r = await db.delete(invites).where(and(eq(invites.code, c.req.param('code')), isNull(invites.usedBy))).returning({ code: invites.code });
  if (!r.length) throw new ApiError(404, 'Invite not found or already used');
  return c.body(null, 204);
});

adminRoutes.get('/admin/config', (c) => {
  const k = c.get('deps').config;
  return c.json({
    registration: k.REGISTRATION, public_url: k.PUBLIC_URL, max_text_length: k.MAX_TEXT_LENGTH, max_payload_bytes: k.MAX_PAYLOAD_BYTES,
    bot_rate_per_min: k.BOT_RATE_PER_MIN, user_rate_per_min: k.USER_RATE_PER_MIN, max_bots_per_user: k.MAX_BOTS_PER_USER,
    max_msgs_per_day: k.MAX_MSGS_PER_DAY, retention_days: k.RETENTION_DAYS, webhook_max_attempts: k.WEBHOOK_MAX_ATTEMPTS,
    monetization: k.MONETIZATION, mail: !!k.SMTP_URL, fcm: !!k.FCM_SERVICE_ACCOUNT,
  });
});

