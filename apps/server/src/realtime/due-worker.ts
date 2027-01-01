import type { Hub } from './hub.ts';

const MAX_TIMEOUT = 2 ** 31 - 1;
const RETRY_MS = 60_000;

/**
 * Runs `tick`, then sleeps until `nextDue` or until someone calls `hub.wakeWorkers()`.
 * No fixed polling: a query every few seconds would keep a serverless database (Neon) awake
 * all month and burn its free hours.
 */
export function startDueWorker(hub: Hub, name: string, tick: () => Promise<unknown>, nextDue: () => Promise<Date | null>, minMs = 1000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let again = false;
  let stopped = false;
  const run = async () => {
    if (running) { again = true; return; }
    running = true;
    clearTimeout(timer);
    let wait: number | null = RETRY_MS;
    try {
      await tick();
      const due = await nextDue();
      wait = due ? Math.min(Math.max(due.getTime() - Date.now(), minMs), MAX_TIMEOUT) : null;
    } catch (e) { console.error(name, (e as Error).message); }
    running = false;
    if (stopped) return;
    if (again) { again = false; wait = 0; }
    if (wait !== null) timer = setTimeout(run, wait);
  };
  const off = hub.onWork(run);
  void run();
  return () => { stopped = true; clearTimeout(timer); off(); };
}
