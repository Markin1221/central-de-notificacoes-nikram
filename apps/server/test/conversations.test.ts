import { describe, it, expect, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';
import { updates } from '../src/db/schema.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

it('aviso de prioridade baixa não entra em "Precisam de você"', async () => {
  const t = await createTestApp();
  const a = await registerUser(t.app);
  const bot = await createBot(t.app, a);
  const pending = async () => (await api(t.app, 'GET', '/api/v1/conversations', undefined, a)).json[0].pending_actions;
  await botCall(t.app, bot.token, 'sendMessage', { text: 'x', priority: 'low' });
  expect(await pending()).toBe(0);
  await botCall(t.app, bot.token, 'sendMessage', { text: 'x' });
  expect(await pending()).toBe(1);
  await t.close();
});

describe('conversas', () => {
  it('fluxo: bot envia → conversa com unread → usuário responde → update message', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    const s = await botCall(t.app, bot.token, 'sendMessage', { text: 'Quer refazer?' });
    const conv = await api(t.app, 'GET', '/api/v1/conversations', undefined, a);
    expect(conv.json).toHaveLength(1);
    expect(conv.json[0]).toMatchObject({ bot: { id: bot.botId, name: 'Deploy bot' }, unread: 1, pending_actions: 1, last_message: { text: 'Quer refazer?' } });

    const r = await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/messages`, { text: 'sim, refaz', reply_to_message_id: s.json.result.message_id }, a);
    expect(r.status).toBe(201);
    expect(r.json.from.is_bot).toBe(false);
    const ups = await t.db.select().from(updates).where(eq(updates.botId, bot.botId));
    expect(ups).toHaveLength(1);
    expect(ups[0].kind).toBe('message');
    expect((ups[0].payload as any).message).toMatchObject({ text: 'sim, refaz', from: { is_bot: false }, reply_to_message_id: s.json.result.message_id });

    const after = await api(t.app, 'GET', '/api/v1/conversations', undefined, a);
    expect(after.json[0].pending_actions).toBe(0);

    const list = await api(t.app, 'GET', `/api/v1/bots/${bot.botId}/messages`, undefined, a);
    expect(list.json.map((m: any) => m.text)).toEqual(['sim, refaz', 'Quer refazer?']);
  });

  it('resposta a notification é rejeitada', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    const s = await botCall(t.app, bot.token, 'sendMessage', { text: 'CPU ok', type: 'notification' });
    const r = await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/messages`, { text: 'oi', reply_to_message_id: s.json.result.message_id }, a);
    expect(r.status).toBe(400);
  });

  it('clique em botão gera callback_query; data inexistente → 400; answerCallbackQuery', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    const s = await botCall(t.app, bot.token, 'sendMessage', { text: 'Refazer?', type: 'notification', reply_markup: { inline_keyboard: [[{ text: 'Sim', callback_data: 'redo' }]] } });
    const id = s.json.result.message_id;
    const bad = await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/callback`, { message_id: id, data: 'hack' }, a);
    expect(bad.status).toBe(400);
    const okc = await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/callback`, { message_id: id, data: 'redo' }, a);
    expect(okc.status).toBe(200);
    const [u] = await t.db.select().from(updates).where(eq(updates.botId, bot.botId));
    expect(u.kind).toBe('callback_query');
    expect((u.payload as any).callback_query).toMatchObject({ id: okc.json.callback_query_id, data: 'redo', message: { message_id: id } });
    const events: any[] = [];
    t.hub.onUser(a.userId, (e) => events.push(e));
    const ans = await botCall(t.app, bot.token, 'answerCallbackQuery', { callback_query_id: okc.json.callback_query_id, text: 'Refazendo…' });
    expect(ans.json).toEqual({ ok: true, result: true });
    expect(events[0]).toMatchObject({ kind: 'callback.answered', text: 'Refazendo…' });
  });

  it('outro usuário não vê nem responde; marcar lido zera unread', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const b = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    const s = await botCall(t.app, bot.token, 'sendMessage', { text: 'x' });
    expect((await api(t.app, 'GET', '/api/v1/conversations', undefined, b)).json).toHaveLength(0);
    expect((await api(t.app, 'GET', `/api/v1/bots/${bot.botId}/messages`, undefined, b)).status).toBe(404);
    expect((await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/messages`, { text: 'oi' }, b)).status).toBe(404);
    expect((await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/read`, { up_to_message_id: s.json.result.message_id }, a)).status).toBe(204);
    expect((await api(t.app, 'GET', '/api/v1/conversations', undefined, a)).json[0].unread).toBe(0);
  });
});
