import type { Hono } from 'hono';
import type { UpgradeWebSocket } from 'hono/ws';
import { getCookie } from 'hono/cookie';
import { asc, eq } from 'drizzle-orm';
import type { AppEnv } from '../app.ts';
import type { ClientEvent, Update } from '@central/shared';
import { COOKIE_NAME, findSessionUser } from '../auth/sessions.ts';
import { sessionIdFrom } from '../auth/middleware.ts';
import { resolveBot } from '../bots/tokens.ts';
import { bots, updates } from '../db/schema.ts';
import { toUpdate } from '../updates/queue.ts';

export function mountWs(app: Hono<AppEnv>, upgrade: UpgradeWebSocket) {
  app.get('/api/v1/ws', upgrade(async (c) => {
    const { db, clock, hub } = c.get('deps');
    const sid = sessionIdFrom(getCookie(c, COOKIE_NAME), c.req.header('authorization'), c.req.query('token'));
    const user = sid ? await findSessionUser(db, sid, clock()) : null;
    let off: (() => void) | undefined;
    return {
      onOpen: (_e, ws) => {
        if (!user) return ws.close(4401, 'Unauthorized');
        off = hub.onUser(user.id, (ev: ClientEvent) => ws.send(JSON.stringify(ev)));
      },
      onClose: () => off?.(),
    };
  }));

  app.get('/:seg/ws', async (c, next) => {
    if (!(c.req.param('seg') ?? '').startsWith('bot')) return next();
    return upgrade(async (c) => {
      const { db, hub } = c.get('deps');
      const bot = await resolveBot(db, (c.req.param('seg') ?? '').slice(3));
      let off: (() => void) | undefined;
      return {
        onOpen: async (_e, ws) => {
          if (!bot) return ws.close(4401, 'Unauthorized');
          if (bot.deliveryMode === 'webhook') return ws.close(4409, 'Webhook is active');
          await db.update(bots).set({ deliveryMode: 'ws' }).where(eq(bots.id, bot.id));
          off = hub.onBot(bot.id, (u: Update) => ws.send(JSON.stringify(u)));
          const pending = await db.select().from(updates).where(eq(updates.botId, bot.id)).orderBy(asc(updates.id));
          for (const row of pending) { ws.send(JSON.stringify(toUpdate(row))); await db.delete(updates).where(eq(updates.id, row.id)); }
        },
        onClose: () => off?.(),
      };
    })(c, next);
  });
}
