import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, type TestCtx } from './helpers.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

describe('auth', () => {
  it('primeiro usuário vira admin, segundo vira user', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const b = await registerUser(t.app);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, a)).json.role).toBe('admin');
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, b)).json.role).toBe('user');
  });

  it('login errado dá 401 e /me funciona com cookie e bearer', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app, 'a@x.com');
    const bad = await api(t.app, 'POST', '/api/v1/auth/login', { email: 'a@x.com', password: 'errada123' });
    expect(bad.status).toBe(401);
    expect(bad.json).toMatchObject({ ok: false, error_code: 401 });
    const ok = await api(t.app, 'POST', '/api/v1/auth/login', { email: 'a@x.com', password: 'senha-forte-1' });
    expect(ok.status).toBe(200);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, { cookie: a.cookie })).json.email).toBe('a@x.com');
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, { bearer: a.bearer })).json.email).toBe('a@x.com');
    expect((await api(t.app, 'GET', '/api/v1/me')).status).toBe(401);
  });

  it('logout derruba a sessão', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    expect((await api(t.app, 'POST', '/api/v1/auth/logout', undefined, { cookie: a.cookie })).status).toBe(204);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, { cookie: a.cookie })).status).toBe(401);
  });

  it('REGISTRATION=closed bloqueia exceto o primeiro usuário', async () => {
    t = await createTestApp({ REGISTRATION: 'closed' });
    await registerUser(t.app);
    const r = await api(t.app, 'POST', '/api/v1/auth/register', { email: 'z@x.com', password: 'senha-forte-1', name: 'Z' });
    expect(r.status).toBe(403);
  });

  it('REGISTRATION=invite exige convite válido e o consome', async () => {
    t = await createTestApp({ REGISTRATION: 'invite' });
    const admin = await registerUser(t.app);
    const noInv = await api(t.app, 'POST', '/api/v1/auth/register', { email: 'b@x.com', password: 'senha-forte-1', name: 'B' });
    expect(noInv.status).toBe(403);
    const inv = await api(t.app, 'POST', '/api/v1/admin/invites', {}, admin);
    expect(inv.status).toBe(201);
    const ok = await api(t.app, 'POST', '/api/v1/auth/register', { email: 'b@x.com', password: 'senha-forte-1', name: 'B', invite: inv.json.code });
    expect(ok.status).toBe(201);
    const again = await api(t.app, 'POST', '/api/v1/auth/register', { email: 'c@x.com', password: 'senha-forte-1', name: 'C', invite: inv.json.code });
    expect(again.status).toBe(403);
  });

  it('email duplicado dá 409 e senha curta dá 400', async () => {
    t = await createTestApp();
    await registerUser(t.app, 'd@x.com');
    expect((await api(t.app, 'POST', '/api/v1/auth/register', { email: 'd@x.com', password: 'senha-forte-1', name: 'D' })).status).toBe(409);
    expect((await api(t.app, 'POST', '/api/v1/auth/register', { email: 'e@x.com', password: '123', name: 'E' })).status).toBe(400);
  });

  it('admin redefine senha de outro usuário e derruba sessões dele', async () => {
    t = await createTestApp();
    const admin = await registerUser(t.app);
    const u = await registerUser(t.app, 'r@x.com');
    const r = await api(t.app, 'POST', `/api/v1/admin/users/${u.userId}/password`, { password: 'nova-senha-1' }, admin);
    expect(r.status).toBe(204);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, { cookie: u.cookie })).status).toBe(401);
    expect((await api(t.app, 'POST', '/api/v1/auth/login', { email: 'r@x.com', password: 'nova-senha-1' })).status).toBe(200);
    expect((await api(t.app, 'POST', `/api/v1/admin/users/${admin.userId}/password`, { password: 'xxxxxxxx1' }, u)).status).toBe(401);
  });
});
