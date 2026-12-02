import { isEnvAdmin } from '../admin/bootstrap.ts';
import { Hono } from 'hono';
import { setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import { and, count, eq, gt, isNull } from 'drizzle-orm';
import { invites, users } from '../db/schema.ts';
import { ApiError, readJson, validate } from '../http.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { COOKIE_NAME, TTL, createSession, deleteSession, deleteUserSessions, newId } from './sessions.ts';
import { requireAdmin, requireUser, type AuthEnv, type User } from './middleware.ts';
import { entitlementsFor } from '../limits/entitlements.ts';
import { sendVerification } from '../mail/routes.ts';

const Register = z.object({ email: z.string().email().transform((s) => s.toLowerCase()), password: z.string().min(8, 'password must have at least 8 characters'), name: z.string().min(1).max(80), invite: z.string().optional() });
const Login = z.object({ email: z.string().transform((s) => s.toLowerCase()), password: z.string() });

export const userDto = (u: User) => ({ id: u.id, email: u.email, name: u.name, role: u.role, plan: u.plan });

export const authRoutes = new Hono<AuthEnv>();

authRoutes.post('/auth/register', async (c) => {
  const { db, config, clock } = c.get('deps');
  const body = validate(Register, await readJson(c));
  const now = clock();
  const [{ n }] = await db.select({ n: count() }).from(users);
  const first = n === 0;
  const boss = isEnvAdmin(config, body.email);
  if (!first && !boss && config.REGISTRATION === 'closed') throw new ApiError(403, 'Registration is closed');
  const user = await db.transaction(async (tx) => {
    if (!first && !boss && config.REGISTRATION === 'invite') {
      if (!body.invite) throw new ApiError(403, 'Invite required');
      const inv = await tx.select().from(invites).where(and(eq(invites.code, body.invite), isNull(invites.usedBy), gt(invites.expiresAt, now))).for('update');
      if (!inv.length) throw new ApiError(403, 'Invalid invite');
    }
    const exists = await tx.select({ id: users.id }).from(users).where(eq(users.email, body.email));
    if (exists.length) throw new ApiError(409, 'Email already registered');
    const [u] = await tx.insert(users).values({ email: body.email, name: body.name, passwordHash: await hashPassword(body.password), role: first || boss ? 'admin' : 'user' }).returning();
    if (!first && !boss && config.REGISTRATION === 'invite') await tx.update(invites).set({ usedBy: u.id }).where(eq(invites.code, body.invite!));
    return u;
  });
  await startCookie(c, user.id);
  await sendVerification(c.get('deps'), user);
  return c.json({ user: userDto(user) }, 201);
});

async function checkLogin(c: any) {
  const { db } = c.get('deps');
  const body = validate(Login, await readJson(c));
  const [u] = await db.select().from(users).where(eq(users.email, body.email));
  if (!u || !(await verifyPassword(u.passwordHash, body.password))) throw new ApiError(401, 'Invalid email or password');
  if (u.disabledAt) throw new ApiError(403, 'Account disabled');
  return u as User;
}

async function startCookie(c: any, userId: number) {
  const { db, config, clock } = c.get('deps');
  const s = await createSession(db, userId, 'cookie', clock(), c.req.header('user-agent'));
  setCookie(c, COOKIE_NAME, s.id, { httpOnly: true, sameSite: 'Lax', path: '/', secure: config.PUBLIC_URL.startsWith('https'), maxAge: TTL.cookie / 1000 });
}

authRoutes.post('/auth/login', async (c) => {
  const u = await checkLogin(c);
  await startCookie(c, u.id);
  return c.json({ user: userDto(u) });
});

authRoutes.post('/auth/token', async (c) => {
  const u = await checkLogin(c);
  const { db, clock } = c.get('deps');
  const s = await createSession(db, u.id, 'bearer', clock(), c.req.header('user-agent'));
  return c.json({ token: s.id, expires_at: s.expiresAt.toISOString() });
});

authRoutes.post('/auth/logout', requireUser, async (c) => {
  await deleteSession(c.get('deps').db, c.get('sessionId'));
  deleteCookie(c, COOKIE_NAME, { path: '/' });
  return c.body(null, 204);
});

authRoutes.get('/me', requireUser, (c) => {
  const u = c.get('user');
  return c.json({ ...userDto(u), entitlements: entitlementsFor(u, c.get('deps').config) });
});

authRoutes.post('/admin/invites', requireUser, requireAdmin, async (c) => {
  const { db, config, clock } = c.get('deps');
  const code = newId().slice(0, 16);
  await db.insert(invites).values({ code, createdBy: c.get('user').id, expiresAt: new Date(clock().getTime() + 7 * 86_400_000) });
  return c.json({ code, url: `${config.PUBLIC_URL}/register?invite=${code}` }, 201);
});

authRoutes.post('/admin/users/:id/password', requireUser, requireAdmin, async (c) => {
  const { db } = c.get('deps');
  const { password } = validate(z.object({ password: z.string().min(8, 'password must have at least 8 characters') }), await readJson(c));
  const id = Number(c.req.param('id'));
  const r = await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, id)).returning({ id: users.id });
  if (!r.length) throw new ApiError(404, 'User not found');
  await deleteUserSessions(db, id);
  return c.body(null, 204);
});
