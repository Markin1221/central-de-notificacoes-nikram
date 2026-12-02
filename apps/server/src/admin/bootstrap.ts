import { inArray } from 'drizzle-orm';
import type { Config } from '../config.ts';
import type { Db } from '../db/client.ts';
import { users } from '../db/schema.ts';

/** Emails listed in ADMIN_EMAILS, lowercased. */
export const envAdmins = (config: Pick<Config, 'ADMIN_EMAILS'>) =>
  config.ADMIN_EMAILS.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter((e) => e.includes('@'));

export const isEnvAdmin = (config: Pick<Config, 'ADMIN_EMAILS'>, email: string) => envAdmins(config).includes(email.toLowerCase());

/** On startup: accounts already registered with a listed email become admin and are re-enabled. */
export async function ensureEnvAdmins(db: Db, config: Pick<Config, 'ADMIN_EMAILS'>) {
  const list = envAdmins(config);
  if (!list.length) return;
  await db.update(users).set({ role: 'admin', disabledAt: null }).where(inArray(users.email, list));
}
