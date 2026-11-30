import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, within, act } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { defaultLayout, type ConversationDto } from '@central/shared';
import { renderApp, fakeApi } from './utils.tsx';
import { useLayout } from '../src/theme/store.ts';

const convs: ConversationDto[] = [
  { bot: { id: 1, name: 'Deploy bot', avatar: null, muted: false }, last_message: null, unread: 3, pending_actions: 0 },
  { bot: { id: 2, name: 'Loja', avatar: null, muted: false }, last_message: null, unread: 0, pending_actions: 0 },
];
const bots = [{ id: 1, name: 'Deploy bot', avatar: null, muted: false, default_priority: 'normal' as const, delivery_mode: 'polling' as const }];
afterEach(() => useLayout.setState({ account: null, device: null, draft: null }));

describe('trilho de bots (preset B)', () => {
  it('B mostra trilho com contadores e navega; A não mostra', async () => {
    const api = fakeApi({ conversations: vi.fn(async () => convs), bots: { list: vi.fn(async () => bots) } as any, layout: { get: vi.fn(async () => ({ account: defaultLayout('B'), device: null })) } as any });
    renderApp({ api });
    const rail = await screen.findByRole('navigation', { name: 'Seus bots' });
    expect(await within(rail).findByLabelText('3 não lidas')).toBeInTheDocument();
    await userEvent.click(within(rail).getByRole('link', { name: /Deploy bot/ }));
    expect(await screen.findByLabelText('Mensagem')).toBeInTheDocument();
    act(() => useLayout.setState({ account: defaultLayout('A') }));
    expect(screen.queryByRole('navigation', { name: 'Seus bots' })).toBeNull();
  });

  it('trocar preset com o chat aberto mantém o texto digitado', async () => {
    const api = fakeApi({ conversations: vi.fn(async () => convs), bots: { list: vi.fn(async () => bots) } as any });
    renderApp({ initialPath: '/c/1', api });
    const input = await screen.findByLabelText('Mensagem');
    await new Promise((r) => setTimeout(r, 20));
    await userEvent.type(input, 'rascunho');
    act(() => useLayout.setState({ account: defaultLayout('B') }));
    expect(await screen.findByRole('navigation', { name: 'Seus bots' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mensagem')).toHaveValue('rascunho');
  });
});
