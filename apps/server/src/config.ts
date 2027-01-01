import { z } from 'zod';
import { fileURLToPath } from 'node:url';

const int = (d: number) => z.coerce.number().int().min(0).default(d);

const ConfigSchema = z.object({
  NODE_ENV: z.string().default('development'),
  DATABASE_URL: z.string().min(1),
  PORT: int(3000),
  PUBLIC_URL: z.string().default('http://localhost:3000'),
  REGISTRATION: z.enum(['open', 'invite', 'closed']).default('open'),
  /** Comma-separated emails that are always admin (can register without invite, can't be demoted/disabled from the panel). */
  ADMIN_EMAILS: z.string().default(''),
  MAX_TEXT_LENGTH: int(4096),
  MAX_PAYLOAD_BYTES: int(16384),
  MAX_PHOTO_BYTES: int(3_000_000),
  /** Per account; above it the oldest message photos are deleted. */
  PHOTO_STORAGE_BYTES: int(200_000_000),
  BOT_RATE_PER_MIN: int(0),
  USER_RATE_PER_MIN: int(0),
  MAX_BOTS_PER_USER: int(0),
  MAX_MSGS_PER_DAY: int(0),
  RETENTION_DAYS: int(0),
  MONETIZATION: z.enum(['on', 'off']).default('off'),
  CORS_ORIGINS: z.string().default(''),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  /** Contact sent to push services. Apple rejects localhost addresses; empty = first ADMIN_EMAILS or PUBLIC_URL. */
  VAPID_SUBJECT: z.string().default(''),
  WEBHOOK_MAX_ATTEMPTS: int(8),
  SMTP_URL: z.string().optional(),
  FCM_SERVICE_ACCOUNT: z.string().optional(),
  MAIL_FROM: z.string().default('Central <no-reply@localhost>'),
  WEB_DIST: z.string().default(fileURLToPath(new URL('../../web/dist', import.meta.url))),
});

export type Config = z.infer<typeof ConfigSchema>;

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  return ConfigSchema.parse(env);
}
