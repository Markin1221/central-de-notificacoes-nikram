import { Hono } from 'hono';
import { createNodeWebSocket } from '@hono/node-ws';
import { mountWs } from './realtime/ws.ts';
import { compress } from 'hono/compress';
import { cors } from 'hono/cors';
import type { Config } from './config.ts';
import type { Db } from './db/client.ts';
import type { Hub } from './realtime/hub.ts';
import type { PushProvider } from './push/provider.ts';
import { handleError, errorBody } from './http.ts';
import { authRoutes } from './auth/routes.ts';
import { botRoutes } from './bots/routes.ts';
import { botApiRoutes } from './botapi/routes.ts';
import { messageRoutes } from './messages/routes.ts';
import { pushRoutes } from './push/routes.ts';
import { createRateLimiter, type RateLimiter } from './limits/ratelimit.ts';
import { openApiDocument } from './openapi.ts';
import { swaggerUI } from '@hono/swagger-ui';
import { mountStatic } from './static.ts';
import type { Mailer } from './mail/mailer.ts';
import { mailRoutes } from './mail/routes.ts';
import { layoutRoutes } from './layout/routes.ts';
import { dataRoutes } from './data/routes.ts';
import { imageRoutes } from './images/routes.ts';
import { adminRoutes } from './admin/routes.ts';

export interface Deps {
  db: Db;
  config: Config;
  push: PushProvider[];
  hub: Hub;
  clock: () => Date;
  limits: { bot: RateLimiter; user: RateLimiter };
  mailer?: Mailer;
}

export type AppEnv = { Variables: { deps: Deps } };

export function createApp(input: Omit<Deps, 'clock' | 'limits'> & { clock?: () => Date }) {
  const clock = input.clock ?? (() => new Date());
  const deps: Deps = {
    ...input, clock,
    limits: { bot: createRateLimiter({ perMinute: input.config.BOT_RATE_PER_MIN, clock }), user: createRateLimiter({ perMinute: input.config.USER_RATE_PER_MIN, clock }) },
  };
  const app = new Hono<AppEnv>();
  app.onError(handleError);
  app.notFound((c) => c.json(errorBody(404, 'Not Found'), 404));
  app.use('*', async (c, next) => { c.set('deps', deps); await next(); });
  app.use('/api/*', compress());
  const origins = deps.config.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  if (origins.length) app.use('/api/*', cors({ origin: origins, credentials: true }));

  app.get('/health', (c) => c.json({ ok: true }));
  app.get('/docs', swaggerUI({ url: '/api/v1/openapi.json', persistAuthorization: true }));
  const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });
  mountWs(app, upgradeWebSocket);

  const api = new Hono<AppEnv>();
  api.get('/openapi.json', (c) => c.json(openApiDocument(deps.config.MAX_TEXT_LENGTH || 4096) as object));
  api.route('/', authRoutes as any);
  api.route('/', botRoutes as any);
  api.route('/', messageRoutes as any);
  api.route('/', pushRoutes as any);
  api.route('/', mailRoutes as any);
  api.route('/', layoutRoutes as any);
  api.route('/', dataRoutes as any);
  api.route('/', imageRoutes as any);
  api.route('/', adminRoutes as any);
  app.route('/api/v1', api);
  app.route('/', botApiRoutes);
  mountStatic(app, deps.config.WEB_DIST);
  return Object.assign(app, { injectWebSocket });
}
