import { and, asc, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import { messagePreview } from '@central/shared';
import type { Deps } from '../app.ts';
import type { Bot } from '../bots/tokens.ts';
import { bots, messages, users } from '../db/schema.ts';
import { sendToOwner } from '../push/dispatch.ts';
import { toApiMessage } from '../messages/service.ts';
import { startDueWorker } from '../realtime/due-worker.ts';

/**
 * Repeat schedule after the first push: every 15 s for 3 min, every minute until ~30 min,
 * every 5 min until ~2 h, then stop. `count` = repeats already sent.
 */
export function nextAlarmDelay(count: number): number | null {
  if (count < 12) return 15_000;
  if (count < 39) return 60_000;
  if (count < 57) return 300_000;
  return null;
}

/** Repeats after which an e-mail is sent too (≈ 3 min without an answer). */
const EMAIL_AT = 12;

export const isAlarm = (bot: Pick<Bot, 'alarm' | 'muted'>, priority: string, disableNotification?: boolean) =>
  bot.alarm && !bot.muted && priority === 'high' && !disableNotification;

type AlarmDeps = Pick<Deps, 'db' | 'push' | 'clock' | 'mailer' | 'config'>;

/** Sends every due repeat. Safe to call often; each message is handled once per due time. */
export async function runAlarms(deps: AlarmDeps) {
  const { db, clock } = deps;
  const now = clock();
  const due = await db.select({ m: messages, b: bots, email: users.email })
    .from(messages).innerJoin(bots, eq(bots.id, messages.botId)).innerJoin(users, eq(users.id, bots.ownerId))
    .where(and(ringing(), lte(messages.alarmNextAt, now)))
    .orderBy(asc(messages.alarmNextAt)).limit(100);
  for (const { m, b, email } of due) {
    const count = m.alarmCount + 1;
    const delay = nextAlarmDelay(count);
    // Claim the row first so a second worker (or a slow push) never double-sends.
    const claimed = await db.update(messages)
      .set({ alarmCount: count, alarmNextAt: delay === null || b.muted || !b.alarm ? null : new Date(now.getTime() + delay) })
      .where(and(eq(messages.id, m.id), eq(messages.alarmCount, m.alarmCount))).returning({ id: messages.id });
    if (!claimed.length || b.muted || !b.alarm) continue;
    const text = messagePreview(toApiMessage(m, b));
    // Android already rings continuously from the first push, so repeats go to web push (iPhone, browsers).
    await sendToOwner(deps, b.ownerId, {
      title: `🚨 URGENTE · ${b.name}`,
      body: `${text.slice(0, 120)}${text.length > 120 ? '…' : ''} — toque para parar`,
      urgency: 'high', silent: false, alarm: true, tag: `alarm-${m.id}-${count}`,
      data: { botId: b.id, messageId: m.id },
    }, 'webpush');
    if (count === EMAIL_AT && deps.mailer) {
      await deps.mailer.send(email, `🚨 Urgente sem resposta: ${b.name}`,
        `O bot "${b.name}" mandou um alerta urgente há 3 minutos e ninguém abriu ainda:\n\n${text}\n\nAbra a conversa para parar o alarme: ${deps.config.PUBLIC_URL}/c/${b.id}\n`).catch((e) => console.error('alarm mail', (e as Error).message));
    }
  }
}

/** Alarms still ringing for a user (shown full-screen when the app opens). */
export async function activeAlarms(db: Deps['db'], userId: number) {
  const rows = await db.select({ m: messages, b: bots }).from(messages).innerJoin(bots, eq(bots.id, messages.botId))
    .where(and(eq(bots.ownerId, userId), ringing()))
    .orderBy(asc(messages.id)).limit(20);
  return rows.map(({ m, b }) => ({ bot: { id: b.id, name: b.name, avatar: b.avatar }, message: toApiMessage(m, b) }));
}

const ringing = () => and(isNotNull(messages.alarmNextAt), isNull(messages.readAt), isNull(messages.deletedAt));

export const nextAlarmDue = async ({ db }: Pick<Deps, 'db'>): Promise<Date | null> =>
  (await db.select({ at: messages.alarmNextAt }).from(messages).where(ringing()).orderBy(asc(messages.alarmNextAt)).limit(1))[0]?.at ?? null;

export const startAlarmWorker = (deps: AlarmDeps & Pick<Deps, 'hub'>) => startDueWorker(deps.hub, 'alarms', () => runAlarms(deps), () => nextAlarmDue(deps));
