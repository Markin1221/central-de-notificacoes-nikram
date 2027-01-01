import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { pushSupport, enablePush, disablePush, resyncPush, testPush, type PushEnv } from '../src/core/push.ts';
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

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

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

  it('ao abrir, registra de novo e troca a inscrição feita com outra chave', async () => {
    const api = fakeApi();
    const old = { ...sub, endpoint: 'velho', options: { applicationServerKey: new Uint8Array([9]).buffer }, unsubscribe: vi.fn(async () => true) };
    const subscribe = vi.fn(async () => sub);
    const e = env({ permission: 'granted', getRegistration: async () => ({ pushManager: { getSubscription: async () => old, subscribe } }) as any });
    await resyncPush(api, e);
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(api.push.subscribe).toHaveBeenCalledWith({ endpoint: 'https://push.example/1', keys: { p256dh: 'P', auth: 'A' } });
  });

  it('ao abrir, não religa quem desativou nem quem nunca permitiu', async () => {
    const api = fakeApi();
    await resyncPush(api, env());
    await disablePush(api, env({ permission: 'granted' }));
    await resyncPush(api, env({ permission: 'granted' }));
    expect(api.push.subscribe).not.toHaveBeenCalled();
  });

  it('teste: inscrição morta é refeita e tenta uma vez mais', async () => {
    const api = fakeApi();
    vi.mocked(api.push.test).mockResolvedValueOnce({ result: 'gone' });
    expect(await testPush(api, env({ permission: 'granted' }))).toEqual({ result: 'ok' });
    expect(api.push.test).toHaveBeenCalledTimes(2);
  });

  it('Ajustes: Enviar teste mostra o motivo da recusa', async () => {
    pushMod.pushEnv.current = () => env({ permission: 'granted', getRegistration: async () => ({ pushManager: { getSubscription: async () => sub } }) as any });
    const { api } = renderApp({ initialPath: '/ajustes' });
    vi.mocked(api.push.test).mockResolvedValueOnce({ result: 'error', error: '403 BadJwtToken' });
    const btn = await screen.findByRole('button', { name: 'Enviar teste' });
    await userEvent.click(btn);
    expect(await screen.findByText(/403 BadJwtToken/)).toBeInTheDocument();
    await userEvent.click(btn);
    expect(await screen.findByText(/Teste enviado/)).toBeInTheDocument();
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
