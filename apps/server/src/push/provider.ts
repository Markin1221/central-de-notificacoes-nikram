import type { pushSubscriptions } from '../db/schema.ts';

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;

export interface PushNotification {
  title: string;
  body: string;
  urgency: 'low' | 'normal' | 'high';
  data: { botId: number; messageId: number };
  silent: boolean;
  /** Urgent alarm: repeated until read; Android rings like an alarm clock. */
  alarm?: boolean;
  /** Notification tag; a new tag per repeat makes the device sound again. */
  tag?: string;
}

/** `error` carries the push service's own reason, e.g. Apple's BadJwtToken. */
export type PushResult = 'ok' | 'gone' | { error: string };

export interface PushProvider {
  name: 'webpush' | 'fcm';
  send(sub: PushSubscriptionRow, n: PushNotification): Promise<PushResult>;
}
