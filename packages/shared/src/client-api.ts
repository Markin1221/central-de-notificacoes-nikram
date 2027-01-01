import type { Message, Priority } from './bot-api.ts';

export interface UserDto { id: number; email: string; name: string; role: 'admin' | 'user'; plan: 'free' | 'premium'; avatar?: string | null; entitlements?: { no_ads: boolean } }
export interface BotDto { id: number; name: string; avatar: string | null; muted: boolean; default_priority: Priority; delivery_mode: 'webhook' | 'polling' | 'ws'; alarm: boolean }
export interface ConversationDto { bot: Pick<BotDto, 'id' | 'name' | 'avatar' | 'muted'>; last_message: Message | null; unread: number; pending_actions: number }

export interface ActiveAlarm { bot: Pick<BotDto, 'id' | 'name' | 'avatar'>; message: Message }

export type ClientEvent =
  | { kind: 'layout.changed'; scope: 'account' | 'device'; device_id: string }
  | { kind: 'data.changed'; key: string }
  | { kind: 'message.new'; botId: number; message: Message }
  | { kind: 'message.edited'; botId: number; message: Message }
  | { kind: 'message.deleted'; botId: number; message_id: number }
  | { kind: 'callback.answered'; botId: number; callback_query_id: string; text?: string }
  | { kind: 'read'; botId: number; up_to_message_id: number };
