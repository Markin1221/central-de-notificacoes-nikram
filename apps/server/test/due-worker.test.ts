import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hub } from '../src/realtime/hub.ts';
import { startDueWorker } from '../src/realtime/due-worker.ts';
import { nextAlarmDue } from '../src/alarm/alarm.ts';
import { createTestApp, registerUser, createBot, botCall, api } from './helpers.ts';

afterEach(() => vi.useRealTimers());

describe('worker que dorme', () => {
  it('sem nada pendente não consulta mais; acorda quando avisam e na hora marcada', async () => {
    vi.useFakeTimers();
    const hub = new Hub();
    let due: Date | null = null;
    const tick = vi.fn(async () => {});
    const stop = startDueWorker(hub, 'x', tick, async () => due);
    await vi.advanceTimersByTimeAsync(3600_000);
    expect(tick).toHaveBeenCalledTimes(1);
    due = new Date(Date.now() + 15_000);
    hub.wakeWorkers();
    await vi.advanceTimersByTimeAsync(14_000);
    expect(tick).toHaveBeenCalledTimes(2);
    due = null;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(tick).toHaveBeenCalledTimes(3);
    stop();
    hub.wakeWorkers();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it('aviso durante a execução roda de novo; erro tenta em 1 min', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const hub = new Hub();
    const tick = vi.fn(async () => { if (tick.mock.calls.length === 1) { hub.wakeWorkers(); } if (tick.mock.calls.length === 2) throw new Error('db'); });
    const stop = startDueWorker(hub, 'x', tick, async () => null);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tick).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tick).toHaveBeenCalledTimes(3);
    stop();
  });

  it('mensagem urgente acorda o worker e marca a hora do próximo toque', async () => {
    const t = await createTestApp();
    try {
      const a = await registerUser(t.app);
      const bot = await createBot(t.app, a);
      await api(t.app, 'PATCH', `/api/v1/bots/${bot.botId}`, { alarm: true }, a);
      const wake = vi.fn();
      t.hub.onWork(wake);
      await botCall(t.app, bot.token, 'sendMessage', { text: 'x' });
      expect(wake).not.toHaveBeenCalled();
      expect(await nextAlarmDue(t)).toBeNull();
      await botCall(t.app, bot.token, 'sendMessage', { text: 'x', priority: 'high' });
      expect(wake).toHaveBeenCalledTimes(1);
      expect((await nextAlarmDue(t))!.getTime()).toBe(t.clock.t + 15_000);
    } finally { await t.close(); }
  });
});
