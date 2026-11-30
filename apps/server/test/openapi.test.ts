import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { createTestApp, api, type TestCtx } from './helpers.ts';

let t: TestCtx;
beforeAll(async () => { t = await createTestApp(); });
afterAll(async () => { await t.close(); });

describe('openapi', () => {
  it('expõe as rotas da Client API', async () => {
    const r = await api(t.app, 'GET', '/api/v1/openapi.json');
    expect(r.status).toBe(200);
    expect(r.json.openapi).toMatch(/^3\./);
    expect(Object.keys(r.json.paths)).toEqual(expect.arrayContaining(['/api/v1/conversations', '/api/v1/bots/{id}/messages', '/bot{token}/sendMessage']));
  });
});
