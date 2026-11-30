import { createTestApp, type TestCtx } from '../../server/test/helpers.ts';

/** Real Fase 1 server (Hono app + fresh Postgres DB) behind a cookie-keeping fetch. */
export async function startTestServer(env: Record<string, string> = {}) {
  const t: TestCtx = await createTestApp(env, { realClock: true });
  let cookie = '';
  const fetchFn = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (cookie) headers.set('cookie', cookie);
    const url = typeof input === 'string' ? input : input.toString();
    const res = await t.app.request(url.replace(/^https?:\/\/[^/]+/, ''), { ...init, headers });
    const set = res.headers.get('set-cookie');
    if (set) { const c = set.split(';')[0]; cookie = c.endsWith('=') ? '' : c; }
    return res;
  }) as typeof fetch;
  return { t, fetch: fetchFn, clearCookie: () => { cookie = ''; }, close: () => t.close() };
}
