import type { Api } from './api.ts';

/* Talks to Capacitor plugins through the bridge the APK injects (window.Capacitor),
   so the web build has no native dependencies and works the same in the browser. */
interface PushPlugin {
  checkPermissions(): Promise<{ receive: string }>;
  requestPermissions(): Promise<{ receive: string }>;
  createChannel(c: { id: string; name: string; importance: number; description?: string; vibration?: boolean }): Promise<void>;
  register(): Promise<void>;
  unregister(): Promise<void>;
  addListener(ev: string, fn: (x: any) => void): Promise<{ remove(): Promise<void> }>;
}

const cap = () => (typeof window !== 'undefined' ? (window as any).Capacitor : undefined);
export const isNative = (): boolean => !!cap()?.isNativePlatform?.();
const plugin = (): PushPlugin | undefined => cap()?.Plugins?.PushNotifications;

const KEY = 'central-native-push-token';
const store = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* ignore */ } } };

export type NativePushResult = 'ok' | 'denied' | 'not-configured';

export async function nativeEnablePush(api: Api): Promise<NativePushResult> {
  const p = plugin();
  if (!p) return 'not-configured';
  const perm = await p.requestPermissions();
  if (perm.receive !== 'granted') return 'denied';
  await p.createChannel({ id: 'mensagens', name: 'Mensagens', description: 'Mensagens dos seus bots', importance: 5, vibration: true }).catch(() => {});
  const token = await new Promise<string | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), 15_000);
    void p.addListener('registration', (t: { value: string }) => { clearTimeout(timer); resolve(t.value); });
    void p.addListener('registrationError', () => { clearTimeout(timer); resolve(null); });
    void p.register().catch(() => { clearTimeout(timer); resolve(null); });
  });
  if (!token) return 'not-configured';
  await api.push.subscribe({ provider: 'fcm', token });
  store.set(token);
  return 'ok';
}

export async function nativeDisablePush(api: Api) {
  const token = store.get();
  if (token) await api.push.unsubscribe(`fcm:${token}`).catch(() => {});
  await plugin()?.unregister().catch(() => {});
  store.set(null);
}

export async function nativePushEnabled() {
  const p = plugin();
  if (!p || !store.get()) return false;
  return (await p.checkPermissions()).receive === 'granted';
}

/** Tapping a notification opens that bot's conversation. */
export async function listenNotificationTaps(navigate: (to: string) => void) {
  const p = plugin();
  if (!p) return () => {};
  const h = await p.addListener('pushNotificationActionPerformed', (a: { notification?: { data?: { botId?: string } } }) => {
    const id = a.notification?.data?.botId;
    if (id) navigate(`/c/${id}`);
  });
  return () => { void h.remove(); };
}
