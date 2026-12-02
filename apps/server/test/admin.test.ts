import { describe, it, expect, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { users } from '../src/db/schema.ts';
import { ensureEnvAdmins } from '../src/admin/bootstrap.ts';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

async function setup() {
  t = await createTestApp();
  const admin = await registerUser(t.app, 'admin@x.com'); // first user becomes admin
  const user = await registerUser(t.app, 'joao@x.com');
  return { admin, user };
}

describe('admin', () => {
  it('só admin acessa', async () => {
    const { user } = await setup();
    for (const [m, p] of [['GET', '/api/v1/admin/stats'], ['GET', '/api/v1/admin/users'], ['GET', '/api/v1/admin/invites'], ['GET', '/api/v1/admin/config']]) {
      expect((await api(t.app, m, p, undefined, user)).status).toBe(403);
    }
  });

  it('estatísticas e lista de usuários com contagens', async () => {
    const { admin, user } = await setup();
    const { token } = await createBot(t.app, user);
    await botCall(t.app, token, 'sendMessage', { text: 'oi' });
    await botCall(t.app, token, 'sendMessage', { text: 'oi 2' });
    const s = await api(t.app, 'GET', '/api/v1/admin/stats', undefined, admin);
    expect(s.status).toBe(200);
    expect(s.json).toMatchObject({ users: 2, admins: 1, disabled: 0, bots: 1, messages_24h: 2, messages_7d: 2, push_devices: 0 });
    const u = await api(t.app, 'GET', '/api/v1/admin/users?q=joao', undefined, admin);
    expect(u.json.users).toHaveLength(1);
    expect(u.json.users[0]).toMatchObject({ email: 'joao@x.com', role: 'user', plan: 'free', disabled: false, bots: 1, messages_24h: 2 });
    expect(u.json.users[0].created_at).toBeTruthy();
  });

  it('muda papel e plano; não deixa sem admin', async () => {
    const { admin, user } = await setup();
    const r = await api(t.app, 'PATCH', `/api/v1/admin/users/${user.userId}`, { role: 'admin', plan: 'premium' }, admin);
    expect(r.status).toBe(200);
    expect(r.json.user).toMatchObject({ role: 'admin', plan: 'premium' });
    expect((await api(t.app, 'PATCH', `/api/v1/admin/users/${admin.userId}`, { role: 'user' }, admin)).status).toBe(400);
    expect((await api(t.app, 'PATCH', `/api/v1/admin/users/${admin.userId}`, { disabled: true }, admin)).status).toBe(400);
    expect((await api(t.app, 'PATCH', '/api/v1/admin/users/9999', { plan: 'free' }, admin)).status).toBe(404);
  });

  it('desativar derruba sessões, bloqueia login e o bot; reativar volta', async () => {
    const { admin, user } = await setup();
    const { token } = await createBot(t.app, user);
    expect((await api(t.app, 'PATCH', `/api/v1/admin/users/${user.userId}`, { disabled: true }, admin)).status).toBe(200);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, user)).status).toBe(401);
    expect((await api(t.app, 'POST', '/api/v1/auth/login', { email: 'joao@x.com', password: 'senha-forte-1' })).status).toBe(403);
    expect((await botCall(t.app, token, 'sendMessage', { text: 'x' })).status).toBe(401);
    expect((await api(t.app, 'PATCH', `/api/v1/admin/users/${user.userId}`, { disabled: false }, admin)).status).toBe(200);
    expect((await api(t.app, 'POST', '/api/v1/auth/login', { email: 'joao@x.com', password: 'senha-forte-1' })).status).toBe(200);
    expect((await botCall(t.app, token, 'sendMessage', { text: 'x' })).status).toBe(200);
  });

  it('exclui usuário (não a si mesmo)', async () => {
    const { admin, user } = await setup();
    expect((await api(t.app, 'DELETE', `/api/v1/admin/users/${admin.userId}`, undefined, admin)).status).toBe(400);
    expect((await api(t.app, 'DELETE', `/api/v1/admin/users/${user.userId}`, undefined, admin)).status).toBe(204);
    expect((await api(t.app, 'GET', '/api/v1/admin/users', undefined, admin)).json.users).toHaveLength(1);
  });

  it('lista e revoga convites', async () => {
    const { admin } = await setup();
    const inv = await api(t.app, 'POST', '/api/v1/admin/invites', {}, admin);
    const l = await api(t.app, 'GET', '/api/v1/admin/invites', undefined, admin);
    expect(l.json.invites).toEqual([expect.objectContaining({ code: inv.json.code, used_by: null, status: 'active' })]);
    expect((await api(t.app, 'DELETE', `/api/v1/admin/invites/${inv.json.code}`, undefined, admin)).status).toBe(204);
    expect((await api(t.app, 'GET', '/api/v1/admin/invites', undefined, admin)).json.invites).toEqual([]);
  });

  it('mostra a configuração sem segredos', async () => {
    const { admin } = await setup();
    const c = await api(t.app, 'GET', '/api/v1/admin/config', undefined, admin);
    expect(c.json).toMatchObject({ registration: 'open', max_text_length: 4096, monetization: 'off', mail: false, fcm: false });
    expect(JSON.stringify(c.json)).not.toMatch(/postgres:|DATABASE/);
  });
});

describe('ADMIN_EMAILS', () => {
  it('email da lista vira admin no cadastro, mesmo sem convite', async () => {
    t = await createTestApp({ ADMIN_EMAILS: 'Chefe@X.com, outro@x.com', REGISTRATION: 'invite' });
    await registerUser(t.app, 'primeiro@x.com');
    const r = await api(t.app, 'POST', '/api/v1/auth/register', { email: 'chefe@x.com', password: 'senha-forte-1', name: 'Chefe' });
    expect(r.status).toBe(201);
    expect(r.json.user.role).toBe('admin');
    expect((await api(t.app, 'POST', '/api/v1/auth/register', { email: 'ze@x.com', password: 'senha-forte-1', name: 'Zé' })).status).toBe(403);
  });

  it('promove e reativa contas já existentes ao iniciar', async () => {
    t = await createTestApp();
    await registerUser(t.app, 'primeiro@x.com');
    const u = await registerUser(t.app, 'chefe@x.com');
    await t.db.update(users).set({ disabledAt: new Date() }).where(eq(users.id, u.userId));
    await ensureEnvAdmins(t.db, { ...t.config, ADMIN_EMAILS: 'chefe@x.com' });
    const [row] = await t.db.select().from(users).where(eq(users.id, u.userId));
    expect(row.role).toBe('admin');
    expect(row.disabledAt).toBeNull();
  });

  it('o painel não rebaixa, desativa nem exclui quem está na lista', async () => {
    t = await createTestApp({ ADMIN_EMAILS: 'chefe@x.com' });
    const admin = await registerUser(t.app, 'primeiro@x.com');
    const chefe = await registerUser(t.app, 'chefe@x.com');
    for (const body of [{ role: 'user' }, { disabled: true }]) {
      expect((await api(t.app, 'PATCH', `/api/v1/admin/users/${chefe.userId}`, body, admin)).status).toBe(400);
    }
    expect((await api(t.app, 'DELETE', `/api/v1/admin/users/${chefe.userId}`, undefined, admin)).status).toBe(400);
    const list = await api(t.app, 'GET', '/api/v1/admin/users?q=chefe', undefined, admin);
    expect(list.json.users[0]).toMatchObject({ role: 'admin', locked: true });
  });
});
