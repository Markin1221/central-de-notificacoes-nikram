import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';
import { images } from '../src/db/schema.ts';
import { sniff } from '../src/images/images.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); t = undefined as never; });

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const b64 = PNG.toString('base64');

async function setup(env: Record<string, string> = {}) {
  t = await createTestApp(env);
  const a = await registerUser(t.app);
  return { a, bot: await createBot(t.app, a) };
}
const count = async () => (await t.db.select({ id: images.id }).from(images)).length;
const get = (id: string, a: { cookie: string }) => t.app.request(`/api/v1/images/${id}`, { headers: { cookie: a.cookie } });

describe('fotos', () => {
  it('bot manda por arquivo ou base64; só o dono abre; apagar a mensagem apaga a foto', async () => {
    const { a, bot } = await setup();
    await api(t.app, 'POST', '/api/v1/push/subscriptions', { provider: 'webpush', endpoint: 'https://push.example/abc', keys: { p256dh: 'k', auth: 'a' } }, a);
    const form = new FormData();
    form.set('photo', new File([PNG], 'x.exe', { type: 'text/html' }));
    form.set('caption', 'Vendas');
    form.set('reply_markup', JSON.stringify({ inline_keyboard: [[{ text: 'Ok', callback_data: 'ok' }]] }));
    const res = await t.app.request(`/bot${bot.token}/sendPhoto`, { method: 'POST', body: form });
    const m = ((await res.json()) as any).result;
    expect(m).toMatchObject({ text: 'Vendas', photo: { mime: 'image/png', width: 1, height: 1, size: PNG.length } });
    expect(t.fakePush.sent[0].n.body).toBe('📷 Vendas');
    const img = await get(m.photo.id, a);
    expect(img.headers.get('content-type')).toBe('image/png');
    expect(img.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await img.arrayBuffer()).equals(PNG)).toBe(true);
    const other = await registerUser(t.app);
    const otherBot = await createBot(t.app, other);
    expect((await get(m.photo.id, other)).status).toBe(404);
    expect((await t.app.request(`/api/v1/images/${m.photo.id}`)).status).toBe(401);
    expect((await t.app.request(`/bot${otherBot.token}/getPhoto?photo_id=${m.photo.id}`)).status).toBe(404);
    expect((await api(t.app, 'GET', '/api/v1/conversations', undefined, a)).json[0].last_message.photo.id).toBe(m.photo.id);
    expect((await botCall(t.app, bot.token, 'sendPhoto', { photo: b64 })).json.result.text).toBe('');
    await botCall(t.app, bot.token, 'deleteMessage', { message_id: m.message_id });
    expect(await count()).toBe(1);
  });

  it('usuário manda foto sem texto e o bot baixa', async () => {
    const { a, bot } = await setup();
    const r = await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/messages`, { photo: `data:image/png;base64,${b64}` }, a);
    expect(r.status).toBe(201);
    const up = (await botCall(t.app, bot.token, 'getUpdates')).json.result[0];
    const img = await t.app.request(`/bot${bot.token}/getPhoto?photo_id=${up.message.photo.id}`);
    expect(Buffer.from(await img.arrayBuffer()).equals(PNG)).toBe(true);
    expect((await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/messages`, {}, a)).status).toBe(400);
  });

  it('recusa o que não é foto, link e arquivo grande', async () => {
    const { bot } = await setup({ MAX_PHOTO_BYTES: '200' });
    for (const [photo, msg] of [[undefined, 'required'], ['https://x/a.png', 'URL'], [Buffer.from('<svg onload=alert(1)>').toString('base64'), 'JPEG'], ['A'.repeat(900), 'too big']]) {
      const r = await botCall(t.app, bot.token, 'sendPhoto', { photo });
      expect(r.status).toBe(400);
      expect(r.json.description).toContain(msg);
    }
    expect(await count()).toBe(0);
  });

  it('passou do total da conta: some a foto mais antiga, a mensagem fica', async () => {
    const { a, bot } = await setup({ PHOTO_STORAGE_BYTES: String(PNG.length * 2) });
    await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { photo: b64 }, a);
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push((await botCall(t.app, bot.token, 'sendPhoto', { photo: b64 })).json.result.photo.id);
    expect((await get(ids[0], a)).status).toBe(404);
    expect((await get(ids[1], a)).status).toBe(200);
    expect((await get(ids[2], a)).status).toBe(200);
    expect(await count()).toBe(3); // 2 + foto de perfil do bot
    expect((await api(t.app, 'GET', `/api/v1/bots/${bot.botId}/messages`, undefined, a)).json).toHaveLength(3);
  });

  it('foto de perfil do bot e do usuário: troca, remove e não deixa sobra', async () => {
    const { a, bot } = await setup();
    const path = `/api/v1/bots/${bot.botId}`;
    const first = (await api(t.app, 'PATCH', path, { photo: b64 }, a)).json.avatar;
    const second = (await api(t.app, 'PATCH', path, { photo: b64 }, a)).json.avatar;
    expect(second).not.toBe(first);
    expect(await count()).toBe(1);
    expect((await api(t.app, 'PATCH', path, { muted: true }, a)).json.avatar).toBe(second);
    await api(t.app, 'PATCH', '/api/v1/me', { photo: b64 }, a);
    expect((await api(t.app, 'GET', '/api/v1/me', undefined, a)).json.avatar).toMatch(/^\/api\/v1\/images\//);
    expect((await api(t.app, 'PATCH', '/api/v1/me', { photo: null }, a)).json.avatar).toBeNull();
    await api(t.app, 'DELETE', path, undefined, a);
    expect(await count()).toBe(0);
  });

  it('lê o tamanho de JPEG, GIF e WebP', () => {
    const jpg = Buffer.from('ffd8ffe00004000affc0001108025803200301', 'hex');
    expect(sniff(jpg)).toEqual({ mime: 'image/jpeg', width: 800, height: 600 });
    expect(sniff(Buffer.from('47494638396120035802', 'hex'))).toEqual({ mime: 'image/gif', width: 800, height: 600 });
    const webp = Buffer.alloc(30); webp.write('RIFF', 0); webp.write('WEBPVP8X', 8); webp.writeUIntLE(799, 24, 3); webp.writeUIntLE(599, 27, 3);
    expect(sniff(webp)).toEqual({ mime: 'image/webp', width: 800, height: 600 });
    expect(sniff(jpg.subarray(0, 9))).toBeNull();
  });
});
