import type { Message } from '@central/shared';
import { formatText } from './format.ts';
import { registerMessageRenderer, setDefaultRenderer } from './registry.ts';

export function TextMessage({ message }: { message: Message; botId: number }) {
  return (
    <div
      style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
      // formatText always returns sanitized HTML (DOMPurify / escaped text).
      dangerouslySetInnerHTML={{ __html: formatText(message.text, message.parse_mode) }}
    />
  );
}

setDefaultRenderer(TextMessage);
registerMessageRenderer('conversation', TextMessage);
registerMessageRenderer('notification', TextMessage);
