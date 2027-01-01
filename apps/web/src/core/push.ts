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

const OFF = 'central-push-off';
const store = (fn: (s: Storage) => string | null | void) => { try { return fn(localStorage); } catch { return null; } };

const sameKey = (sub: PushSubscription, key: Uint8Array) => {
  const cur = sub.options?.applicationServerKey;
  return !cur || String(new Uint8Array(cur)) === String(key);
};

/** Registers this device on the server. A subscription made with another server key never delivers, so it is replaced. */
async function register(api: Api, reg: ServiceWorkerRegistration) {
  const key = b64ToBytes(await api.push.vapid());
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await api.push.subscribe({ endpoint: json.endpoint, keys: json.keys });
  return sub;
}

/** On every app open: the phone or the server may have dropped the subscription while the app still said "on". */
export async function resyncPush(api: Api, envIn?: PushEnv) {
  if (!envIn && isNative()) return;
  const env = envIn ?? pushEnv.current();
  if (pushSupport(env) !== 'ok' || env.permission !== 'granted' || store((s) => s.getItem(OFF))) return;
  const reg = await env.getRegistration();
  if (reg) await register(api, reg);
}

/** Sends a real push to this device; if the phone's push service dropped it, registers again and retries once. */
export async function testPush(api: Api, envIn?: PushEnv): Promise<{ result: 'ok' | 'gone' | 'error'; error?: string }> {
  const reg = await (envIn ?? pushEnv.current()).getRegistration();
  if (!reg) return { result: 'gone' };
  const sub = await register(api, reg);
  const r = await api.push.test(sub.endpoint);
  if (r.result !== 'gone') return r;
  await sub.unsubscribe();
  return api.push.test((await register(api, reg)).endpoint);
}

export async function enablePush(api: Api, envIn?: PushEnv): Promise<PushSupport> {
  if (!envIn && isNative()) return nativeEnablePush(api);
  const env = envIn ?? pushEnv.current();
  const support = pushSupport(env);
  if (support !== 'ok') return support;
  if ((await env.requestPermission()) !== 'granted') return 'denied';
  const reg = await env.getRegistration();
  if (!reg) return 'unsupported';
  await register(api, reg);
  store((s) => s.removeItem(OFF));
  return 'ok';
}

export async function disablePush(api: Api, envIn?: PushEnv) {
  if (!envIn && isNative()) return nativeDisablePush(api);
  store((s) => s.setItem(OFF, '1'));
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
