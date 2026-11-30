import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, createBot, type TestCtx } from './helpers.ts';
import { resolveBot } from '../src/bots/tokens.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

describe('bots', () => {
  it('cria bot com token no formato id:segredo e lista só os do dono', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const b = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    expect(bot.token).toMatch(/^\d+:[A-Za-z0-9_-]{32,}$/);
    expect(bot.token.startsWith(bot.botId + ':')).toBe(true);
    expect((await api(t.app, 'GET', '/api/v1/bots', undefined, a)).json).toHaveLength(1);
    expect((await api(t.app, 'GET', '/api/v1/bots', undefined, b)).json).toHaveLength(0);
    const listed = (await api(t.app, 'GET', '/api/v1/bots', undefined, a)).json[0];
    expect(listed.token).toBeUndefined();
    expect(listed.token_hash).toBeUndefined();
  });

  it('outro usuário recebe 404 ao editar ou apagar', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const b = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    expect((await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { name: 'x' }, b)).status).toBe(404);
    expect((await api(t.app, 'DELETE', `/api/v1/bots/${bot.botId}`, undefined, b)).status).toBe(404);
    const p = await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { name: 'Novo', muted: true }, a);
    expect(p.json).toMatchObject({ name: 'Novo', muted: true });
  });

  it('regenerar token invalida o antigo; tokens malformados não resolvem', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    const r = await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/token`, {}, a);
    expect(await resolveBot(t.db, bot.token)).toBeNull();
    expect((await resolveBot(t.db, r.json.token))?.id).toBe(bot.botId);
    expect(await resolveBot(t.db, 'lixo')).toBeNull();
    expect(await resolveBot(t.db, `${bot.botId}:errado`)).toBeNull();
  });

  it('MAX_BOTS_PER_USER=1 bloqueia o segundo', async () => {
    t = await createTestApp({ MAX_BOTS_PER_USER: '1' });
    const a = await registerUser(t.app);
    await createBot(t.app, a);
    expect((await api(t.app, 'POST', '/api/v1/bots', { name: 'Outro' }, a)).status).toBe(403);
  });

  it('apagar remove o bot', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    expect((await api(t.app, 'DELETE', `/api/v1/bots/${bot.botId}`, undefined, a)).status).toBe(204);
    expect(await resolveBot(t.db, bot.token)).toBeNull();
  });
});
