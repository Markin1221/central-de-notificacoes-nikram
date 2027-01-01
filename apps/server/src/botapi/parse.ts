import type { Context } from 'hono';
import { ApiError } from '../http.ts';

const JSON_FIELDS = new Set(['reply_markup', 'payload']);

/** Merges query string, JSON body and form body into one params object (Telegram-style). */
export async function parseParams(c: Context): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = { ...c.req.query() };
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const ct = c.req.header('content-type') ?? '';
    if (ct.includes('application/json')) {
      const body = await c.req.json().catch(() => { throw new ApiError(400, "Bad Request: can't parse JSON"); });
      if (body && typeof body === 'object') Object.assign(out, body);
    } else if (ct.includes('application/x-www-form-urlencoded') || ct.includes('multipart/form-data')) {
      const form = await c.req.parseBody();
      for (const [k, v] of Object.entries(form)) if (typeof v === 'string' || k === 'photo') out[k] = v;
    }
  }
  for (const k of JSON_FIELDS) {
    const v = out[k];
    if (typeof v === 'string' && /^\s*[[{"]/.test(v)) {
      try { out[k] = JSON.parse(v); } catch { throw new ApiError(400, `Bad Request: can't parse ${k} JSON object`); }
    }
  }
  for (const k of ['message_id', 'offset', 'limit', 'timeout', 'reply_to_message_id']) {
    if (typeof out[k] === 'string' && out[k] !== '') out[k] = Number(out[k]);
  }
  if (typeof out.chat_id === 'string' && /^-?\d+$/.test(out.chat_id)) out.chat_id = Number(out.chat_id);
  if (typeof out.disable_notification === 'string') out.disable_notification = out.disable_notification === 'true';
  return out;
}
