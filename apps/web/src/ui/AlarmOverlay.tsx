import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { messagePreview } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { keys } from '../core/queries.ts';
import { alarmSoundBlocked, startAlarmSound, stopAlarmSound, unlockAlarmSound } from './alarmSound.ts';

export const alarmsKey = ['alarms'] as const;

/** Full-screen alarm for urgent messages of bots with "Alarme" on. Stops when the user answers. */
export function AlarmOverlay() {
  const api = useApi();
  const qc = useQueryClient();
  const nav = useNavigate();
  // New alarms arrive by websocket; asking in a loop kept the server and the database awake.
  const q = useQuery({ queryKey: alarmsKey, queryFn: () => api.alarms(), refetchInterval: (q) => (q.state.data?.length ? 15_000 : false), refetchOnWindowFocus: true });
  const alarms = q.data ?? [];
  const [blocked, setBlocked] = useState(false);
  const on = alarms.length > 0;

  useEffect(() => {
    const unlock = () => unlockAlarmSound();
    window.addEventListener('pointerdown', unlock, { capture: true });
    return () => window.removeEventListener('pointerdown', unlock, { capture: true });
  }, []);

  useEffect(() => {
    if (!on) { stopAlarmSound(); return; }
    startAlarmSound();
    setBlocked(alarmSoundBlocked());
    return () => stopAlarmSound();
  }, [on]);

  if (!on) return null;

  async function answer(open?: number) {
    stopAlarmSound();
    const last = new Map<number, number>();
    for (const a of alarms) last.set(a.bot.id, Math.max(last.get(a.bot.id) ?? 0, a.message.message_id));
    await Promise.all([...last].map(([botId, id]) => api.read(botId, id).catch(() => {})));
    qc.setQueryData(alarmsKey, []);
    void qc.invalidateQueries({ queryKey: keys.conversations });
    if (open) nav(`/c/${open}`);
  }

  const first = alarms[0];
  return (
    <div className="alarm" role="alertdialog" aria-modal="true" aria-labelledby="alarm-title" aria-describedby="alarm-text">
      <div className="alarm-pulse" aria-hidden="true" />
      <div className="alarm-body">
        <span className="alarm-bell" aria-hidden="true">🚨</span>
        <h2 id="alarm-title">Urgente · {first.bot.name}</h2>
        <p id="alarm-text">{messagePreview(first.message)}</p>
        {alarms.length > 1 && <span className="alarm-more">+{alarms.length - 1} {alarms.length === 2 ? 'outro alerta' : 'outros alertas'}</span>}
        {blocked && <button type="button" className="alarm-sound" onClick={() => { unlockAlarmSound(); setBlocked(false); }}>Tocar o som do alarme</button>}
      </div>
      <div className="alarm-actions">
        <button type="button" className="alarm-primary" onClick={() => answer(first.bot.id)}>Abrir conversa</button>
        <button type="button" className="alarm-secondary" onClick={() => answer()}>Vi, parar alarme</button>
      </div>
    </div>
  );
}
