import { describe, it, expect, afterEach } from 'vitest';
import { count } from 'drizzle-orm';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';
import { messages, users } from '../src/db/schema.ts';
import { pruneRetention } from '../src/limits/quotas.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

describe('limites', () => {
  it('BOT_RATE_PER_MIN=2: 3ª mensagem → 429 com retry_after, sem gravar nem push; libera após 60s', async () => {
    t = await createTestApp({ BOT_RATE_PER_MIN: '2' });
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    await api(t.app, 'POST', '/api/v1/push/subscriptions', { provider: 'webpush', endpoint: 'https://p.example/1', keys: { p256dh: 'k', auth: 'a' } }, a);
    await botCall(t.app, bot.token, 'sendMessage', { text: '1' });
    await botCall(t.app, bot.token, 'sendMessage', { text: '2' });
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: '3' });
    expect(r.status).toBe(429);
    expect(r.json.parameters.retry_after).toBeGreaterThan(0);
    expect(r.json.description).toMatch(/^Too Many Requests: retry after \d+$/);
    expect((await t.db.select({ n: count() }).from(messages))[0].n).toBe(2);
    expect(t.fakePush.sent).toHaveLength(2);
    t.clock.advance(61_000);
    expect((await botCall(t.app, bot.token, 'sendMessage', { text: '4' })).status).toBe(200);
  });

  it('USER_RATE_PER_MIN limita a Client API', async () => {
    t = await createTestApp({ USER_RATE_PER_MIN: '3' });
    const a = await registerUser(t.app);
    for (let i = 0; i < 3; i++) expect((await api(t.app, 'GET', '/api/v1/bots', undefined, a)).status).toBe(200);
    expect((await api(t.app, 'GET', '/api/v1/bots', undefined, a)).status).toBe(429);
  });

  it('MAX_MSGS_PER_DAY=1: segunda mensagem do dia → 429', async () => {
    t = await createTestApp({ MAX_MSGS_PER_DAY: '1' });
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    expect((await botCall(t.app, bot.token, 'sendMessage', { text: '1' })).status).toBe(200);
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: '2' });
    expect(r.status).toBe(429);
    expect(r.json.parameters.retry_after).toBeGreaterThan(0);
  });

  it('entitlements com MONETIZATION=on', async () => {
    t = await createTestApp({ MONETIZATION: 'on' });
    const a = await registerUser(t.app);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, a)).json.entitlements).toEqual({ no_ads: false });
    await t.db.update(users).set({ plan: 'premium' });
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, a)).json.entitlements).toEqual({ no_ads: true });
  });

  it('MONETIZATION=off libera tudo', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, a)).json.entitlements).toEqual({ no_ads: true });
  });

  it('pruneRetention remove mensagens mais antigas que RETENTION_DAYS', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    await botCall(t.app, bot.token, 'sendMessage', { text: 'velha' });
    t.clock.advance(2 * 86_400_000);
    await botCall(t.app, bot.token, 'sendMessage', { text: 'nova' });
    await pruneRetention(t.db, 1, t.clock.now());
    const left = await t.db.select().from(messages);
    expect(left.map((m) => m.text)).toEqual(['nova']);
    await pruneRetention(t.db, 0, t.clock.now());
    expect(await t.db.select().from(messages)).toHaveLength(1);
  });
});
