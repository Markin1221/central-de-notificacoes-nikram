import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';

let t: TestCtx;
let owner: Awaited<ReturnType<typeof registerUser>>;
let bot: { botId: number; token: string };
beforeAll(async () => {
  t = await createTestApp({ MAX_PAYLOAD_BYTES: '100' });
  owner = await registerUser(t.app);
  bot = await createBot(t.app, owner);
});
afterAll(async () => { await t.close(); });

describe('Bot API — envio', () => {
  it('getMe', async () => {
    const r = await botCall(t.app, bot.token, 'getMe');
    expect(r.json).toEqual({ ok: true, result: { id: bot.botId, is_bot: true, name: 'Deploy bot' } });
  });

  it('sendMessage JSON preserva emoji e aplica defaults', async () => {
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: 'Deploy ok ✅ ação' });
    expect(r.json.ok).toBe(true);
    expect(r.json.result).toMatchObject({ text: 'Deploy ok ✅ ação', type: 'conversation', priority: 'normal', from: { id: bot.botId, is_bot: true } });
    expect(typeof r.json.result.message_id).toBe('number');
    expect(typeof r.json.result.date).toBe('number');
  });

  it('sendMessage via GET e via form com reply_markup em string', async () => {
    const g = await api(t.app, 'GET', `/bot${bot.token}/sendMessage?text=oi&priority=high`);
    expect(g.json.result).toMatchObject({ text: 'oi', priority: 'high' });
    const kb = JSON.stringify({ inline_keyboard: [[{ text: 'Sim', callback_data: 'yes' }]] });
    const res = await t.app.request(`/bot${bot.token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ text: 'Refazer?', reply_markup: kb, type: 'notification' }).toString() });
    const j: any = await res.json();
    expect(j.result.reply_markup.inline_keyboard[0][0].callback_data).toBe('yes');
    expect(j.result.type).toBe('notification');
  });

  it('token inválido → 401', async () => {
    for (const tok of ['999999:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'lixo', `${bot.botId}:bbbbbbbbbbbbbbbbbbbbbbbbbbbb`]) {
      const r = await botCall(t.app, tok, 'sendMessage', { text: 'x' });
      expect(r.status).toBe(401);
      expect(r.json).toEqual({ ok: false, error_code: 401, description: 'Unauthorized' });
    }
  });

  it('validações → 400 com descrição estilo Telegram', async () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ text: '' }, 'Bad Request: message text is empty'],
      [{}, 'Bad Request: message text is empty'],
      [{ text: 'a'.repeat(4097) }, 'Bad Request: message is too long'],
      [{ text: 'x', chat_id: 12345 }, 'Bad Request: chat not found'],
      [{ text: 'x', payload: { big: 'z'.repeat(200) } }, 'Bad Request: payload is too big'],
      [{ text: 'x', reply_markup: { inline_keyboard: 'nope' } }, 'Bad Request: invalid reply_markup'],
    ];
    for (const [p, d] of cases) {
      const r = await botCall(t.app, bot.token, 'sendMessage', p);
      expect(r.status, JSON.stringify(p)).toBe(400);
      expect(r.json.description).toBe(d);
    }
  });

  it('chat_id do dono é aceito', async () => {
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: 'x', chat_id: owner.userId });
    expect(r.json.ok).toBe(true);
  });

  it('método desconhecido → 404', async () => {
    const r = await botCall(t.app, bot.token, 'sendSticker', {});
    expect(r.status).toBe(404);
    expect(r.json.description).toBe('Not Found');
  });

  it('editMessageText e deleteMessage', async () => {
    const s = await botCall(t.app, bot.token, 'sendMessage', { text: 'v1' });
    const id = s.json.result.message_id;
    const e = await botCall(t.app, bot.token, 'editMessageText', { message_id: id, text: 'v2' });
    expect(e.json.result).toMatchObject({ message_id: id, text: 'v2' });
    expect(typeof e.json.result.edit_date).toBe('number');
    const other = await createBot(t.app, owner, 'Outro');
    const bad = await botCall(t.app, other.token, 'editMessageText', { message_id: id, text: 'hack' });
    expect(bad.status).toBe(400);
    expect(bad.json.description).toBe('Bad Request: message to edit not found');
    expect((await botCall(t.app, bot.token, 'deleteMessage', { message_id: id })).json).toEqual({ ok: true, result: true });
    expect((await botCall(t.app, bot.token, 'editMessageText', { message_id: id, text: 'v3' })).status).toBe(400);
  });
});
