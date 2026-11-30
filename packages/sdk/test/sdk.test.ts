import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, createBot, type TestCtx } from '../../../apps/server/test/helpers.ts';
import { CentralBot, CentralError } from '../src/index.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

async function setup(env: Record<string, string> = {}) {
  t = await createTestApp(env, { realClock: true });
  const owner = await registerUser(t.app);
  const b = await createBot(t.app, owner);
  const fetchFn = ((input: any, init?: any) => Promise.resolve(t.app.request(String(input).replace('http://central.test', ''), init))) as typeof fetch;
  const bot = new CentralBot(b.token, { baseUrl: 'http://central.test', fetch: fetchFn });
  return { owner, b, bot };
}

describe('CentralBot', () => {
  it('notify cria notification; ask cria botões com callback_data = texto', async () => {
    const { bot } = await setup();
    const n = await bot.notify('Deploy ok');
    expect(n).toMatchObject({ text: 'Deploy ok', type: 'notification' });
    const q = await bot.ask('Refazer?', [['Sim', 'Não'], [{ text: 'Ver log', data: 'log' }]]);
    expect(q.reply_markup?.inline_keyboard).toEqual([[{ text: 'Sim', callback_data: 'Sim' }, { text: 'Não', callback_data: 'Não' }], [{ text: 'Ver log', callback_data: 'log' }]]);
    const e = await bot.edit(q.message_id, 'Refazendo…');
    expect(e.text).toBe('Refazendo…');
    expect(await bot.delete(q.message_id)).toBe(true);
  });

  it('polling entrega respostas e cliques e confirma', async () => {
    const { owner, b, bot } = await setup();
    const q = await bot.ask('Refazer?', [['Sim']]);
    const got: string[] = [];
    bot.onMessage((m) => { got.push('msg:' + m.text); });
    bot.onCallback(async (cq) => { got.push('cb:' + cq.data); await bot.answer(cq.id, 'ok'); });
    const p = bot.startPolling({ timeout: 1 });
    await api(t.app, 'POST', `/api/v1/bots/${b.botId}/messages`, { text: 'oi' }, owner);
    await api(t.app, 'POST', `/api/v1/bots/${b.botId}/callback`, { message_id: q.message_id, data: 'Sim' }, owner);
    for (let i = 0; i < 50 && got.length < 2; i++) await new Promise((r) => setTimeout(r, 100));
    await p.stop();
    expect(got.sort()).toEqual(['cb:Sim', 'msg:oi']);
    const info = await bot.call<{ pending_update_count: number }>('getWebhookInfo');
    expect(info.pending_update_count).toBe(0);
  });

  it('webhookHandler checa o segredo e despacha', async () => {
    const { bot } = await setup();
    const got: string[] = [];
    bot.onMessage((m) => { got.push(m.text); });
    const h = bot.webhookHandler('s3cr3t');
    const body = JSON.stringify({ update_id: 1, message: { message_id: 1, date: 0, text: 'oi', type: 'conversation', payload: null, priority: 'normal', reply_markup: null, from: { id: 1, is_bot: false, name: 'Eu' } } });
    expect((await h(new Request('http://x/hook', { method: 'POST', body, headers: { 'X-Central-Secret': 'errado' } }))).status).toBe(401);
    expect((await h(new Request('http://x/hook', { method: 'POST', body, headers: { 'X-Central-Secret': 's3cr3t' } }))).status).toBe(200);
    expect(got).toEqual(['oi']);
  });

  it('429 vira CentralError com retryAfter', async () => {
    const { bot } = await setup({ BOT_RATE_PER_MIN: '1' });
    await bot.send('1');
    const e = await bot.send('2').catch((x) => x);
    expect(e).toBeInstanceOf(CentralError);
    expect(e.code).toBe(429);
    expect(e.retryAfter).toBeGreaterThan(0);
  });
});
