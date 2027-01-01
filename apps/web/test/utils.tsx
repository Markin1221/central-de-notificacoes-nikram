import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient } from '@tanstack/react-query';
import { vi } from 'vitest';
import type { UserDto } from '@central/shared';
import { App } from '../src/App.tsx';
import { AppProviders } from '../src/core/context.tsx';
import { useSession } from '../src/core/session.ts';
import { ApiError, type Api } from '../src/core/api.ts';

export const user: UserDto = { id: 1, email: 'eu@x.com', name: 'Nikram', role: 'admin', plan: 'free' };

/** Builds an Api where every method is a vi.fn; pass overrides for what the test needs. */
export function fakeApi(over: Omit<Partial<Api>, 'me'> & { me?: UserDto | null } = {}): Api {
  const me = over.me === undefined ? user : over.me;
  const api: any = {
    login: vi.fn(), register: vi.fn(), logout: vi.fn(async () => {}),
    me: vi.fn(async () => { if (!me) throw new ApiError(401, 'Unauthorized'); return me; }),
    setPhoto: vi.fn(async (photo: string | null) => ({ ...user, avatar: photo && '/api/v1/images/eu' })),
    features: vi.fn(async () => ({ mail: false, registration: 'open' })), forgot: vi.fn(), reset: vi.fn(), verify: vi.fn(async () => {}),
    bots: { list: vi.fn(async () => []), create: vi.fn(), update: vi.fn(), regenerate: vi.fn(), remove: vi.fn() },
    data: { get: vi.fn(async () => ({ data: null, updated_at: null })), put: vi.fn(async () => {}) },
    alarms: vi.fn(async () => []),
    setPriority: vi.fn(async (_b: number, id: number, priority: string) => ({ message_id: id, date: 1, text: 'x', type: 'conversation', payload: null, priority, reply_markup: null, reply_to_message_id: null, from: { id: 1, is_bot: true, name: 'b' } })),
    conversations: vi.fn(async () => []), messages: vi.fn(async () => []), reply: vi.fn(), press: vi.fn(async () => ({ callback_query_id: 'x' })), read: vi.fn(async () => {}),
    layout: { get: vi.fn(async () => ({ account: null, device: null })), put: vi.fn(async () => {}), removeDevice: vi.fn(async () => {}) },
    admin: {
      invite: vi.fn(async () => ({ code: 'abc', url: 'https://x/register?invite=abc' })),
      stats: vi.fn(async () => ({ users: 3, admins: 1, disabled: 1, bots: 4, messages_24h: 120, messages_7d: 900, push_devices: 2, pending_updates: 0, bots_with_errors_24h: 1 })),
      users: vi.fn(async () => [
        { id: 1, email: 'eu@x.com', name: 'Nikram', role: 'admin', plan: 'free', disabled: false, created_at: '2026-11-29T12:00:00Z', bots: 2, messages_24h: 100 },
        { id: 2, email: 'joao@x.com', name: 'João', role: 'user', plan: 'free', disabled: false, created_at: '2026-11-30T12:00:00Z', bots: 1, messages_24h: 20 },
      ]),
      updateUser: vi.fn(async (id: number, p: object) => ({ id, email: 'joao@x.com', name: 'João', role: 'user', plan: 'free', disabled: false, created_at: '2026-11-30T12:00:00Z', bots: 1, messages_24h: 20, ...p })),
      deleteUser: vi.fn(async () => {}), setPassword: vi.fn(async () => {}),
      invites: vi.fn(async () => [{ code: 'abc', url: 'https://x/register?invite=abc', expires_at: '2026-12-09T12:00:00Z', used_by: null, status: 'active' }]),
      revokeInvite: vi.fn(async () => {}),
      config: vi.fn(async () => ({ registration: 'invite', public_url: 'https://x', max_text_length: 4096, max_payload_bytes: 16384, bot_rate_per_min: 0, user_rate_per_min: 0, max_bots_per_user: 0, max_msgs_per_day: 0, retention_days: 0, webhook_max_attempts: 8, monetization: 'off', mail: false, fcm: false })),
    },
    push: { vapid: vi.fn(async () => 'BKEY'), subscribe: vi.fn(async () => {}), unsubscribe: vi.fn(async () => {}), test: vi.fn(async () => ({ result: 'ok' as const })) },
  };
  for (const [k, v] of Object.entries(over)) if (k !== 'me') api[k] = typeof v === 'object' && !vi.isMockFunction(v) ? { ...api[k], ...v } : v;
  return api as Api;
}

export function renderApp({ initialPath = '/', me, api, ui }: { initialPath?: string; me?: UserDto | null; api?: Api; ui?: React.ReactNode } = {}) {
  useSession.setState({ user: null, status: 'loading', expired: false });
  const a = api ?? fakeApi({ me });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const r = render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppProviders api={a} queryClient={qc} realtime={false}>{ui ?? <App />}</AppProviders>
    </MemoryRouter>,
  );
  return { ...r, api: a, qc };
}
