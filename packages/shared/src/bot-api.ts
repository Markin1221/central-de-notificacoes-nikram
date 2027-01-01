import { z } from 'zod';

export const Priority = z.enum(['low', 'normal', 'high']);
export type Priority = z.infer<typeof Priority>;

export const BUILTIN_TYPES = ['notification', 'conversation'] as const;
export const MessageType = z.string().min(1).max(64);

const byteLen = (s: string) => Buffer.byteLength(s, 'utf8');

export const InlineButton = z.union([
  z.object({ text: z.string().min(1).max(64), callback_data: z.string().min(1).refine((s) => byteLen(s) <= 64, 'callback_data must be at most 64 bytes') }).strict(),
  z.object({ text: z.string().min(1).max(64), url: z.string().url() }).strict(),
]);
export type InlineButton = z.infer<typeof InlineButton>;

export const InlineKeyboardMarkup = z.object({ inline_keyboard: z.array(z.array(InlineButton).min(1).max(8)).max(10) });
export type InlineKeyboardMarkup = z.infer<typeof InlineKeyboardMarkup>;

export const ParseMode = z.enum(['Markdown', 'HTML']);

export function makeSendMessageSchema(maxText: number) {
  return z.object({
    chat_id: z.union([z.number(), z.string()]).optional(),
    text: z.string({ required_error: 'message text is empty' }).min(1, 'message text is empty').max(maxText, 'message is too long'),
    parse_mode: ParseMode.optional(),
    type: MessageType.default('conversation'),
    payload: z.unknown().optional(),
    priority: Priority.default('normal'),
    disable_notification: z.coerce.boolean().optional(),
    reply_markup: InlineKeyboardMarkup.optional(),
    reply_to_message_id: z.coerce.number().int().optional(),
  });
}
export type SendMessageParams = z.infer<ReturnType<typeof makeSendMessageSchema>>;

/** sendPhoto: like sendMessage, with `caption` in place of `text`. The photo itself is checked apart. */
export const makeSendPhotoSchema = (maxText: number) =>
  makeSendMessageSchema(maxText).omit({ text: true }).extend({ caption: z.string().max(maxText, 'message is too long').default('') });

export interface Photo { id: string; mime: string; size: number; width: number; height: number }

export interface Message {
  message_id: number;
  date: number;
  /** The caption when there is a photo; may be empty then. */
  text: string;
  photo?: Photo | null;
  parse_mode?: 'Markdown' | 'HTML' | null;
  type: string;
  payload: unknown | null;
  priority: Priority;
  reply_markup: InlineKeyboardMarkup | null;
  reply_to_message_id?: number | null;
  from: { id: number; is_bot: boolean; name: string };
  edit_date?: number;
}

/** One-line text for lists, quotes and notifications. */
export const messagePreview = (m: Pick<Message, 'text' | 'photo'>) => (m.photo ? `📷 ${m.text || 'Foto'}` : m.text);

export interface CallbackQuery { id: string; data: string; message: Message }

export type Update = { update_id: number } & ({ message: Message } | { callback_query: CallbackQuery });
