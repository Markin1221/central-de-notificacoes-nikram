import webpush from 'web-push';
import type { PushNotification, PushProvider, PushSubscriptionRow } from './provider.ts';
import type { VapidKeys } from './vapid.ts';

export function createWebPushProvider(keys: VapidKeys, subject: string): PushProvider {
  return {
    name: 'webpush',
    async send(sub: PushSubscriptionRow, n: PushNotification) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys as { p256dh: string; auth: string } },
          JSON.stringify({ title: n.title, body: n.body, data: n.data, silent: n.silent, alarm: !!n.alarm, tag: n.tag }),
          { vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey }, urgency: n.urgency === 'normal' ? 'normal' : n.urgency, TTL: 86_400 },
        );
        return 'ok';
      } catch (e) {
        const { statusCode: code, body } = e as { statusCode?: number; body?: string };
        if (code === 404 || code === 410) return 'gone';
        const error = `${code ?? ''} ${body || (e as Error).message}`.trim();
        console.error('webpush', new URL(sub.endpoint).host, error);
        return { error };
      }
    },
  };
}
