import type { ClientEvent, Update } from '@central/shared';

type Fn<T> = (v: T) => void;

export class Hub {
  private users = new Map<number, Set<Fn<ClientEvent>>>();
  private bots = new Map<number, Set<Fn<Update>>>();
  private waiters = new Map<number, Set<() => void>>();

  private work = new Set<() => void>();

  /** Background workers sleep until something is due; this tells them to look again. */
  onWork(fn: () => void) { this.work.add(fn); return () => { this.work.delete(fn); }; }
  wakeWorkers() { this.work.forEach((f) => f()); }

  private add<T>(m: Map<number, Set<T>>, id: number, fn: T) {
    let s = m.get(id);
    if (!s) m.set(id, (s = new Set()));
    s.add(fn);
    return () => { s!.delete(fn); if (!s!.size) m.delete(id); };
  }

  onUser(userId: number, fn: Fn<ClientEvent>) { return this.add(this.users, userId, fn); }
  onBot(botId: number, fn: Fn<Update>) { return this.add(this.bots, botId, fn); }
  hasBotListener(botId: number) { return (this.bots.get(botId)?.size ?? 0) > 0; }

  toUser(userId: number, ev: ClientEvent) { this.users.get(userId)?.forEach((f) => f(ev)); }
  /** Returns true when at least one bot socket received it. */
  toBot(botId: number, u: Update) {
    const s = this.bots.get(botId);
    s?.forEach((f) => f(u));
    return (s?.size ?? 0) > 0;
  }

  wakeBot(botId: number) {
    const s = this.waiters.get(botId);
    if (!s) return;
    this.waiters.delete(botId);
    s.forEach((f) => f());
  }

  waitBot(botId: number, ms: number): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => { if (done) return; done = true; clearTimeout(timer); unsub(); resolve(); };
      const unsub = this.add(this.waiters, botId, finish);
      const timer = setTimeout(finish, ms);
    });
  }
}
