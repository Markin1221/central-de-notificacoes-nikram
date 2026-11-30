/// <reference lib="webworker" />
import { precacheAndRoute } from 'workbox-precaching';
import { notificationOptions, notificationTarget, type PushPayload } from './sw-logic.ts';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

precacheAndRoute(self.__WB_MANIFEST);
self.addEventListener('install', () => { void self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });

self.addEventListener('push', (e) => {
  let p: PushPayload;
  try { p = e.data?.json() as PushPayload; } catch { p = { title: 'Central', body: e.data?.text() ?? '' }; }
  e.waitUntil(self.registration.showNotification(p.title || 'Central', notificationOptions(p)));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = notificationTarget(e.notification.data);
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins[0] as WindowClient | undefined;
    if (win) { await win.focus(); await win.navigate(url).catch(() => {}); return; }
    await self.clients.openWindow(url);
  })());
});
