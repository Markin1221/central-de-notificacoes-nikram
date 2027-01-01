import { sql } from 'drizzle-orm';
import { pgTable, serial, text, timestamp, integer, boolean, jsonb, bigserial, index, uniqueIndex, primaryKey, customType } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: text('name').notNull(),
  avatar: text('avatar'),
  role: text('role', { enum: ['admin', 'user'] }).notNull().default('user'),
  plan: text('plan', { enum: ['free', 'premium'] }).notNull().default('free'),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  disabledAt: timestamp('disabled_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['cookie', 'bearer'] }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  userAgent: text('user_agent'),
});

export const invites = pgTable('invites', {
  code: text('code').primaryKey(),
  createdBy: integer('created_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
  usedBy: integer('used_by').references(() => users.id, { onDelete: 'set null' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const bots = pgTable('bots', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  avatar: text('avatar'),
  tokenHash: text('token_hash').notNull().unique(),
  webhookUrl: text('webhook_url'),
  webhookSecret: text('webhook_secret'),
  deliveryMode: text('delivery_mode', { enum: ['webhook', 'polling', 'ws'] }).notNull().default('polling'),
  muted: boolean('muted').notNull().default(false),
  defaultPriority: text('default_priority', { enum: ['low', 'normal', 'high'] }).notNull().default('normal'),
  /** Urgent (high) messages ring as an alarm: repeated pushes until read, native alarm on Android. */
  alarm: boolean('alarm').notNull().default(false),
  lastErrorMessage: text('last_error_message'),
  lastErrorAt: timestamp('last_error_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('bots_owner_idx').on(t.ownerId)]);

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  botId: integer('bot_id').notNull().references(() => bots.id, { onDelete: 'cascade' }),
  direction: text('direction', { enum: ['bot_to_user', 'user_to_bot'] }).notNull(),
  type: text('type').notNull().default('conversation'),
  text: text('text').notNull(),
  parseMode: text('parse_mode'),
  payload: jsonb('payload'),
  photo: jsonb('photo'),
  priority: text('priority', { enum: ['low', 'normal', 'high'] }).notNull().default('normal'),
  replyMarkup: jsonb('reply_markup'),
  replyToId: integer('reply_to_id'),
  editedAt: timestamp('edited_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  readAt: timestamp('read_at', { withTimezone: true }),
  /** Next repeat of an urgent alarm; null when there is no alarm or it was answered. */
  alarmNextAt: timestamp('alarm_next_at', { withTimezone: true }),
  alarmCount: integer('alarm_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('messages_bot_idx').on(t.botId, t.id), index('messages_alarm_idx').on(t.alarmNextAt),
  // The conversation list asks these for every bot on every new message.
  index('messages_unread_idx').on(t.botId).where(sql`direction = 'bot_to_user' and read_at is null and deleted_at is null`),
  index('messages_reply_idx').on(t.botId, t.id).where(sql`direction = 'user_to_bot'`)]);

/** Message photos (message_id set) and profile pictures (message_id null). */
export const images = pgTable('images', {
  id: text('id').primaryKey(),
  ownerId: integer('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  messageId: integer('message_id').references(() => messages.id, { onDelete: 'cascade' }),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  data: bytea('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('images_owner_idx').on(t.ownerId, t.messageId), index('images_message_idx').on(t.messageId)]);

export const updates = pgTable('updates', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  botId: integer('bot_id').notNull().references(() => bots.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['message', 'callback_query'] }).notNull(),
  payload: jsonb('payload').notNull(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('updates_bot_idx').on(t.botId, t.id)]);

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  provider: text('provider', { enum: ['webpush', 'fcm'] }).notNull(),
  endpoint: text('endpoint').notNull(),
  keys: jsonb('keys'),
  token: text('token'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('push_endpoint_uq').on(t.userId, t.endpoint)]);

export const serverSettings = pgTable('server_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
});

export const emailTokens = pgTable('email_tokens', {
  token: text('token').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['verify', 'reset'] }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const userLayouts = pgTable('user_layouts', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  scope: text('scope', { enum: ['account', 'device'] }).notNull(),
  deviceId: text('device_id').notNull().default(''),
  config: jsonb('config').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.scope, t.deviceId] })]);

/** Dados livres por usuário e chave (ex.: progresso do roteiro), sincronizados entre aparelhos. */
export const userData = pgTable('user_data', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  data: jsonb('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.key] })]);
