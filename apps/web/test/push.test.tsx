import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { pushSupport, enablePush, type PushEnv } from '../src/core/push.ts';
import { notificationTarget } from '../src/sw-logic.ts';
import { renderApp, fakeApi } from './utils.tsx';
import * as pushMod from '../src/core/push.ts';

const sub = { endpoint: 'https://push.example/1', toJSON: () => ({ endpoint: 'https://push.example/1', keys: { p256dh: 'P', auth: 'A' } }), unsubscribe: vi.fn(async () => true) };
function env(o: Partial<PushEnv> = {}): PushEnv {
  return {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    standalone: true,
    hasPush: true,
    permission: 'default',
    requestPermission: vi.fn(async () => 'granted' as NotificationPermission),
    getRegistration: async () => ({ pushManager: { getSubscription: async () => null, subscribe: vi.fn(async () => sub) } }) as any,
    ...o,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('push', () => {
  it('iPhone fora da Tela de Início → needs-install', () => {
    expect(pushSupport(env({ standalone: false }))).toBe('needs-install');
    expect(pushSupport(env())).toBe('ok');
    expect(pushSupport(env({ permission: 'denied' }))).toBe('denied');
    expect(pushSupport(env({ hasPush: false, userAgent: 'Firefox desktop' }))).toBe('unsupported');
    expect(pushSupport(env({ hasPush: false, standalone: false }))).toBe('needs-install');
  });

  it('enablePush assina e manda pro servidor', async () => {
    const api = fakeApi();
    expect(await enablePush(api, env())).toBe('ok');
    expect(api.push.subscribe).toHaveBeenCalledWith({ endpoint: 'https://push.example/1', keys: { p256dh: 'P', auth: 'A' } });
  });

  it('permissão negada não assina', async () => {
    const api = fakeApi();
    expect(await enablePush(api, env({ requestPermission: vi.fn(async () => 'denied' as NotificationPermission) }))).toBe('denied');
    expect(api.push.subscribe).not.toHaveBeenCalled();
  });

  it('clique na notificação abre a conversa do bot', () => {
    expect(notificationTarget({ botId: 7, messageId: 3 })).toBe('/c/7');
    expect(notificationTarget(undefined)).toBe('/');
  });

  it('Ajustes mostra o passo a passo quando precisa instalar', async () => {
    pushMod.pushEnv.current = () => env({ standalone: false });
    renderApp({ initialPath: '/ajustes' });
    expect(await screen.findByText(/Adicionar à Tela de Início/)).toBeInTheDocument();
  });

  it('Ajustes ativa notificações e sai da conta', async () => {
    pushMod.pushEnv.current = () => env();
    const { api } = renderApp({ initialPath: '/ajustes' });
    await userEvent.click(await screen.findByRole('button', { name: 'Ativar notificações' }));
    expect(await screen.findByText('Notificações ativadas neste aparelho')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(api.logout).toHaveBeenCalled();
  });
});
