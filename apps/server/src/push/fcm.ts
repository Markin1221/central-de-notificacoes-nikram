import type { Config } from '../config.ts';
import type { PushNotification, PushProvider, PushSubscriptionRow } from './provider.ts';

export interface FcmMessage {
  token: string;
  notification?: { title: string; body: string };
  data: Record<string, string>;
  android: { priority: 'high' | 'normal'; notification?: { channelId: 'mensagens'; tag: string } };
}

const GONE = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

/** FCM provider around any sender (firebase-admin in production, a fake in tests). */
export function createFcmProvider(send: (m: FcmMessage) => Promise<void>): PushProvider {
  return {
    name: 'fcm',
    async send(sub: PushSubscriptionRow, n: PushNotification) {
      if (!sub.token) return 'gone';
      // Alarms go as data-only, high priority: the app's own service rings like an alarm clock even when closed.
      const msg: FcmMessage = n.alarm ? {
        token: sub.token,
        data: { alarm: '1', title: n.title, body: n.body, botId: String(n.data.botId), messageId: String(n.data.messageId) },
        android: { priority: 'high' },
      } : {
        token: sub.token,
        notification: { title: n.title, body: n.body },
        data: { botId: String(n.data.botId), messageId: String(n.data.messageId) },
        android: { priority: n.urgency === 'high' ? 'high' : 'normal', notification: { channelId: 'mensagens', tag: `bot-${n.data.botId}` } },
      };
      try { await send(msg); return 'ok'; }
      catch (e) {
        const code = (e as { code?: string; errorInfo?: { code?: string } }).code ?? (e as { errorInfo?: { code?: string } }).errorInfo?.code;
        if (code && GONE.has(code)) return 'gone';
        console.error('fcm', code, (e as Error).message);
        return { error: code ?? (e as Error).message };
      }
    },
  };
}

/** Builds the provider from FCM_SERVICE_ACCOUNT (base64 JSON). Returns null when not configured. */
export function fcmFromEnv(config: Pick<Config, 'FCM_SERVICE_ACCOUNT'>): PushProvider | null {
  if (!config.FCM_SERVICE_ACCOUNT) return null;
  const cred = JSON.parse(Buffer.from(config.FCM_SERVICE_ACCOUNT, 'base64').toString('utf8'));
  let sender: ((m: FcmMessage) => Promise<void>) | null = null;
  const lazy = async (m: FcmMessage) => {
    if (!sender) {
      const { initializeApp, cert, getApps } = await import('firebase-admin/app');
      const { getMessaging } = await import('firebase-admin/messaging');
      const app = getApps().find((a) => a.name === 'central') ?? initializeApp({ credential: cert(cred) }, 'central');
      const messaging = getMessaging(app);
      sender = async (msg) => { await messaging.send(msg); };
    }
    await sender(m);
  };
  return createFcmProvider(lazy);
}
