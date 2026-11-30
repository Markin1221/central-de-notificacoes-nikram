// @vitest-environment node
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createApi, ApiError } from '../src/core/api.ts';
import { useSession } from '../src/core/session.ts';
import { startTestServer } from './server.ts';
import { sessions } from '../../server/src/db/schema.ts';

let s: Awaited<ReturnType<typeof startTestServer>>;
afterEach(async () => { await s?.close(); });

describe('core/api contra o servidor real', () => {
  it('register → me → bots → reply/press/read', async () => {
    s = await startTestServer();
    const api = createApi({ fetch: s.fetch });
    const u = await api.register('a@x.com', 'senha-forte-1', 'Ana');
    expect(u.role).toBe('admin');
    expect((await api.me()).email).toBe('a@x.com');
    const { bot, token } = await api.bots.create('Deploy bot');
    expect(token).toMatch(/^\d+:/);
    const sent: any = await Promise.resolve(s.t.app.request(`/bot${token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'Refazer?', reply_markup: { inline_keyboard: [[{ text: 'Sim', callback_data: 'y' }]] } }) })).then((r: Response) => r.json());
    const conv = await api.conversations();
    expect(conv[0]).toMatchObject({ unread: 1, bot: { id: bot.id } });
    const m = await api.reply(bot.id, 'oi');
    expect(m.from.is_bot).toBe(false);
    expect((await api.press(bot.id, sent.result.message_id, 'y')).callback_query_id).toBeTruthy();
    await api.read(bot.id, m.message_id);
    expect((await api.conversations())[0].unread).toBe(0);
    expect((await api.messages(bot.id, { limit: 1 }))).toHaveLength(1);
  });

  it('erro vira ApiError com description', async () => {
    s = await startTestServer();
    const api = createApi({ fetch: s.fetch });
    await api.register('b@x.com', 'senha-forte-1', 'B');
    s.clearCookie();
    const e = await api.register('b@x.com', 'senha-forte-1', 'B').catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(409);
    expect(e.description).toBe('Email already registered');
  });

  it('sessão apagada no servidor → onUnauthorized → session expired', async () => {
    s = await startTestServer();
    useSession.setState({ user: null, status: 'loading', expired: false });
    const onUnauthorized = vi.fn(() => useSession.getState().markExpired());
    const api = createApi({ fetch: s.fetch, onUnauthorized });
    await api.register('c@x.com', 'senha-forte-1', 'C');
    await useSession.getState().refresh(api);
    expect(useSession.getState().status).toBe('in');
    await s.t.db.delete(sessions);
    await expect(api.conversations()).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalled();
    expect(useSession.getState()).toMatchObject({ status: 'out', expired: true });
  });

  it('login errado não dispara onUnauthorized', async () => {
    s = await startTestServer();
    const onUnauthorized = vi.fn();
    const api = createApi({ fetch: s.fetch, onUnauthorized });
    await expect(api.login('x@x.com', 'nada-disso')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
