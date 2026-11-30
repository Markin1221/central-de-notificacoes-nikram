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
    features: vi.fn(async () => ({ mail: false, registration: 'open' })), forgot: vi.fn(), reset: vi.fn(), verify: vi.fn(async () => {}),
    bots: { list: vi.fn(async () => []), create: vi.fn(), update: vi.fn(), regenerate: vi.fn(), remove: vi.fn() },
    conversations: vi.fn(async () => []), messages: vi.fn(async () => []), reply: vi.fn(), press: vi.fn(async () => ({ callback_query_id: 'x' })), read: vi.fn(async () => {}),
    layout: { get: vi.fn(async () => ({ account: null, device: null })), put: vi.fn(async () => {}), removeDevice: vi.fn(async () => {}) },
    admin: { invite: vi.fn(async () => ({ code: 'abc', url: 'https://x/register?invite=abc' })) },
    push: { vapid: vi.fn(async () => 'BKEY'), subscribe: vi.fn(async () => {}), unsubscribe: vi.fn(async () => {}) },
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
