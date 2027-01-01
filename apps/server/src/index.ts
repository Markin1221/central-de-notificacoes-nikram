import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { connectDb } from './db/client.ts';
import { Hub } from './realtime/hub.ts';
import { ensureVapidKeys, vapidSubject } from './push/vapid.ts';
import { ensureEnvAdmins } from './admin/bootstrap.ts';
import { createWebPushProvider } from './push/webpush.ts';
import { startWebhookWorker } from './updates/webhook-worker.ts';
import { isAwakeTime } from './awake.ts';
import { startAlarmWorker } from './alarm/alarm.ts';
import { startRetentionJob } from './limits/quotas.ts';
import { createSmtpMailer } from './mail/mailer.ts';
import { fcmFromEnv } from './push/fcm.ts';

const config = loadConfig();
const { db } = await connectDb(config.DATABASE_URL);
const hub = new Hub();
const vapid = await ensureVapidKeys(db, config);
await ensureEnvAdmins(db, config);
const pushProviders = [createWebPushProvider(vapid, vapidSubject(config)), ...[fcmFromEnv(config)].filter((p) => p !== null)];
const mailer = config.SMTP_URL ? createSmtpMailer(config.SMTP_URL, config.MAIL_FROM) : undefined;
const app = createApp({ db, config, hub, push: pushProviders, mailer });
startWebhookWorker({ db, config, hub, clock: () => new Date(), fetch });
startAlarmWorker({ db, config, hub, clock: () => new Date(), push: pushProviders, mailer });

const server = serve({ fetch: app.fetch, port: config.PORT }, (i) => console.log(`central ouvindo na porta ${i.port}`));
app.injectWebSocket(server);
startRetentionJob(db, config.RETENTION_DAYS);

// Render's free plan stops the service after 15 min without requests and shares 750 h/month between all services,
// so it is kept awake only from 12:00 to 17:00 (São Paulo). Something external has to wake it at 12:00.
const renderUrl = process.env.RENDER_EXTERNAL_URL;
if (renderUrl) setInterval(() => {
  if (!isAwakeTime(new Date())) return;
  fetch(`${renderUrl}/health`).catch((e) => console.error('keep-alive', (e as Error).message));
}, 10 * 60_000);
