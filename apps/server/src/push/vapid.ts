import webpush from 'web-push';
import { eq } from 'drizzle-orm';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { serverSettings } from '../db/schema.ts';

export interface VapidKeys { publicKey: string; privateKey: string }

/** Uses env keys when set; otherwise generates once and stores them in server_settings. */
export async function ensureVapidKeys(db: Db, config: Config): Promise<VapidKeys> {
  if (config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY) return { publicKey: config.VAPID_PUBLIC_KEY, privateKey: config.VAPID_PRIVATE_KEY };
  const [row] = await db.select().from(serverSettings).where(eq(serverSettings.key, 'vapid'));
  if (row) return row.value as VapidKeys;
  const keys = webpush.generateVAPIDKeys();
  await db.insert(serverSettings).values({ key: 'vapid', value: keys }).onConflictDoNothing();
  const [saved] = await db.select().from(serverSettings).where(eq(serverSettings.key, 'vapid'));
  return saved.value as VapidKeys;
}
