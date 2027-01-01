import type { Message } from './bot-api.ts';

const unformat = (text: string, mode: Message['parse_mode']) => {
  if (mode === 'HTML') return text.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  if (mode !== 'Markdown') return text;
  return text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|__|~~|`+/g, '').replace(/(^|\s)([*_])(\S.*?)\2(?=\W|$)/gm, '$1$3').replace(/^#+\s+/gm, '');
};

/** Plain text for lists, quotes and notifications, where formatting marks would show up raw. */
export const messagePreview = (m: Pick<Message, 'text' | 'photo' | 'parse_mode'>) => {
  const text = unformat(m.text, m.parse_mode);
  return m.photo ? `📷 ${text || 'Foto'}` : text;
};
