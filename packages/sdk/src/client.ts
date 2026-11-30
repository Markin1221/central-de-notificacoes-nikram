import type { CallbackQuery, InlineKeyboardMarkup, Message, SendMessageParams, Update } from '@central/shared';

export class CentralError extends Error {
  constructor(public code: number, public description: string, public retryAfter?: number) { super(`${code}: ${description}`); }
}

export interface CentralBotOptions { baseUrl?: string; fetch?: typeof fetch }
export type ButtonSpec = string | { text: string; data?: string; url?: string };
type SendOpts = Partial<Omit<SendMessageParams, 'text'>>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class CentralBot {
  private base: string;
  private f: typeof fetch;
  private msgHandlers: ((m: Message) => unknown)[] = [];
  private cbHandlers: ((q: CallbackQuery) => unknown)[] = [];

  constructor(private token: string, opts: CentralBotOptions = {}) {
    this.base = (opts.baseUrl ?? process.env.CENTRAL_URL ?? 'http://localhost:3000').replace(/\/$/, '');
    this.f = opts.fetch ?? fetch;
  }

  /** Calls any Bot API method. */
  async call<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const res = await this.f(`${this.base}/bot${this.token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params) });
    const json = (await res.json().catch(() => ({ ok: false, error_code: res.status, description: res.statusText }))) as { ok: boolean; result: T; error_code: number; description: string; parameters?: { retry_after?: number } };
    if (!json.ok) throw new CentralError(json.error_code, json.description, json.parameters?.retry_after);
    return json.result;
  }

  send(text: string, opts: SendOpts = {}) { return this.call<Message>('sendMessage', { text, ...opts }); }
  notify(text: string, opts: SendOpts = {}) { return this.send(text, { type: 'notification', ...opts }); }
  ask(text: string, buttons: ButtonSpec[][], opts: SendOpts = {}) {
    const reply_markup: InlineKeyboardMarkup = {
      inline_keyboard: buttons.map((row) => row.map((b) => {
        if (typeof b === 'string') return { text: b, callback_data: b };
        return b.url ? { text: b.text, url: b.url } : { text: b.text, callback_data: b.data ?? b.text };
      })),
    };
    return this.send(text, { ...opts, reply_markup });
  }
  edit(messageId: number, text: string, opts: { reply_markup?: InlineKeyboardMarkup } = {}) { return this.call<Message>('editMessageText', { message_id: messageId, text, ...opts }); }
  delete(messageId: number) { return this.call<boolean>('deleteMessage', { message_id: messageId }); }
  answer(callbackQueryId: string, text?: string) { return this.call<boolean>('answerCallbackQuery', { callback_query_id: callbackQueryId, text }); }

  onMessage(fn: (m: Message) => unknown) { this.msgHandlers.push(fn); return this; }
  onCallback(fn: (q: CallbackQuery) => unknown) { this.cbHandlers.push(fn); return this; }

  /** Dispatches one update to the registered handlers. */
  async dispatch(u: Update) {
    if ('message' in u) for (const h of this.msgHandlers) await h(u.message);
    else if ('callback_query' in u) for (const h of this.cbHandlers) await h(u.callback_query);
  }

  /** Long polling loop; reconnects with backoff and honors retry_after. */
  startPolling({ timeout = 30 }: { timeout?: number } = {}) {
    let stopped = false;
    let offset: number | undefined;
    const loop = async () => {
      let fails = 0;
      while (!stopped) {
        try {
          const ups = await this.call<Update[]>('getUpdates', { timeout, offset });
          fails = 0;
          for (const u of ups) {
            offset = u.update_id + 1;
            try { await this.dispatch(u); } catch (e) { console.error('[central] handler error', e); }
          }
        } catch (e) {
          if (stopped) break;
          const wait = e instanceof CentralError && e.retryAfter ? e.retryAfter * 1000 : Math.min(30_000, 1000 * 2 ** fails++);
          await sleep(wait);
        }
      }
    };
    const done = loop().then(async () => {
      // confirm what was already handled so it is not delivered again
      if (offset !== undefined) await this.call('getUpdates', { offset, timeout: 0, limit: 1 }).catch(() => {});
    });
    return { stop: async () => { stopped = true; await done; } };
  }

  /** Standard Request → Response handler for webhooks (Hono, Next.js, Bun, Deno, Workers). */
  webhookHandler(secret?: string) {
    return async (req: Request): Promise<Response> => {
      if (secret && req.headers.get('x-central-secret') !== secret) return new Response('unauthorized', { status: 401 });
      let u: Update;
      try { u = (await req.json()) as Update; } catch { return new Response('bad request', { status: 400 }); }
      await this.dispatch(u);
      return new Response('ok');
    };
  }
}
