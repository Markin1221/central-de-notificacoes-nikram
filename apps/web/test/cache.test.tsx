import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from '../src/App.tsx';
import { AppProviders } from '../src/core/context.tsx';
import { useSession } from '../src/core/session.ts';
import { useLayout } from '../src/theme/store.ts';
import { ApiError } from '../src/core/api.ts';
import { readCache } from '../src/core/cache.ts';
import { fakeApi, renderApp, user } from './utils.tsx';

const conv = { bot: { id: 1, name: 'Loja', avatar: null, muted: false }, unread: 0, pending_actions: 0, last_message: { message_id: 1, date: 1, text: 'Pix recebido', type: 'notification', payload: null, priority: 'normal', reply_markup: null, from: { id: 1, is_bot: true, name: 'Loja' } } };
const hide = () => { const v = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); document.dispatchEvent(new Event('visibilitychange')); v.mockRestore(); };
const open = (api: ReturnType<typeof fakeApi>) => {
  useSession.setState({ user, status: 'in', expired: false }); // what the store starts with when there is saved data
  useLayout.setState({ ready: true });
  return render(<MemoryRouter initialEntries={['/conversas']}><AppProviders api={api} realtime={false}><App /></AppProviders></MemoryRouter>);
};
afterEach(() => localStorage.clear());

it('abre com o que estava salvo enquanto o servidor não responde; 401 sai e apaga tudo', async () => {
  const first = renderApp({ initialPath: '/conversas', api: fakeApi({ conversations: vi.fn(async () => [conv]) as never }) });
  await screen.findByText('Pix recebido');
  hide();
  expect(readCache()?.user.name).toBe('Nikram');
  first.unmount();

  const asleep = open(fakeApi({ conversations: vi.fn(() => new Promise(() => {})) as never, me: vi.fn(async () => { throw new TypeError('offline'); }) as never }));
  expect(screen.getByText('Pix recebido')).toBeInTheDocument();
  await waitFor(() => expect(useSession.getState().status).toBe('in'));
  asleep.unmount();

  const api = fakeApi({ me: null, conversations: vi.fn(async () => { throw new ApiError(401, 'x'); }) as never });
  open(api);
  expect(await screen.findByLabelText('Senha')).toBeInTheDocument();
  expect(readCache()).toBeNull();
  expect(screen.queryByText('Pix recebido')).toBeNull();
});
