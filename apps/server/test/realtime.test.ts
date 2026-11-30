import { describe, it, expect, afterEach } from 'vitest';
import { serve } from '@hono/node-server';
import WebSocket from 'ws';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';

let t: TestCtx;
let server: ReturnType<typeof serve> | undefined;
afterEach(async () => { server?.close(); server = undefined; await t?.close(); });

async function listen() {
  t = await createTestApp({}, { realClock: true });
  return new Promise<number>((resolve) => {
    server = serve({ fetch: t.app.fetch, port: 0 }, (i) => resolve(i.port));
    t.app.injectWebSocket(server);
  });
}

const open = (url: string, headers?: Record<string, string>) => new Promise<{ ws: WebSocket; msgs: any[] }>((resolve, reject) => {
  const ws = new WebSocket(url, { headers });
  const msgs: any[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  ws.on('open', () => setTimeout(() => resolve({ ws, msgs }), 50));
  ws.on('error', reject);
});
const until = async (fn: () => boolean, ms = 2000) => { const end = Date.now() + ms; while (!fn() && Date.now() < end) await new Promise((r) => setTimeout(r, 20)); };

describe('websocket', () => {
  it('cliente recebe message.new quando o bot envia', async () => {
    const port = await listen();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    const { ws, msgs } = await open(`ws://127.0.0.1:${port}/api/v1/ws`, { cookie: a.cookie });
    await botCall(t.app, bot.token, 'sendMessage', { text: 'ao vivo' });
    await until(() => msgs.length > 0);
    expect(msgs[0]).toMatchObject({ kind: 'message.new', botId: bot.botId, message: { text: 'ao vivo' } });
    ws.close();
  });

  it('bot WS recebe resposta do usuário e getUpdates não repete', async () => {
    const port = await listen();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    const { ws, msgs } = await open(`ws://127.0.0.1:${port}/bot${bot.token}/ws`);
    await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/messages`, { text: 'via ws' }, a);
    await until(() => msgs.length > 0);
    expect(msgs[0].message.text).toBe('via ws');
    expect((await botCall(t.app, bot.token, 'getUpdates', {})).json.result).toHaveLength(0);
    ws.close();
  });

  it('bot WS conectando recebe o que ficou na fila', async () => {
    const port = await listen();
    const a = await registerUser(t.app);
    const bot = await createBot(t.app, a);
    await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/messages`, { text: 'antes' }, a);
    const { ws, msgs } = await open(`ws://127.0.0.1:${port}/bot${bot.token}/ws`);
    await until(() => msgs.length > 0);
    expect(msgs[0].message.text).toBe('antes');
    ws.close();
  });

  it('WS sem auth fecha com 4401', async () => {
    const port = await listen();
    const code = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/api/v1/ws`);
      ws.on('close', (c) => resolve(c));
      ws.on('error', () => {});
    });
    expect(code).toBe(4401);
  });
});
