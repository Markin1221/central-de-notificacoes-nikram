import type { BotDto, ConversationDto, LayoutConfig, Message, UserDto, ActiveAlarm } from '@central/shared';

export class ApiError extends Error {
  constructor(public status: number, public description: string, public retryAfter?: number) { super(description); }
}

export interface ApiOptions { baseUrl?: string; fetch?: typeof fetch; onUnauthorized?: () => void }

export interface AdminStats { users: number; admins: number; disabled: number; bots: number; messages_24h: number; messages_7d: number; push_devices: number; pending_updates: number; bots_with_errors_24h: number }
export interface AdminUser { id: number; email: string; name: string; role: 'admin' | 'user'; plan: 'free' | 'premium'; disabled: boolean; created_at: string; bots: number; messages_24h: number; locked?: boolean }
export interface AdminInvite { code: string; url: string; expires_at: string; used_by: string | null; status: 'active' | 'used' }
export interface AdminConfig { registration: 'open' | 'invite' | 'closed'; public_url: string; max_text_length: number; max_payload_bytes: number; bot_rate_per_min: number; user_rate_per_min: number; max_bots_per_user: number; max_msgs_per_day: number; retention_days: number; webhook_max_attempts: number; monetization: 'on' | 'off'; mail: boolean; fcm: boolean }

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
    setPhoto: (photo: string | null) => call<UserDto>('PATCH', '/me', { photo }),
    features: () => call<{ mail: boolean; registration: 'open' | 'invite' | 'closed' }>('GET', '/features'),
    forgot: (email: string) => call<void>('POST', '/auth/forgot', { email }),
    reset: (token: string, password: string) => call<void>('POST', '/auth/reset', { token, password }),
    verify: (token: string) => call<void>('POST', '/auth/verify', { token }),
    bots: {
      list: () => call<BotDto[]>('GET', '/bots'),
      create: (name: string) => call<{ bot: BotDto; token: string }>('POST', '/bots', { name }),
      update: (id: number, patch: Partial<{ name: string; photo: string | null; muted: boolean; default_priority: 'low' | 'normal' | 'high'; alarm: boolean }>) => call<BotDto>('PATCH', `/bots/${id}`, patch),
      regenerate: (id: number) => call<{ token: string }>('POST', `/bots/${id}/token`, {}).then((r) => r.token),
      remove: (id: number) => call<void>('DELETE', `/bots/${id}`),
    },
    conversations: () => call<ConversationDto[]>('GET', '/conversations'),
    data: {
      get: <T,>(key: string) => call<{ data: T | null; updated_at: string | null }>('GET', `/data/${encodeURIComponent(key)}`),
      put: (key: string, data: object) => call<void>('PUT', `/data/${encodeURIComponent(key)}`, { data }),
    },
    alarms: () => call<ActiveAlarm[]>('GET', '/alarms'),
    setPriority: (botId: number, messageId: number, priority: 'low' | 'normal' | 'high') => call<Message>('PATCH', `/bots/${botId}/messages/${messageId}`, { priority }),
    messages: (botId: number, q: { before?: number; limit?: number } = {}) => {
      const p = new URLSearchParams();
      if (q.before) p.set('before', String(q.before));
      if (q.limit) p.set('limit', String(q.limit));
      const qs = p.toString();
      return call<Message[]>('GET', `/bots/${botId}/messages${qs ? '?' + qs : ''}`);
    },
    reply: (botId: number, text: string, replyTo?: number, photo?: string) => call<Message>('POST', `/bots/${botId}/messages`, { text, reply_to_message_id: replyTo, photo }),
    press: (botId: number, messageId: number, data: string) => call<{ callback_query_id: string }>('POST', `/bots/${botId}/callback`, { message_id: messageId, data }),
    read: (botId: number, upTo: number) => call<void>('POST', `/bots/${botId}/read`, { up_to_message_id: upTo }),
    layout: {
      get: (device: string) => call<{ account: LayoutConfig | null; device: LayoutConfig | null }>('GET', `/layout?device=${encodeURIComponent(device)}`),
      put: (scope: 'account' | 'device', config: LayoutConfig, deviceId?: string) => call<void>('PUT', '/layout', { scope, device_id: deviceId, config }),
      removeDevice: (deviceId: string) => call<void>('DELETE', `/layout?scope=device&device=${encodeURIComponent(deviceId)}`),
    },
    admin: {
      invite: () => call<{ code: string; url: string }>('POST', '/admin/invites', {}),
      stats: () => call<AdminStats>('GET', '/admin/stats'),
      users: (q = '') => call<{ users: AdminUser[] }>('GET', `/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((r) => r.users),
      updateUser: (id: number, patch: Partial<Pick<AdminUser, 'role' | 'plan' | 'disabled'>>) => call<{ user: AdminUser }>('PATCH', `/admin/users/${id}`, patch).then((r) => r.user),
      deleteUser: (id: number) => call<void>('DELETE', `/admin/users/${id}`),
      setPassword: (id: number, password: string) => call<void>('POST', `/admin/users/${id}/password`, { password }),
      invites: () => call<{ invites: AdminInvite[] }>('GET', '/admin/invites').then((r) => r.invites),
      revokeInvite: (code: string) => call<void>('DELETE', `/admin/invites/${encodeURIComponent(code)}`),
      config: () => call<AdminConfig>('GET', '/admin/config'),
    },
    push: {
      vapid: () => call<{ publicKey: string }>('GET', '/push/vapid').then((r) => r.publicKey),
      subscribe: (sub: WebPushSub | { provider: 'fcm'; token: string }) => call<void>('POST', '/push/subscriptions', 'provider' in sub ? sub : { provider: 'webpush', ...sub }),
      test: (endpoint: string) => call<{ result: 'ok' | 'gone' | 'error'; error?: string }>('POST', '/push/test', { endpoint }),
      unsubscribe: (endpoint: string) => call<void>('DELETE', '/push/subscriptions', { endpoint }),
    },
  };
}

export type Api = ReturnType<typeof createApi>;
