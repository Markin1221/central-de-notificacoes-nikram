import { describe, it, expect } from 'vitest';
import { createTestApp, api, registerUser, type TestCtx } from './helpers.ts';
import { createFcmProvider, fcmFromEnv, type FcmMessage } from '../src/push/fcm.ts';
import { pushSubscriptions } from '../src/db/schema.ts';
import { loadConfig } from '../src/config.ts';

describe('FCM', () => {
  it('monta a mensagem com canal, prioridade e dados', async () => {
    const sent: FcmMessage[] = [];
    const p = createFcmProvider(async (m) => { sent.push(m); });
    const sub = { id: 1, userId: 1, provider: 'fcm' as const, endpoint: 'fcm:TOKEN', keys: null, token: 'TOKEN', createdAt: new Date() };
    expect(await p.send(sub, { title: 'Deploy bot', body: 'oi', urgency: 'normal', data: { botId: 3, messageId: 9 }, silent: false })).toBe('ok');
    expect(sent[0]).toEqual({ token: 'TOKEN', notification: { title: 'Deploy bot', body: 'oi' }, data: { botId: '3', messageId: '9' }, android: { priority: 'normal', notification: { channelId: 'mensagens', tag: 'bot-3' } } });
    await p.send(sub, { title: 'x', body: 'y', urgency: 'high', data: { botId: 3, messageId: 10 }, silent: false });
    expect(sent[1].android.priority).toBe('high');
  });

  it('token desinstalado → gone e assinatura apagada', async () => {
    const p = createFcmProvider(async () => { throw Object.assign(new Error('x'), { code: 'messaging/registration-token-not-registered' }); });
    const t: TestCtx = await createTestApp();
    try {
      const a = await registerUser(t.app);
      await api(t.app, 'POST', '/api/v1/push/subscriptions', { provider: 'fcm', token: 'TOKEN' }, a);
      const sub = (await t.db.select().from(pushSubscriptions))[0];
      expect(sub.token).toBe('TOKEN');
      expect(await p.send(sub, { title: 'x', body: 'y', urgency: 'normal', data: { botId: 1, messageId: 1 }, silent: false })).toBe('gone');
    } finally { await t.close(); }
  });

  it('sem FCM_SERVICE_ACCOUNT não cria provedor', () => {
    expect(fcmFromEnv(loadConfig({ DATABASE_URL: 'x' }))).toBeNull();
  });
});
