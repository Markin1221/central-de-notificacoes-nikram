import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, type TestCtx } from './helpers.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

describe('layout', () => {
  it('conta e aparelho separados; outro usuário não lê', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const b = await registerUser(t.app);
    expect((await api(t.app, 'PUT', '/api/v1/layout', { scope: 'account', config: { preset: 'B' } }, a)).status).toBe(204);
    expect((await api(t.app, 'PUT', '/api/v1/layout', { scope: 'device', device_id: 'cel', config: { preset: 'C', theme: { fontScale: 9 } } }, a)).status).toBe(204);
    const g = await api(t.app, 'GET', '/api/v1/layout?device=cel', undefined, a);
    expect(g.json.account.preset).toBe('B');
    expect(g.json.device.preset).toBe('C');
    expect(g.json.device.theme.fontScale).toBe(1.3);
    expect((await api(t.app, 'GET', '/api/v1/layout?device=pc', undefined, a)).json.device).toBeNull();
    expect((await api(t.app, 'GET', '/api/v1/layout', undefined, b)).json).toEqual({ account: null, device: null });
    expect((await api(t.app, 'DELETE', '/api/v1/layout?scope=device&device=cel', undefined, a)).status).toBe(204);
    expect((await api(t.app, 'GET', '/api/v1/layout?device=cel', undefined, a)).json.device).toBeNull();
  });
  it('config gigante → 413; device sem id → 400', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    expect((await api(t.app, 'PUT', '/api/v1/layout', { scope: 'account', config: { preset: 'A', x: 'y'.repeat(20000) } }, a)).status).toBe(413);
    expect((await api(t.app, 'PUT', '/api/v1/layout', { scope: 'device', config: {} }, a)).status).toBe(400);
  });
  it('emite layout.changed', async () => {
    t = await createTestApp();
    const a = await registerUser(t.app);
    const ev: any[] = [];
    t.hub.onUser(a.userId, (e) => ev.push(e));
    await api(t.app, 'PUT', '/api/v1/layout', { scope: 'device', device_id: 'cel', config: {} }, a);
    expect(ev[0]).toEqual({ kind: 'layout.changed', scope: 'device', device_id: 'cel' });
  });
});
