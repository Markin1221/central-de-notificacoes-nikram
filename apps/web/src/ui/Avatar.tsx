import { useState } from 'react';
import type React from 'react';

/**
 * Every bot gets its own colour and glyph, guessed from its name, so you know who is
 * talking before reading. Names that match nothing get a stable colour and initials.
 */
const G = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.1, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const RULES: [RegExp, string, React.ReactNode][] = [
  [/deploy|build|release|publica|\bci\b/, '#FF9F68', <><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09"/><path d="M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05"/></>],
  [/preco|promo|oferta|cupom/, '#F7C948', <><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></>],
  [/loja|pix|venda|pedido|pagamento|shop/, '#5FD6A0', <><path d="M16 10a4 4 0 0 1-8 0"/><path d="M3.103 6.034h17.794"/><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"/></>],
  [/servidor|server|\bcpu\b|\bvps\b|host/, '#7CB3FF', <><rect width="20" height="8" x="2" y="2" rx="2" ry="2"/><rect width="20" height="8" x="2" y="14" rx="2" ry="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/></>],
  [/backup|banco|dados|database|\bdb\b/, '#B9A2FF', <><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/></>],
  [/mail/, '#FF8FA3', <><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/></>],
  [/jogo|game|roblox|minecraft/, '#FF86C8', <><line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59l-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258q-.01-.075-.017-.151A4 4 0 0 0 17.32 5"/></>],
  [/casa|home|alexa/, '#7FDCE8', <><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></>],
  [/agenda|lembrete|cron|tarefa/, '#C9D66B', <><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></>],
  [/monitor|status|uptime|alerta|saude/, '#FF7F73', <><path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/></>],
  [/discord|chat|whats|telegram|mensag/, '#9AA5FF', <><path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/></>],
  [/\bbot\b/, '#8FD3C1', <><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></>],
];
const COLORS = RULES.map((r) => r[1]);

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';

export function botIdentity(name: string): { color: string; glyph?: React.ReactNode } {
  const n = plain(name);
  const rule = RULES.find(([re]) => re.test(n));
  if (rule) return { color: rule[1], glyph: rule[2] };
  let h = 0;
  for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { color: COLORS[h % COLORS.length] };
}

/** `src` is the picture, when there is one; if it fails to load, the glyph shows. `person` skips the glyph: people keep their initials. */
export function Avatar({ name, src, size = 44, person = false }: { name: string; src?: string | null; size?: number; person?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  const { color, glyph } = botIdentity(name);
  return (
    <div aria-hidden="true" className="avatar" style={{ width: size, height: size, borderRadius: person ? '50%' : size * 0.32, background: color, fontSize: size * 0.36 }}>
      {src?.startsWith('/api/v1/images/') && broken !== src ? <img src={src} alt="" onError={() => setBroken(src)} /> : glyph && !person ? <svg {...G} width={size * 0.54} height={size * 0.54}>{glyph}</svg> : initials(name)}
    </div>
  );
}
