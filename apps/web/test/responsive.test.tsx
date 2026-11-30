import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import type { ConversationDto } from '@central/shared';
import { renderApp, fakeApi } from './utils.tsx';

const conv: ConversationDto = { bot: { id: 1, name: 'Deploy bot', avatar: null, muted: false }, last_message: null, unread: 0, pending_actions: 0 };
const orig = window.matchMedia;
afterEach(() => { window.matchMedia = orig; });
const wide = () => { window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), media: q, addEventListener() {}, removeEventListener() {} })) as any; };

describe('responsivo', () => {
  it('celular: barra inferior, sem barra lateral', async () => {
    renderApp({ api: fakeApi() });
    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    expect(within(nav).queryByText('Central')).toBeNull();
  });
  it('tablet/PC: barra lateral e conversa ao lado da lista', async () => {
    wide();
    renderApp({ initialPath: '/c/1', api: fakeApi({ conversations: vi.fn(async () => [conv]), bots: { list: vi.fn(async () => [{ id: 1, name: 'Deploy bot', avatar: null, muted: false, default_priority: 'normal', delivery_mode: 'polling' }]) } as any }) });
    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByText('Central')).toBeInTheDocument();
    const row = await screen.findByRole('link', { name: /Deploy bot/ });
    expect(row).toHaveAttribute('aria-current', 'page');
    expect(screen.getByLabelText('Mensagem')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Voltar' })).toBeNull();
  });
});
