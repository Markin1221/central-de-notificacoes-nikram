import { Hono } from 'hono';
import { z } from 'zod';
import { and, eq, gt } from 'drizzle-orm';
import type { AppEnv, Deps } from '../app.ts';
import { emailTokens, users } from '../db/schema.ts';
import { ApiError, readJson, validate } from '../http.ts';
import { hashPassword } from '../auth/password.ts';
import { deleteUserSessions, newId } from '../auth/sessions.ts';

const HOUR = 3_600_000;

async function issue(deps: Deps, userId: number, kind: 'verify' | 'reset', ttl: number) {
  const token = newId();
  await deps.db.insert(emailTokens).values({ token, userId, kind, expiresAt: new Date(deps.clock().getTime() + ttl) });
  return token;
}

async function consume(deps: Deps, token: string, kind: 'verify' | 'reset') {
  const [row] = await deps.db.delete(emailTokens).where(and(eq(emailTokens.token, token), eq(emailTokens.kind, kind), gt(emailTokens.expiresAt, deps.clock()))).returning();
  if (!row) throw new ApiError(400, 'Link inválido ou expirado');
  return row.userId;
}

/** Called after registration; never blocks sign-up. */
export async function sendVerification(deps: Deps, user: { id: number; email: string; name: string }) {
  if (!deps.mailer) return;
  const token = await issue(deps, user.id, 'verify', 48 * HOUR);
  await deps.mailer.send(user.email, 'Confirme seu email na Central', `Olá, ${user.name}!\n\nConfirme seu email abrindo:\n${deps.config.PUBLIC_URL}/verify?token=${token}\n`).catch((e) => console.error('mail', e));
}

export const mailRoutes = new Hono<AppEnv>();

mailRoutes.get('/features', (c) => {
  const { mailer, config } = c.get('deps');
  return c.json({ mail: !!mailer, registration: config.REGISTRATION });
});

mailRoutes.use('/auth/forgot', async (c, next) => { if (!c.get('deps').mailer) throw new ApiError(404, 'Not Found'); await next(); });
mailRoutes.use('/auth/reset', async (c, next) => { if (!c.get('deps').mailer) throw new ApiError(404, 'Not Found'); await next(); });

mailRoutes.post('/auth/forgot', async (c) => {
  const deps = c.get('deps');
  const { email } = validate(z.object({ email: z.string().transform((s) => s.trim().toLowerCase()) }), await readJson(c));
  const [u] = await deps.db.select().from(users).where(eq(users.email, email));
  if (u) {
    const token = await issue(deps, u.id, 'reset', HOUR);
    await deps.mailer!.send(u.email, 'Redefinir sua senha da Central', `Alguém pediu para redefinir a senha da sua conta.\n\nSe foi você, abra este link (vale por 1 hora):\n${deps.config.PUBLIC_URL}/reset?token=${token}\n\nSe não foi, ignore este email.\n`).catch((e) => console.error('mail', e));
  }
  return c.body(null, 204);
});

mailRoutes.post('/auth/reset', async (c) => {
  const deps = c.get('deps');
  const b = validate(z.object({ token: z.string().min(1), password: z.string().min(8, 'password must have at least 8 characters') }), await readJson(c));
  const userId = await consume(deps, b.token, 'reset');
  await deps.db.update(users).set({ passwordHash: await hashPassword(b.password) }).where(eq(users.id, userId));
  await deleteUserSessions(deps.db, userId);
  return c.body(null, 204);
});

mailRoutes.post('/auth/verify', async (c) => {
  const deps = c.get('deps');
  const { token } = validate(z.object({ token: z.string().min(1) }), await readJson(c));
  const userId = await consume(deps, token, 'verify');
  await deps.db.update(users).set({ emailVerifiedAt: deps.clock() }).where(eq(users.id, userId));
  return c.body(null, 204);
});
