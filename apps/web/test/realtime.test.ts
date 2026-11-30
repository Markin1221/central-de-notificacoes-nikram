import { describe, it, expect, vi, afterEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import type { Message } from '@central/shared';
import { startRealtime } from '../src/core/realtime.ts';
import { keys } from '../src/core/queries.ts';

class FakeWS {
  static all: FakeWS[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  readyState = 0;
  constructor(public url: string) { FakeWS.all.push(this); setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 0); }
  close() { this.readyState = 3; this.onclose?.(); }
  emit(ev: unknown) { this.onmessage?.({ data: JSON.stringify(ev) }); }
}

const msg = (id: number, text = 'm' + id): Message => ({ message_id: id, date: 0, text, type: 'conversation', payload: null, priority: 'normal', reply_markup: null, from: { id: 1, is_bot: true, name: 'B' } });

afterEach(() => { FakeWS.all = []; vi.useRealTimers(); });

describe('realtime', () => {
  it('message.new entra no cache sem duplicar; deleted remove; conversations invalidado', async () => {
    const qc = new QueryClient();
    qc.setQueryData(keys.messages(7), { pages: [[msg(1)]], pageParams: [undefined] });
    const inval = vi.spyOn(qc, 'invalidateQueries');
    const rt = startRealtime(qc, { url: 'ws://x/api/v1/ws', WebSocketImpl: FakeWS as any });
    await new Promise((r) => setTimeout(r, 5));
    const ws = FakeWS.all[0];
    ws.emit({ kind: 'message.new', botId: 7, message: msg(2) });
    ws.emit({ kind: 'message.new', botId: 7, message: msg(2) });
    let data: any = qc.getQueryData(keys.messages(7));
    expect(data.pages[0].map((m: Message) => m.message_id)).toEqual([2, 1]);
    expect(inval).toHaveBeenCalledWith({ queryKey: keys.conversations });
    ws.emit({ kind: 'message.edited', botId: 7, message: msg(2, 'editada') });
    data = qc.getQueryData(keys.messages(7));
    expect(data.pages[0][0].text).toBe('editada');
    ws.emit({ kind: 'message.deleted', botId: 7, message_id: 1 });
    data = qc.getQueryData(keys.messages(7));
    expect(data.pages[0].map((m: Message) => m.message_id)).toEqual([2]);
    rt.stop();
  });

  it('queda do socket → reconecta com backoff e invalida tudo', async () => {
    vi.useFakeTimers();
    const qc = new QueryClient();
    const inval = vi.spyOn(qc, 'invalidateQueries');
    const rt = startRealtime(qc, { url: 'ws://x', WebSocketImpl: FakeWS as any, backoffMs: () => 1000 });
    await vi.advanceTimersByTimeAsync(1);
    FakeWS.all[0].close();
    expect(FakeWS.all).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1001);
    expect(FakeWS.all).toHaveLength(2);
    expect(inval).toHaveBeenCalledWith();
    rt.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(FakeWS.all).toHaveLength(2);
  });
});
