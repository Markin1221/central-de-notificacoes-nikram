import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';
import { runWebhookTick } from '../src/updates/webhook-worker.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

async function setup(env: Record<string, string> = {}) {
  t = await createTestApp(env, { realClock: true });
  const a = await registerUser(t.app);
  const bot = await createBot(t.app, a);
  const reply = (text: string) => api(t.app, 'POST', `/api/v1/bots/${bot.botId}/messages`, { text }, a);
  return { a, bot, reply };
}

describe('getUpdates', () => {
  it('long poll retorna assim que chega update', async () => {
    const { bot, reply } = await setup();
    const started = Date.now();
    const p = botCall(t.app, bot.token, 'getUpdates', { timeout: 5 });
    setTimeout(() => { void reply('oi'); }, 200);
    const r = await p;
    expect(Date.now() - started).toBeLessThan(3000);
    expect(r.json.result).toHaveLength(1);
    expect(r.json.result[0].message.text).toBe('oi');
  });

  it('offset confirma anteriores; sem offset reaparece após lease', async () => {
    const { bot, reply } = await setup();
    await reply('a'); await reply('b');
    const r1 = await botCall(t.app, bot.token, 'getUpdates', {});
    expect(r1.json.result.map((u: any) => u.message.text)).toEqual(['a', 'b']);
    const last = r1.json.result[1].update_id;
    await reply('c');
    const r2 = await botCall(t.app, bot.token, 'getUpdates', { offset: last + 1 });
    expect(r2.json.result.map((u: any) => u.message.text)).toEqual(['c']);
    const info = await botCall(t.app, bot.token, 'getWebhookInfo');
    expect(info.json.result.pending_update_count).toBe(1);
  });

  it('chamadas paralelas não recebem o mesmo update', async () => {
    const { bot, reply } = await setup();
    for (let i = 0; i < 6; i++) await reply('m' + i);
    const rs = await Promise.all([1, 2, 3].map(() => botCall(t.app, bot.token, 'getUpdates', { limit: 3 })));
    const ids = rs.flatMap((r) => r.json.result.map((u: any) => u.update_id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(6);
  });

  it('limit e timeout fora da faixa → 400', async () => {
    const { bot } = await setup();
    expect((await botCall(t.app, bot.token, 'getUpdates', { limit: 0 })).status).toBe(400);
    expect((await botCall(t.app, bot.token, 'getUpdates', { timeout: 60 })).status).toBe(400);
  });
});

describe('webhook', () => {
  it('entrega com segredo; getUpdates com webhook ativo → 409', async () => {
    const { bot, reply } = await setup();
    const set = await botCall(t.app, bot.token, 'setWebhook', { url: 'https://bot.exemplo.com/hook', secret_token: 's3cr3t' });
    expect(set.json).toEqual({ ok: true, result: true });
    expect((await botCall(t.app, bot.token, 'getUpdates', {})).status).toBe(409);
    await reply('oi');
    const calls: any[] = [];
    const fetchFn = async (url: string, init: any) => { calls.push({ url, init }); return new Response('ok', { status: 200 }); };
    await runWebhookTick({ db: t.db, config: t.config, clock: () => new Date(), fetch: fetchFn as any });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://bot.exemplo.com/hook');
    expect(calls[0].init.headers['X-Central-Secret']).toBe('s3cr3t');
    expect(JSON.parse(calls[0].init.body).message.text).toBe('oi');
    expect((await botCall(t.app, bot.token, 'getWebhookInfo')).json.result.pending_update_count).toBe(0);
  });

  it('webhook fora do ar: backoff, desiste após o máximo e update fica para getUpdates', async () => {
    const { bot, reply } = await setup({ WEBHOOK_MAX_ATTEMPTS: '3' });
    await botCall(t.app, bot.token, 'setWebhook', { url: 'https://bot.exemplo.com/hook' });
    await reply('importante');
    let now = Date.now();
    let calls = 0;
    const fetchFn = async () => { calls++; return new Response('boom', { status: 500 }); };
    const tick = () => runWebhookTick({ db: t.db, config: t.config, clock: () => new Date(now), fetch: fetchFn as any });
    await tick();
    expect(calls).toBe(1);
    await tick();
    expect(calls).toBe(1);
    for (let i = 0; i < 5; i++) { now += 3_600_000; await tick(); }
    expect(calls).toBe(3);
    const info = (await botCall(t.app, bot.token, 'getWebhookInfo')).json.result;
    expect(info.pending_update_count).toBe(1);
    expect(info.last_error_message).toContain('500');
    expect(typeof info.last_error_date).toBe('number');
    expect((await botCall(t.app, bot.token, 'deleteWebhook')).json.result).toBe(true);
    const r = await botCall(t.app, bot.token, 'getUpdates', {});
    expect(r.json.result[0].message.text).toBe('importante');
  });

  it('setWebhook rejeita URL não https fora de teste local', async () => {
    const { bot } = await setup({ NODE_ENV: 'production' });
    expect((await botCall(t.app, bot.token, 'setWebhook', { url: 'http://x.com/h' })).status).toBe(400);
  });
});
