import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, type TestCtx } from './helpers.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

describe('data', () => {
  it('salva por usuário e chave; outro usuário não lê', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const b = await registerUser(t.app);
    expect((await api(t.app, 'GET', '/api/v1/data/roteiro', undefined, a)).json).toEqual({ data: null, updated_at: null });
    expect((await api(t.app, 'PUT', '/api/v1/data/roteiro', { data: { status: { b1: 'done' } } }, a)).status).toBe(204);
    const g = await api(t.app, 'GET', '/api/v1/data/roteiro', undefined, a);
    expect(g.json.data).toEqual({ status: { b1: 'done' } });
    expect(typeof g.json.updated_at).toBe('string');
    expect((await api(t.app, 'PUT', '/api/v1/data/roteiro', { data: { status: {} } }, a)).status).toBe(204);
    expect((await api(t.app, 'GET', '/api/v1/data/roteiro', undefined, a)).json.data).toEqual({ status: {} });
    expect((await api(t.app, 'GET', '/api/v1/data/roteiro', undefined, b)).json.data).toBeNull();
  });
  it('sem login → 401; chave inválida → 400; grande demais → 413', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    expect((await api(t.app, 'GET', '/api/v1/data/roteiro')).status).toBe(401);
    expect((await api(t.app, 'PUT', '/api/v1/data/Nada%20Disso', { data: {} }, a)).status).toBe(400);
    expect((await api(t.app, 'PUT', '/api/v1/data/roteiro', { data: { x: 'y'.repeat(70000) } }, a)).status).toBe(413);
    expect((await api(t.app, 'PUT', '/api/v1/data/roteiro', { data: 'texto' }, a)).status).toBe(400);
  });
  it('emite data.changed para os outros aparelhos', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const ev: any[] = [];
    t.hub.onUser(a.userId, (e) => ev.push(e));
    await api(t.app, 'PUT', '/api/v1/data/roteiro', { data: {} }, a);
    expect(ev[0]).toEqual({ kind: 'data.changed', key: 'roteiro' });
  });
});
