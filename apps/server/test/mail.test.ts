import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, type TestCtx } from './helpers.ts';
import type { Mailer } from '../src/mail/mailer.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

function fakeMailer() {
  const sent: { to: string; subject: string; text: string }[] = [];
  const m: Mailer = { send: async (to, subject, text) => { sent.push({ to, subject, text }); } };
  return { m, sent };
}
const tokenFrom = (text: string) => /token=([A-Za-z0-9_-]+)/.exec(text)![1];

describe('email opcional', () => {
  it('sem SMTP: features.mail=false e forgot 404', async () => {
    t = await createTestApp();
    expect((await api(t.app, 'GET', '/api/v1/features')).json).toEqual({ mail: false, registration: 'open' });
    expect((await api(t.app, 'POST', '/api/v1/auth/forgot', { email: 'a@x.com' })).status).toBe(404);
  });

  it('forgot envia link; email inexistente não revela nada', async () => {
    const { m, sent } = fakeMailer();
    t = await createTestApp({}, { mailer: m });
    expect((await api(t.app, 'GET', '/api/v1/features')).json.mail).toBe(true);
    await registerUser(t.app, 'a@x.com');
    sent.length = 0;
    expect((await api(t.app, 'POST', '/api/v1/auth/forgot', { email: 'nao@x.com' })).status).toBe(204);
    expect(sent).toHaveLength(0);
    expect((await api(t.app, 'POST', '/api/v1/auth/forgot', { email: 'A@x.com' })).status).toBe(204);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('a@x.com');
    expect(sent[0].text).toContain('/reset?token=');
  });

  it('reset troca senha, derruba sessões e o token só vale uma vez', async () => {
    const { m, sent } = fakeMailer();
    t = await createTestApp({}, { mailer: m });
    const u = await registerUser(t.app, 'b@x.com');
    await api(t.app, 'POST', '/api/v1/auth/forgot', { email: 'b@x.com' });
    const token = tokenFrom(sent.at(-1)!.text);
    expect((await api(t.app, 'POST', '/api/v1/auth/reset', { token, password: 'nova-senha-123' })).status).toBe(204);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, { cookie: u.cookie })).status).toBe(401);
    expect((await api(t.app, 'POST', '/api/v1/auth/login', { email: 'b@x.com', password: 'nova-senha-123' })).status).toBe(200);
    expect((await api(t.app, 'POST', '/api/v1/auth/reset', { token, password: 'outra-senha-1' })).status).toBe(400);
  });

  it('token expirado → 400', async () => {
    const { m, sent } = fakeMailer();
    t = await createTestApp({}, { mailer: m });
    await registerUser(t.app, 'c@x.com');
    await api(t.app, 'POST', '/api/v1/auth/forgot', { email: 'c@x.com' });
    t.clock.advance(61 * 60_000);
    expect((await api(t.app, 'POST', '/api/v1/auth/reset', { token: tokenFrom(sent.at(-1)!.text), password: 'nova-senha-123' })).status).toBe(400);
  });

  it('cadastro com SMTP envia verificação; verify marca o email', async () => {
    const { m, sent } = fakeMailer();
    t = await createTestApp({}, { mailer: m });
    await registerUser(t.app, 'd@x.com');
    const v = sent.find((s) => s.text.includes('/verify?token='))!;
    expect(v).toBeTruthy();
    expect((await api(t.app, 'POST', '/api/v1/auth/verify', { token: tokenFrom(v.text) })).status).toBe(204);
  });
});
