import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import { parseLayout, type ConversationDto, type Message } from '@central/shared';
import { renderApp, fakeApi } from './utils.tsx';
import { useLayout } from '../src/theme/store.ts';

const m: Message = { message_id: 1, date: Math.floor(Date.now() / 1000), text: 'x', type: 'conversation', payload: null, priority: 'high', reply_markup: null, from: { id: 1, is_bot: true, name: 'B' } };
const convs: ConversationDto[] = [
  { bot: { id: 1, name: 'Deploy bot', avatar: null, muted: false }, last_message: m, unread: 2, pending_actions: 1 },
  { bot: { id: 2, name: 'Loja', avatar: null, muted: false }, last_message: { ...m, message_id: 2, priority: 'normal' }, unread: 1, pending_actions: 0 },
];
afterEach(() => useLayout.setState({ account: null, device: null, draft: null }));

function setup(layout: unknown) {
  const api = fakeApi({ conversations: vi.fn(async () => convs), layout: { get: vi.fn(async () => ({ account: parseLayout(layout), device: null })) } as any });
  return renderApp({ api });
}

describe('início configurável', () => {
  it('ordem stats → pending', async () => {
    setup({ preset: 'A', home: { sections: ['stats', 'pending', 'conversations'] } });
    const stats = await screen.findByRole('region', { name: 'Resumo' });
    const pend = await screen.findByRole('region', { name: /Precisam de você/ });
    expect(stats.compareDocumentPosition(pend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(stats).getByText('3')).toBeInTheDocument();
  });
  it('seção oculta some', async () => {
    setup({ preset: 'A', home: { hidden: ['conversations', 'stats'] } });
    await screen.findByRole('region', { name: /Precisam de você/ });
    expect(screen.queryByRole('region', { name: 'Conversas' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Resumo' })).toBeNull();
  });
});
