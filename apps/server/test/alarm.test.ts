import { describe, it, expect, afterEach } from 'vitest';
import { createTestApp, api, registerUser, createBot, botCall, type TestCtx } from './helpers.ts';
import { nextAlarmDelay, runAlarms } from '../src/alarm/alarm.ts';
import type { Mailer } from '../src/mail/mailer.ts';

let t: TestCtx;
afterEach(async () => { await t?.close(); });

const mails: { to: string; subject: string; text: string }[] = [];
const mailer: Mailer = { send: async (to, subject, text) => { mails.push({ to, subject, text }); } };

async function setup({ alarm = true } = {}) {
  mails.length = 0;
  t = await createTestApp({}, { mailer });
  const a = await registerUser(t.app, 'eu@x.com');
  const bot = await createBot(t.app, a);
  await api(t.app, 'POST', '/api/v1/push/subscriptions', { provider: 'webpush', endpoint: 'https://push.example/abc', keys: { p256dh: 'k', auth: 'a' } }, a);
  if (alarm) expect((await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { alarm: true }, a)).json.alarm).toBe(true);
  const deps = { db: t.db, push: [t.fakePush], clock: t.clock.now, mailer, config: t.config };
  const tick = async (ms: number) => { t.clock.advance(ms); await runAlarms(deps); };
  return { a, bot, tick };
}

describe('alarme de urgentes', () => {
  it('intervalos: 15 s por 3 min, 1 min até 30 min, 5 min até 2 h, depois para', () => {
    expect(nextAlarmDelay(0)).toBe(15_000);
    expect(nextAlarmDelay(11)).toBe(15_000);
    expect(nextAlarmDelay(12)).toBe(60_000);
    expect(nextAlarmDelay(38)).toBe(60_000);
    expect(nextAlarmDelay(39)).toBe(300_000);
    expect(nextAlarmDelay(56)).toBe(300_000);
    expect(nextAlarmDelay(57)).toBeNull();
    let total = 0;
    for (let i = 0; nextAlarmDelay(i) !== null; i++) total += nextAlarmDelay(i)!;
    expect(total).toBeGreaterThanOrEqual(2 * 3600_000);
  });

  it('urgente com alarme ligado repete o push até ler', async () => {
    const { a, bot, tick } = await setup();
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: 'servidor caiu', priority: 'high' });
    expect(t.fakePush.sent).toHaveLength(1);
    expect(t.fakePush.sent[0].n).toMatchObject({ alarm: true, urgency: 'high' });
    await tick(10_000);
    expect(t.fakePush.sent).toHaveLength(1);
    await tick(5_000);
    expect(t.fakePush.sent).toHaveLength(2);
    expect(t.fakePush.sent[1].n.alarm).toBe(true);
    expect(t.fakePush.sent[1].n.tag).not.toBe(t.fakePush.sent[0].n.tag); // each repeat makes noise
    const active = await api(t.app, 'GET', '/api/v1/alarms', undefined, a);
    expect(active.json).toEqual([expect.objectContaining({ bot: expect.objectContaining({ id: bot.botId }), message: expect.objectContaining({ message_id: r.json.result.message_id }) })]);
    await api(t.app, 'POST', `/api/v1/bots/${bot.botId}/read`, { up_to_message_id: r.json.result.message_id }, a);
    await tick(15_000);
    expect(t.fakePush.sent).toHaveLength(2);
    expect((await api(t.app, 'GET', '/api/v1/alarms', undefined, a)).json).toEqual([]);
  });

  it('sem alarme no bot, ou prioridade normal, ou bot silenciado: não repete', async () => {
    const { a, bot, tick } = await setup({ alarm: false });
    await botCall(t.app, bot.token, 'sendMessage', { text: 'x', priority: 'high' });
    await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { alarm: true }, a);
    await botCall(t.app, bot.token, 'sendMessage', { text: 'y', priority: 'normal' });
    await tick(60_000);
    expect(t.fakePush.sent).toHaveLength(2);
    await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { muted: true }, a);
    await botCall(t.app, bot.token, 'sendMessage', { text: 'z', priority: 'high' });
    await tick(60_000);
    expect(t.fakePush.sent).toHaveLength(2);
  });

  it('manda e-mail depois de 3 min sem resposta e para depois de 2 h', async () => {
    const { tick, bot } = await setup();
    await botCall(t.app, bot.token, 'sendMessage', { text: 'disco cheio', priority: 'high' });
    for (let i = 0; i < 12; i++) await tick(15_000);
    const alarmMails = () => mails.filter((m) => m.subject.includes('Urgente'));
    expect(alarmMails()).toHaveLength(1);
    expect(alarmMails()[0]).toMatchObject({ to: 'eu@x.com' });
    expect(alarmMails()[0].text).toContain('disco cheio');
    for (let i = 0; i < 300; i++) await tick(60_000);
    const sent = t.fakePush.sent.length;
    await tick(600_000);
    expect(t.fakePush.sent.length).toBe(sent);
    expect(sent).toBeLessThanOrEqual(1 + 57);
    expect(alarmMails()).toHaveLength(1);
  });

  it('apagar a mensagem para o alarme', async () => {
    const { bot, tick } = await setup();
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: 'x', priority: 'high' });
    await botCall(t.app, bot.token, 'deleteMessage', { message_id: r.json.result.message_id });
    await tick(15_000);
    expect(t.fakePush.sent).toHaveLength(1);
  });

  it('o bot mostra o campo alarm', async () => {
    const { a, bot } = await setup({ alarm: false });
    const list = await api(t.app, 'GET', '/api/v1/bots', undefined, a);
    expect(list.json.find((b: { id: number }) => b.id === bot.botId).alarm).toBe(false);
  });
});

describe('mudar prioridade depois de chegar', () => {
  it('bot sobe para alta com setMessagePriority: começa o alarme; baixar para', async () => {
    const { bot, tick } = await setup();
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: 'disco em 80%', priority: 'normal' });
    const id = r.json.result.message_id;
    expect(t.fakePush.sent).toHaveLength(1);
    const up = await botCall(t.app, bot.token, 'setMessagePriority', { message_id: id, priority: 'high' });
    expect(up.json.result).toMatchObject({ message_id: id, priority: 'high' });
    expect(up.json.result.edit_date).toBeUndefined();
    expect(t.fakePush.sent).toHaveLength(2);
    expect(t.fakePush.sent[1].n.alarm).toBe(true);
    await tick(15_000);
    expect(t.fakePush.sent).toHaveLength(3);
    await botCall(t.app, bot.token, 'setMessagePriority', { message_id: id, priority: 'normal' });
    await tick(15_000);
    expect(t.fakePush.sent).toHaveLength(3);
  });

  it('editMessageText aceita priority', async () => {
    const { bot } = await setup();
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: 'a' });
    const e = await botCall(t.app, bot.token, 'editMessageText', { message_id: r.json.result.message_id, text: 'b', priority: 'low' });
    expect(e.json.result).toMatchObject({ text: 'b', priority: 'low' });
  });

  it('eu mudo pelo app: baixar para o alarme; subir não toca (já estou vendo)', async () => {
    const { a, bot, tick } = await setup();
    const r = await botCall(t.app, bot.token, 'sendMessage', { text: 'x', priority: 'high' });
    const id = r.json.result.message_id;
    const down = await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}/messages/${id}`, { priority: 'low' }, a);
    expect(down.status).toBe(200);
    expect(down.json.priority).toBe('low');
    await tick(15_000);
    expect(t.fakePush.sent).toHaveLength(1);
    await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}/messages/${id}`, { priority: 'high' }, a);
    await tick(15_000);
    expect(t.fakePush.sent).toHaveLength(1);
    expect((await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}/messages/999999`, { priority: 'low' }, a)).status).toBe(404);
    expect((await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}/messages/${id}`, { priority: 'urgente' }, a)).status).toBe(400);
  });
});
