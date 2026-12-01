import type { BotDto, ConversationDto, LayoutConfig, Message, UserDto } from '@central/shared';

export class ApiError extends Error {
  constructor(public status: number, public description: string, public retryAfter?: number) { super(description); }
}

export interface ApiOptions { baseUrl?: string; fetch?: typeof fetch; onUnauthorized?: () => void }

export type WebPushSub = { endpoint: string; keys: { p256dh: string; auth: string } };

export function createApi(opts: ApiOptions = {}) {
  const base = (opts.baseUrl ?? '') + '/api/v1';
  const f = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  async function call<T>(method: string, path: string, body?: unknown, { silent401 = false } = {}): Promise<T> {
    const res = await f(base + path, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const json = text ? JSON.parse(text) : undefined;
    if (!res.ok) {
      if (res.status === 401 && !silent401) opts.onUnauthorized?.();
      throw new ApiError(res.status, json?.description ?? res.statusText, json?.parameters?.retry_after);
    }
    return json as T;
  }

  return {
    login: (email: string, password: string) => call<{ user: UserDto }>('POST', '/auth/login', { email, password }, { silent401: true }).then((r) => r.user),
    register: (email: string, password: string, name: string, invite?: string) => call<{ user: UserDto }>('POST', '/auth/register', { email, password, name, invite }).then((r) => r.user),
    logout: () => call<void>('POST', '/auth/logout', undefined, { silent401: true }),
    me: () => call<UserDto>('GET', '/me', undefined, { silent401: true }),
    features: () => call<{ mail: boolean; registration: 'open' | 'invite' | 'closed' }>('GET', '/features'),
    forgot: (email: string) => call<void>('POST', '/auth/forgot', { email }),
    reset: (token: string, password: string) => call<void>('POST', '/auth/reset', { token, password }),
    verify: (token: string) => call<void>('POST', '/auth/verify', { token }),
    bots: {
      list: () => call<BotDto[]>('GET', '/bots'),
      create: (name: string) => call<{ bot: BotDto; token: string }>('POST', '/bots', { name }),
      update: (id: number, patch: Partial<{ name: string; muted: boolean; default_priority: 'low' | 'normal' | 'high' }>) => call<BotDto>('PATCH', `/bots/${id}`, patch),
      regenerate: (id: number) => call<{ token: string }>('POST', `/bots/${id}/token`, {}).then((r) => r.token),
      remove: (id: number) => call<void>('DELETE', `/bots/${id}`),
    },
    conversations: () => call<ConversationDto[]>('GET', '/conversations'),
    messages: (botId: number, q: { before?: number; limit?: number } = {}) => {
      const p = new URLSearchParams();
      if (q.before) p.set('before', String(q.before));
      if (q.limit) p.set('limit', String(q.limit));
      const qs = p.toString();
      return call<Message[]>('GET', `/bots/${botId}/messages${qs ? '?' + qs : ''}`);
    },
    reply: (botId: number, text: string, replyTo?: number) => call<Message>('POST', `/bots/${botId}/messages`, { text, reply_to_message_id: replyTo }),
    press: (botId: number, messageId: number, data: string) => call<{ callback_query_id: string }>('POST', `/bots/${botId}/callback`, { message_id: messageId, data }),
    read: (botId: number, upTo: number) => call<void>('POST', `/bots/${botId}/read`, { up_to_message_id: upTo }),
    layout: {
      get: (device: string) => call<{ account: LayoutConfig | null; device: LayoutConfig | null }>('GET', `/layout?device=${encodeURIComponent(device)}`),
      put: (scope: 'account' | 'device', config: LayoutConfig, deviceId?: string) => call<void>('PUT', '/layout', { scope, device_id: deviceId, config }),
      removeDevice: (deviceId: string) => call<void>('DELETE', `/layout?scope=device&device=${encodeURIComponent(deviceId)}`),
    },
    admin: { invite: () => call<{ code: string; url: string }>('POST', '/admin/invites', {}) },
    push: {
      vapid: () => call<{ publicKey: string }>('GET', '/push/vapid').then((r) => r.publicKey),
      subscribe: (sub: WebPushSub | { provider: 'fcm'; token: string }) => call<void>('POST', '/push/subscriptions', 'provider' in sub ? sub : { provider: 'webpush', ...sub }),
      unsubscribe: (endpoint: string) => call<void>('DELETE', '/push/subscriptions', { endpoint }),
    },
  };
}

export type Api = ReturnType<typeof createApi>;
