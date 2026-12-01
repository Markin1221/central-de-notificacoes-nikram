import type { Api } from './api.ts';
import { isNative, nativeDisablePush, nativeEnablePush, nativePushEnabled } from './native.ts';

export interface PushEnv {
  userAgent: string;
  standalone: boolean;
  hasPush: boolean;
  permission: NotificationPermission;
  requestPermission: () => Promise<NotificationPermission>;
  getRegistration: () => Promise<ServiceWorkerRegistration | undefined>;
}

export type PushSupport = 'ok' | 'needs-install' | 'unsupported' | 'denied' | 'not-configured';

function realEnv(): PushEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  const hasPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  return {
    userAgent: navigator.userAgent,
    standalone: window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
    hasPush,
    permission: hasPush ? Notification.permission : 'default',
    requestPermission: () => Notification.requestPermission(),
    getRegistration: () => (hasPush ? navigator.serviceWorker.ready : Promise.resolve(undefined)),
  };
}

/** Indirection so tests (and future native shells) can swap the environment. */
export const pushEnv = { current: realEnv };

const isIOS = (ua: string) => /iPhone|iPad|iPod/.test(ua);

export function pushSupport(env?: PushEnv): PushSupport {
  if (!env && isNative()) return 'ok';
  env ??= pushEnv.current();
  if (isIOS(env.userAgent) && !env.standalone) return 'needs-install';
  if (!env.hasPush) return 'unsupported';
  if (env.permission === 'denied') return 'denied';
  return 'ok';
}

function b64ToBytes(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function enablePush(api: Api, envIn?: PushEnv): Promise<PushSupport> {
  if (!envIn && isNative()) return nativeEnablePush(api);
  const env = envIn ?? pushEnv.current();
  const support = pushSupport(env);
  if (support !== 'ok') return support;
  if ((await env.requestPermission()) !== 'granted') return 'denied';
  const reg = await env.getRegistration();
  if (!reg) return 'unsupported';
  const key = await api.push.vapid();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await api.push.subscribe({ endpoint: json.endpoint, keys: json.keys });
  return 'ok';
}

export async function disablePush(api: Api, envIn?: PushEnv) {
  if (!envIn && isNative()) return nativeDisablePush(api);
  const env = envIn ?? pushEnv.current();
  const reg = await env.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await api.push.unsubscribe(sub.endpoint).catch(() => {});
  await sub.unsubscribe();
}

export async function isPushEnabled(envIn?: PushEnv) {
  if (!envIn && isNative()) return nativePushEnabled();
  const env = envIn ?? pushEnv.current();
  if (pushSupport(env) !== 'ok' || env.permission !== 'granted') return false;
  const reg = await env.getRegistration();
  return !!(await reg?.pushManager.getSubscription());
}
