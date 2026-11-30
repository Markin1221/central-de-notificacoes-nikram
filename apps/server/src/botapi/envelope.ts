import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ZodTypeAny, z } from 'zod';
import { ApiError, errorBody } from '../http.ts';

export const ok = (c: Context, result: unknown) => c.json({ ok: true, result });
export const fail = (c: Context, code: number, description: string, parameters?: { retry_after?: number }) =>
  c.json(errorBody(code, description, parameters), code as ContentfulStatusCode);

/** Validates Bot API params; errors become "Bad Request: <msg>". */
export function botValidate<S extends ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const i = r.error.issues[0];
  if (i.path[0] === 'reply_markup') throw new ApiError(400, 'Bad Request: invalid reply_markup');
  const msg = i.message === 'Required' ? `${String(i.path[0] ?? 'parameter')} is required` : i.message;
  throw new ApiError(400, 'Bad Request: ' + msg);
}
