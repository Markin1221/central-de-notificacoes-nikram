import postgres from 'postgres';
import { randomBytes } from 'node:crypto';
import { createApp } from '../src/app.ts';
import { loadConfig, type Config } from '../src/config.ts';
import { connectDb, type Db } from '../src/db/client.ts';
import { Hub } from '../src/realtime/hub.ts';
import type { PushNotification, PushProvider, PushResult, PushSubscriptionRow } from '../src/push/provider.ts';

const BASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:5432/postgres';

export async function startDb(): Promise<{ url: string; stop: () => Promise<void> }> {
  const name = 't_' + randomBytes(6).toString('hex');
  const admin = postgres(BASE_URL, { max: 1, onnotice: () => {} });
  await admin.unsafe(`create database ${name}`);
  const u = new URL(BASE_URL);
  u.pathname = '/' + name;
  return {
    url: u.toString(),
    stop: async () => { await admin.unsafe(`drop database if exists ${name} with (force)`); await admin.end(); },
  };
}

export class FakePush implements PushProvider {
  name = 'webpush' as const;
  sent: { sub: PushSubscriptionRow; n: PushNotification }[] = [];
  reply: PushResult = 'ok';
  async send(sub: PushSubscriptionRow, n: PushNotification) { this.sent.push({ sub, n }); return this.reply; }
}

export class FakeClock {
  t = new Date('2026-11-29T12:00:00Z').getTime();
  now = () => new Date(this.t);
  advance(ms: number) { this.t += ms; }
}

export interface TestCtx {
  app: ReturnType<typeof createApp>;
  db: Db;
  hub: Hub;
  fakePush: FakePush;
  clock: FakeClock;
  config: Config;
  dbUrl: string;
  close: () => Promise<void>;
}

export async function createTestApp(env: Record<string, string> = {}, opts: { realClock?: boolean; dbUrl?: string; mailer?: import('../src/mail/mailer.ts').Mailer } = {}): Promise<TestCtx> {
  const owned = opts.dbUrl ? null : await startDb();
  const dbUrl = opts.dbUrl ?? owned!.url;
  const config = loadConfig({ NODE_ENV: 'test', DATABASE_URL: dbUrl, ...env });
  const { db, close } = await connectDb(dbUrl);
  const hub = new Hub();
  const fakePush = new FakePush();
  const clock = new FakeClock();
  const app = createApp({ db, config, hub, push: [fakePush], clock: opts.realClock ? undefined : clock.now, mailer: opts.mailer });
  return { app, db, hub, fakePush, clock, config, dbUrl, close: async () => { await close(); await owned?.stop(); } };
}

type App = TestCtx['app'];

export async function api(app: App, method: string, path: string, body?: unknown, auth?: { cookie?: string; bearer?: string }) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (auth?.cookie) headers.cookie = auth.cookie;
  if (auth?.bearer) headers.authorization = `Bearer ${auth.bearer}`;
  const res = await app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json, headers: res.headers };
}

let n = 0;
export async function registerUser(app: App, email = `u${Date.now()}_${n++}@x.com`) {
  const r = await api(app, 'POST', '/api/v1/auth/register', { email, password: 'senha-forte-1', name: 'Teste' });
  if (r.status !== 201) throw new Error('register failed ' + r.status + JSON.stringify(r.json));
  const cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
  const t = await api(app, 'POST', '/api/v1/auth/token', { email, password: 'senha-forte-1' });
  return { cookie, bearer: t.json.token as string, userId: r.json.user.id as number, email };
}

export async function createBot(app: App, auth: { cookie: string }, name = 'Deploy bot') {
  const r = await api(app, 'POST', '/api/v1/bots', { name }, auth);
  if (r.status !== 201) throw new Error('bot failed ' + r.status + JSON.stringify(r.json));
  return { botId: r.json.bot.id as number, token: r.json.token as string };
}

export async function botCall(app: App, token: string, method: string, params?: Record<string, unknown>) {
  return api(app, 'POST', `/bot${token}/${method}`, params ?? {});
}
