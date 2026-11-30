import DOMPurify from 'dompurify';
import { marked } from 'marked';

const ALLOWED_TAGS = ['b', 'strong', 'i', 'em', 'u', 's', 'del', 'code', 'pre', 'a', 'br', 'p'];

export function safeUrl(u: string | undefined | null): string | null {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === 'http:' || url.protocol === 'https:' ? u.trim() : null;
  } catch { return null; }
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let hooked = false;
function purify(html: string) {
  if (!hooked) {
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'A') {
        const href = safeUrl(node.getAttribute('href'));
        if (href) { node.setAttribute('href', href); node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }
        else node.removeAttribute('href');
      }
    });
    hooked = true;
  }
  return DOMPurify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR: ['href', 'target', 'rel'] });
}

/** Returns sanitized HTML for a message text. Never trust the bot: everything goes through DOMPurify. */
export function formatText(text: string, parseMode: 'Markdown' | 'HTML' | null | undefined): string {
  if (parseMode === 'HTML') return purify(text.replace(/\n/g, '<br>'));
  if (parseMode === 'Markdown') {
    const html = marked.parse(text, { async: false, gfm: true, breaks: true }) as string;
    return purify(html).replace(/^<p>([\s\S]*)<\/p>\s*$/, '$1');
  }
  return escape(text).replace(/\n/g, '<br>');
}
