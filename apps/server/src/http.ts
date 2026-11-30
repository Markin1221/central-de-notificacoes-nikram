import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ZodType, ZodTypeDef } from 'zod';

export class ApiError extends Error {
  constructor(public status: number, public description: string, public parameters?: { retry_after?: number }) { super(description); }
}

export function errorBody(status: number, description: string, parameters?: { retry_after?: number }) {
  return { ok: false as const, error_code: status, description, ...(parameters ? { parameters } : {}) };
}

export function handleError(err: unknown, c: Context) {
  if (err instanceof ApiError) return c.json(errorBody(err.status, err.description, err.parameters), err.status as ContentfulStatusCode);
  console.error(err);
  return c.json(errorBody(500, 'Internal Server Error'), 500);
}

/** Parses with zod; on failure throws 400 with the first issue message. */
export function validate<T>(schema: ZodType<T, ZodTypeDef, unknown>, data: unknown, prefix = ''): T {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const i = r.error.issues[0];
  const msg = i.message === 'Required' ? `${i.path.join('.') || 'field'} is required` : i.message;
  throw new ApiError(400, prefix + msg);
}

export async function readJson(c: Context): Promise<unknown> {
  try { return await c.req.json(); } catch { return {}; }
}
