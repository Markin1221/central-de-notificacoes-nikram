/** Loud two-tone siren made with Web Audio (no audio file), plus vibration where the device supports it. */
let ctx: AudioContext | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  return ctx;
}

/** Browsers only allow sound after a tap; call this from any tap so the alarm can ring later. */
export function unlockAlarmSound() {
  const a = audio();
  if (a && a.state === 'suspended') void a.resume();
}

export const alarmSoundBlocked = () => audio()?.state === 'suspended';

function beep(a: AudioContext, at: number, freq: number) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = 'square';
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + 0.34);
}

export function startAlarmSound() {
  if (timer) return;
  const ring = () => {
    const a = audio();
    if (a && a.state === 'running') { const t = a.currentTime; beep(a, t, 1046); beep(a, t + 0.36, 784); beep(a, t + 0.72, 1046); }
    navigator.vibrate?.([600, 200, 600, 200, 600]);
  };
  ring();
  timer = setInterval(ring, 1600);
}

export function stopAlarmSound() {
  if (timer) clearInterval(timer);
  timer = null;
  navigator.vibrate?.(0);
}
