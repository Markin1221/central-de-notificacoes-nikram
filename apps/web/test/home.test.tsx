import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ConversationDto, Message } from '@central/shared';
import { renderApp, fakeApi } from './utils.tsx';

const msg = (o: Partial<Message> = {}): Message => ({ message_id: 10, date: Math.floor(Date.now() / 1000) - 120, text: 'Build #42 falhou. Refazer?', type: 'conversation', payload: null, priority: 'high', reply_markup: { inline_keyboard: [[{ text: 'Refazer', callback_data: 'redo' }]] }, from: { id: 1, is_bot: true, name: 'Deploy bot' }, ...o });
const convs: ConversationDto[] = [
  { bot: { id: 1, name: 'Deploy bot', avatar: null, muted: false }, last_message: msg(), unread: 2, pending_actions: 1 },
  { bot: { id: 2, name: 'Servidor', avatar: null, muted: true }, last_message: msg({ message_id: 11, text: 'CPU voltou ao normal', type: 'notification', priority: 'normal', reply_markup: null }), unread: 0, pending_actions: 0 },
];

describe('início', () => {
  it('pendentes em "Precisam de você" e o resto em "Conversas"', async () => {
    renderApp({ api: fakeApi({ conversations: vi.fn(async () => convs) }) });
    const pend = await screen.findByRole('region', { name: /Precisam de você/ });
    expect(within(pend).getByText('Deploy bot')).toBeInTheDocument();
    expect(within(pend).getByText('Alta')).toBeInTheDocument();
    const rest = screen.getByRole('region', { name: 'Conversas' });
    expect(within(rest).getByText('CPU voltou ao normal')).toBeInTheDocument();
  });

  it('apertar botão chama press', async () => {
    const api = fakeApi({ conversations: vi.fn(async () => convs) });
    renderApp({ api });
    await userEvent.click(await screen.findByRole('button', { name: 'Refazer' }));
    expect(api.press).toHaveBeenCalledWith(1, 10, 'redo');
    expect(await screen.findByText('Enviado')).toBeInTheDocument();
  });

  it('estado vazio leva a criar bot', async () => {
    renderApp({ api: fakeApi() });
    const link = await screen.findByRole('link', { name: 'Criar bot' });
    expect(link).toHaveAttribute('href', '/bots');
  });
});

describe('conversas', () => {
  it('lista com não lidas e silenciado', async () => {
    renderApp({ initialPath: '/conversas', api: fakeApi({ conversations: vi.fn(async () => convs) }) });
    const row = await screen.findByRole('link', { name: /Deploy bot/ });
    expect(row).toHaveAttribute('href', '/c/1');
    expect(within(row).getByLabelText('2 não lidas')).toBeInTheDocument();
    expect(screen.getByLabelText('Silenciado')).toBeInTheDocument();
  });

  it('barra inferior marca a página atual', async () => {
    renderApp({ initialPath: '/conversas', api: fakeApi({ conversations: vi.fn(async () => convs) }) });
    const nav = await screen.findByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('link', { name: /Conversas/ })).toHaveAttribute('aria-current', 'page');
  });
});
