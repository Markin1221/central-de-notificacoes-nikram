import type { pushSubscriptions } from '../db/schema.ts';

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;

export interface PushNotification {
  title: string;
  body: string;
  urgency: 'low' | 'normal' | 'high';
  data: { botId: number; messageId: number };
  silent: boolean;
}

export interface PushProvider {
  name: 'webpush' | 'fcm';
  send(sub: PushSubscriptionRow, n: PushNotification): Promise<'ok' | 'gone'>;
}
