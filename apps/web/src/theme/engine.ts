import { PRESETS, type LayoutConfig } from '@central/shared';
import { onAccentText, softOf } from './contrast.ts';

const DENSITY = { compact: '0.8', normal: '1', comfortable: '1.2' } as const;

/** Applies a layout config to the document: tokens as CSS vars, preset flags and fonts. Pure DOM, no reload. */
export function applyLayout(cfg: LayoutConfig, root: HTMLElement = document.documentElement) {
  const p = PRESETS[cfg.preset];
  for (const [k, v] of Object.entries(p.tokens)) root.style.setProperty(k, v);
  if (cfg.theme.accent) {
    root.style.setProperty('--accent', cfg.theme.accent);
    root.style.setProperty('--on-accent', onAccentText(cfg.theme.accent));
    root.style.setProperty('--accent-soft', softOf(cfg.theme.accent));
  }
  if (cfg.theme.bubbleColor) {
    root.style.setProperty('--bubble-mine', cfg.theme.bubbleColor);
    root.style.setProperty('--on-bubble-mine', onAccentText(cfg.theme.bubbleColor));
  } else {
    root.style.removeProperty('--bubble-mine');
    root.style.removeProperty('--on-bubble-mine');
  }
  root.dataset.bubble = cfg.theme.bubble;
  root.style.setProperty('--font', `${p.fonts.body}, system-ui, -apple-system, sans-serif`);
  root.style.setProperty('--font-heading', `${p.fonts.heading}, system-ui, sans-serif`);
  root.style.setProperty('--font-mono', `${p.fonts.mono ?? 'ui-monospace'}, ui-monospace, monospace`);
  root.style.setProperty('--font-scale', String(cfg.theme.fontScale));
  root.style.setProperty('--radius-scale', String(cfg.theme.radius));
  root.style.setProperty('--density', DENSITY[cfg.theme.density]);
  root.dataset.preset = cfg.preset;
  root.dataset.glow = String(p.effects.glow);
  root.dataset.depth = String(p.effects.depth);
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', p.tokens['--bg']);
  if (p.fonts.href && !document.querySelector(`link[data-preset-font="${cfg.preset}"]`)) {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = p.fonts.href;
    l.dataset.presetFont = cfg.preset;
    document.head.appendChild(l);
  }
}
