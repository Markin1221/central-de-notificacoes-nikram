import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderApp, fakeApi } from './utils.tsx';
import { notificationOptions } from '../src/sw-logic.ts';

const bot = { id: 3, name: 'Servidor', avatar: null, muted: false, default_priority: 'normal' as const, delivery_mode: 'polling' as const, alarm: false };
const msg = (id: number, text: string) => ({ message_id: id, date: 1764700000, text, type: 'notification', payload: null, priority: 'high', reply_markup: null, reply_to_message_id: null, from: { id: 3, is_bot: true, name: 'Servidor' } });

describe('alarme de urgentes', () => {
  it('liga e desliga o alarme no bot', async () => {
    const update = vi.fn(async () => ({ ...bot, alarm: true }));
    const api = fakeApi({ bots: { list: vi.fn(async () => [bot]), update } as any });
    renderApp({ initialPath: '/bots', api });
    await userEvent.click(await screen.findByRole('button', { name: 'Ligar alarme de Servidor' }));
    expect(update).toHaveBeenCalledWith(3, { alarm: true });
  });

  it('mostra a tela de alarme e para ao confirmar', async () => {
    const alarms = vi.fn(async () => [{ bot: { id: 3, name: 'Servidor', avatar: null }, message: msg(10, 'Banco fora do ar') }, { bot: { id: 3, name: 'Servidor', avatar: null }, message: msg(12, 'Ainda fora') }]);
    const api = fakeApi({ alarms } as any);
    renderApp({ initialPath: '/', api });
    const dlg = await screen.findByRole('alertdialog', { name: /Urgente · Servidor/ });
    expect(dlg).toHaveTextContent('Banco fora do ar');
    expect(dlg).toHaveTextContent('+1 outro alerta');
    alarms.mockResolvedValue([]);
    await userEvent.click(screen.getByRole('button', { name: 'Vi, parar alarme' }));
    expect(api.read).toHaveBeenCalledWith(3, 12);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('abrir conversa leva para o chat do bot', async () => {
    const api = fakeApi({ alarms: vi.fn(async () => [{ bot: { id: 3, name: 'Servidor', avatar: null }, message: msg(10, 'x') }]), bots: { list: vi.fn(async () => [bot]) } as any } as any);
    renderApp({ initialPath: '/', api });
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir conversa' }));
    expect(api.read).toHaveBeenCalledWith(3, 10);
    expect(await screen.findByRole('heading', { name: 'Servidor' })).toBeInTheDocument();
  });

  it('notificação de alarme fica na tela, vibra e cada repetição toca de novo', () => {
    const a = notificationOptions({ title: 't', body: 'b', data: { botId: 3, messageId: 10 }, alarm: true, tag: 'alarm-10-1' });
    expect(a).toMatchObject({ requireInteraction: true, renotify: true, tag: 'alarm-10-1' });
    expect(a.vibrate!.length).toBeGreaterThan(3);
    expect(notificationOptions({ title: 't', body: 'b', data: { botId: 3, messageId: 10 } }).requireInteraction).toBeUndefined();
  });
});
