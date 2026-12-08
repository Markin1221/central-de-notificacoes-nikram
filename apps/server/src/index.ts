import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { connectDb } from './db/client.ts';
import { Hub } from './realtime/hub.ts';
import { ensureVapidKeys, vapidSubject } from './push/vapid.ts';
import { ensureEnvAdmins } from './admin/bootstrap.ts';
import { createWebPushProvider } from './push/webpush.ts';
import { startWebhookWorker } from './updates/webhook-worker.ts';
import { startRetentionJob } from './limits/quotas.ts';
import { createSmtpMailer } from './mail/mailer.ts';
import { fcmFromEnv } from './push/fcm.ts';

const config = loadConfig();
const { db } = await connectDb(config.DATABASE_URL);
const hub = new Hub();
const vapid = await ensureVapidKeys(db, config);
await ensureEnvAdmins(db, config);
const app = createApp({ db, config, hub, push: [createWebPushProvider(vapid, vapidSubject(config)), ...[fcmFromEnv(config)].filter((p) => p !== null)], mailer: config.SMTP_URL ? createSmtpMailer(config.SMTP_URL, config.MAIL_FROM) : undefined });
startWebhookWorker({ db, config, clock: () => new Date(), fetch });

const server = serve({ fetch: app.fetch, port: config.PORT }, (i) => console.log(`central ouvindo na porta ${i.port}`));
app.injectWebSocket(server);
startRetentionJob(db, config.RETENTION_DAYS);
