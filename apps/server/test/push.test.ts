import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';
import { pushSubscriptions } from '../src/db/schema.ts';
import { ensureVapidKeys } from '../src/push/vapid.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

async function setup() {
  t = await createTestApp();
  const a = await registerUser(t.app);
  const bot = await createBot(t.app, a);
  const sub = await api(t.app, 'POST', '/api/v1/push/subscriptions', { provider: 'webpush', endpoint: 'https://push.example/abc', keys: { p256dh: 'k', auth: 'a' } }, a);
  expect(sub.status).toBe(201);
  return { a, bot };
}

describe('push', () => {
  it('mensagem normal → 1 envio com título do bot e corpo truncado', async () => {
    const { bot } = await setup();
    await botCall(t.app, bot.token, 'sendMessage', { text: 'x'.repeat(300) });
    expect(t.fakePush.sent).toHaveLength(1);
    const n = t.fakePush.sent[0].n;
    expect(n.title).toBe('Deploy bot');
    expect(n.body.length).toBeLessThanOrEqual(140);
    expect(n.urgency).toBe('normal');
    expect(n.data.botId).toBe(bot.botId);
  });

  it('muted, low e disable_notification não enviam; high usa urgency high', async () => {
    const { a, bot } = await setup();
    await botCall(t.app, bot.token, 'sendMessage', { text: 'x', priority: 'low' });
    await botCall(t.app, bot.token, 'sendMessage', { text: 'x', disable_notification: true });
    await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { muted: true }, a);
    await botCall(t.app, bot.token, 'sendMessage', { text: 'x', priority: 'high' });
    expect(t.fakePush.sent).toHaveLength(0);
    await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { muted: false }, a);
    await botCall(t.app, bot.token, 'sendMessage', { text: 'x', priority: 'high' });
    expect(t.fakePush.sent[0].n.urgency).toBe('high');
  });

  it('assinatura "gone" é removida', async () => {
    const { bot } = await setup();
    t.fakePush.reply = 'gone';
    await botCall(t.app, bot.token, 'sendMessage', { text: 'x' });
    expect(await t.db.select().from(pushSubscriptions)).toHaveLength(0);
  });

  it('DELETE remove assinatura; endpoint repetido não duplica', async () => {
    const { a } = await setup();
    await api(t.app, 'POST', '/api/v1/push/subscriptions', { provider: 'webpush', endpoint: 'https://push.example/abc', keys: { p256dh: 'k2', auth: 'a2' } }, a);
    expect(await t.db.select().from(pushSubscriptions)).toHaveLength(1);
    expect((await api(t.app, 'DELETE', '/api/v1/push/subscriptions', { endpoint: 'https://push.example/abc' }, a)).status).toBe(204);
    expect(await t.db.select().from(pushSubscriptions)).toHaveLength(0);
  });

  it('chaves VAPID persistem no banco e /push/vapid as expõe', async () => {
    t = await createTestApp();
    const k1 = await ensureVapidKeys(t.db, t.config);
    const k2 = await ensureVapidKeys(t.db, t.config);
    expect(k1.publicKey).toBe(k2.publicKey);
    const r = await api(t.app, 'GET', '/api/v1/push/vapid');
    expect(r.json.publicKey).toBe(k1.publicKey);
  });

  it('teste diz o que o serviço de push respondeu', async () => {
    const { a } = await setup();
    const test = (endpoint = 'https://push.example/abc') => api(t.app, 'POST', '/api/v1/push/test', { endpoint }, a);
    expect((await test()).json).toEqual({ result: 'ok' });
    expect(t.fakePush.sent).toHaveLength(1);
    expect((await test('https://push.example/outro')).json).toEqual({ result: 'gone' });
    t.fakePush.reply = { error: '403 {"reason":"BadJwtToken"}' };
    expect((await test()).json).toEqual({ result: 'error', error: '403 {"reason":"BadJwtToken"}' });
    expect(await t.db.select().from(pushSubscriptions)).toHaveLength(1);
    t.fakePush.reply = 'gone';
    expect((await test()).json).toEqual({ result: 'gone' });
    expect(await t.db.select().from(pushSubscriptions)).toHaveLength(0);
    expect((await api(t.app, 'POST', '/api/v1/push/test', { endpoint: 'x' })).status).toBe(401);
  });
});
