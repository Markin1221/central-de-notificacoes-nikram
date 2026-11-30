import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTestApp, api, type TestCtx } from './helpers.ts';

let t: TestCtx;
beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'web-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Central</title>');
  writeFileSync(join(dir, 'assets', 'x.js'), 'console.log(1)');
  writeFileSync(join(dir, 'sw.js'), 'self.x=1');
  t = await createTestApp({ WEB_DIST: dir });
});
afterAll(async () => { await t.close(); });

describe('app estático', () => {
  it('/ e rotas do SPA devolvem index.html', async () => {
    for (const p of ['/', '/c/5', '/ajustes']) {
      const r = await t.app.request(p);
      expect(r.status, p).toBe(200);
      expect(await r.text()).toContain('<title>Central</title>');
    }
  });
  it('arquivos e sw.js sem cache', async () => {
    expect(await (await t.app.request('/assets/x.js')).text()).toBe('console.log(1)');
    const sw = await t.app.request('/sw.js');
    expect(sw.headers.get('cache-control')).toBe('no-cache');
  });
  it('API continua com 404 JSON', async () => {
    const r = await api(t.app, 'GET', '/api/v1/nada');
    expect(r.status).toBe(404);
    expect(r.json.ok).toBe(false);
    expect((await t.app.request('/health')).status).toBe(200);
  });
});
