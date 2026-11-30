import type { ComponentType } from 'react';
import type { Message } from '@central/shared';

export type MessageRenderer = ComponentType<{ message: Message; botId: number }>;

const renderers = new Map<string, MessageRenderer>();
let fallback: MessageRenderer | null = null;

/** Plugins call this to render a custom `type` (the bot sends `type` + `payload`). */
export function registerMessageRenderer(type: string, C: MessageRenderer) { renderers.set(type, C); }
export function setDefaultRenderer(C: MessageRenderer) { fallback = C; }

let disabled = new Set<string>();
/** Types turned off by the user (Aparência › Plugins) fall back to the default renderer. */
export function setDisabledRenderers(types: string[]) { disabled = new Set(types); }
export const listRendererTypes = () => [...renderers.keys()].filter((t) => t !== 'conversation' && t !== 'notification');

export function getRenderer(type: string): MessageRenderer {
  const r = (disabled.has(type) ? null : renderers.get(type)) ?? fallback;
  if (!r) throw new Error('Renderizador padrão não registrado (importe plugins/builtin)');
  return r;
}

/** Only `conversation` messages accept a direct reply; notifications are read-only (buttons still work). */
export const allowsReply = (m: Message) => m.type !== 'notification';
