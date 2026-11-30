export interface RateLimiter { hit(key: string): { allowed: boolean; retryAfter: number } }

/** Sliding-window limiter in memory (one process). perMinute = 0 always allows. */
export function createRateLimiter({ perMinute, clock }: { perMinute: number; clock: () => Date }): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    hit(key) {
      if (perMinute <= 0) return { allowed: true, retryAfter: 0 };
      const now = clock().getTime();
      const list = (hits.get(key) ?? []).filter((t) => t > now - 60_000);
      if (list.length >= perMinute) {
        hits.set(key, list);
        return { allowed: false, retryAfter: Math.max(1, Math.ceil((list[0] + 60_000 - now) / 1000)) };
      }
      list.push(now);
      hits.set(key, list);
      return { allowed: true, retryAfter: 0 };
    },
  };
}
