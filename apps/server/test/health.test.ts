import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { createTestApp, type TestCtx } from './helpers.ts';

let t: TestCtx;
beforeAll(async () => { t = await createTestApp(); });
afterAll(async () => { await t.close(); });

describe('health', () => {
  it('GET /health responde ok', async () => {
    const res = await t.app.request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
  it('migrações criaram a tabela bots', async () => {
    const r = await t.db.execute(sql`select to_regclass('public.bots') as t`);
    expect((r as any)[0].t).toBe('bots');
  });
});
