/// <reference lib="webworker" />
import { matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { notificationOptions, notificationTarget, type PushPayload } from './sw-logic.ts';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

precacheAndRoute(self.__WB_MANIFEST);
self.addEventListener('install', () => { void self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });

// Opening a notification lands on /c/…: answer from the phone instead of waiting for the server to wake up.
self.addEventListener('fetch', (e) => {
  const { pathname } = new URL(e.request.url);
  if (e.request.mode !== 'navigate' || pathname === '/' || /^\/(api|docs|health|guia)(\/|$)|^\/bot[^/]*\//.test(pathname)) return;
  e.respondWith(matchPrecache('/index.html').then((r) => r ?? fetch(e.request)));
});

self.addEventListener('push', (e) => {
  let p: PushPayload;
  try { p = e.data?.json() as PushPayload; } catch { p = { title: 'Central', body: e.data?.text() ?? '' }; }
  e.waitUntil((async () => {
    // Alarm repeats: drop the previous copy so the lock screen shows one alarm, not dozens.
    if (p.alarm && p.data) {
      const old = await self.registration.getNotifications().catch(() => [] as Notification[]);
      for (const n of old) if ((n.data as PushPayload['data'])?.messageId === p.data.messageId) n.close();
    }
    await self.registration.showNotification(p.title || 'Central', notificationOptions(p));
  })());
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
