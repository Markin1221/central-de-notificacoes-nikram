import { describe, it, expect, vi, afterEach } from 'vitest';
import { isNative, nativeEnablePush, listenNotificationTaps } from '../src/core/native.ts';
import { enablePush, pushSupport } from '../src/core/push.ts';
import { fakeApi } from './utils.tsx';

type L = (x: any) => void;
function fakeCapacitor(perm: 'granted' | 'denied', regOk = true) {
  const listeners: Record<string, L[]> = {};
  const plugin = {
    checkPermissions: vi.fn(async () => ({ receive: perm })),
    requestPermissions: vi.fn(async () => ({ receive: perm })),
    createChannel: vi.fn(async () => {}),
    register: vi.fn(async () => { setTimeout(() => (regOk ? listeners.registration : listeners.registrationError)?.forEach((f) => f(regOk ? { value: 'TOKEN' } : { error: 'no firebase' })), 0); }),
    unregister: vi.fn(async () => {}),
    addListener: vi.fn(async (ev: string, f: L) => { (listeners[ev] ??= []).push(f); return { remove: async () => {} }; }),
  };
  (window as any).Capacitor = { isNativePlatform: () => true, Plugins: { PushNotifications: plugin } };
  return { plugin, listeners };
}
afterEach(() => { delete (window as any).Capacitor; });

describe('push nativo (Android)', () => {
  it('permitido → registra e assina com provider fcm', async () => {
    const { plugin } = fakeCapacitor('granted');
    const api = fakeApi();
    expect(isNative()).toBe(true);
    expect(await enablePush(api)).toBe('ok');
    expect(plugin.createChannel).toHaveBeenCalledWith(expect.objectContaining({ id: 'mensagens', importance: 5 }));
    expect(api.push.subscribe).toHaveBeenCalledWith({ provider: 'fcm', token: 'TOKEN' });
  });
  it('negado → denied e nada enviado', async () => {
    fakeCapacitor('denied');
    const api = fakeApi();
    expect(await nativeEnablePush(api)).toBe('denied');
    expect(api.push.subscribe).not.toHaveBeenCalled();
  });
  it('sem Firebase no APK → not-configured', async () => {
    fakeCapacitor('granted', false);
    expect(await nativeEnablePush(fakeApi())).toBe('not-configured');
  });
  it('toque na notificação abre a conversa', async () => {
    const { listeners } = fakeCapacitor('granted');
    const nav = vi.fn();
    await listenNotificationTaps(nav);
    listeners.pushNotificationActionPerformed[0]({ notification: { data: { botId: '7' } } });
    expect(nav).toHaveBeenCalledWith('/c/7');
  });
  it('navegador comum continua no Web Push', () => {
    expect(isNative()).toBe(false);
    expect(pushSupport({ userAgent: 'Chrome', standalone: true, hasPush: true, permission: 'default', requestPermission: async () => 'granted', getRegistration: async () => undefined })).toBe('ok');
  });
});
