export type PresetId = 'A' | 'B' | 'C';
export type BubbleStyle = 'flat' | 'shape' | 'pill' | 'outline';
export const BUBBLE_STYLES: BubbleStyle[] = ['flat', 'shape', 'pill', 'outline'];
export type HomeSection = 'pending' | 'conversations' | 'stats';
export const HOME_SECTIONS: HomeSection[] = ['pending', 'conversations', 'stats'];

export interface LayoutConfig {
  version: 1;
  preset: PresetId;
  theme: { accent?: string; fontScale: number; radius: number; density: 'compact' | 'normal' | 'comfortable'; bubble: BubbleStyle; bubbleColor?: string };
  nav: 'bottom' | 'rail' | 'auto';
  home: { sections: HomeSection[]; hidden: HomeSection[] };
  plugins: { disabled: string[] };
}

export interface Preset {
  name: string;
  tokens: Record<string, string>;
  fonts: { heading: string; body: string; mono?: string; href: string };
  effects: { glow: boolean; depth: boolean };
  defaultNav: 'bottom' | 'rail';
  defaultSections: HomeSection[];
}

const font = (q: string) => `https://fonts.googleapis.com/css2?${q}&display=swap`;

export const PRESETS: Record<PresetId, Preset> = {
  A: {
    name: 'Central',
    tokens: {
      '--bg': '#11161A',
      '--surface': '#191F24',
      '--surface-2': '#222A30',
      '--surface-3': '#2E3840',
      '--border': '#262E34',
      '--border-strong': '#3A454D',
      '--text': '#F0F3F5',
      '--text-2': '#9DAAB2',
      '--accent': '#25D366',
      '--accent-soft': '#163B28',
      '--on-accent': '#03230F',
      '--mine': '#1D4D3B',
      '--on-mine': '#F0F3F5',
      '--danger': '#FF6B66',
      '--danger-soft': '#3D2326',
      '--on-danger-soft': '#FFB9B5',
      '--nav-bg': 'rgba(17, 22, 26, 0.92)',
      '--glow-color': 'transparent',
    },
    // Self-hosted (see @font-face in a.css): no request to Google, works offline.
    fonts: { heading: "'Schibsted Grotesk'", body: "'Schibsted Grotesk'", href: '' },
    effects: { glow: false, depth: false },
    defaultNav: 'bottom',
    defaultSections: ['pending', 'conversations', 'stats'],
  },
  B: {
    name: 'Neon',
    tokens: {
      '--bg': '#07080D', '--surface': '#11131D', '--surface-2': '#1A1D2B', '--surface-3': '#232740', '--border': '#1C1F2E', '--border-strong': '#2E3350',
      '--text': '#ECEEFF', '--text-2': '#9AA0C3', '--accent': '#7C5CFF', '--accent-soft': '#1A1640', '--on-accent': '#FFFFFF', '--accent-2': '#7CF5FF', '--mine': '#3A2E8A', '--on-mine': '#ECE8FF',
      '--danger': '#FF4D8D', '--danger-soft': '#2A0F1E', '--on-danger-soft': '#FF9EC2', '--nav-bg': 'rgba(14, 16, 24, 0.85)', '--glow-color': '#1A1640',
    },
    fonts: { heading: "'Space Grotesk'", body: 'Inter', mono: "'JetBrains Mono'", href: font('family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;700&family=JetBrains+Mono:wght@500') },
    effects: { glow: true, depth: false },
    defaultNav: 'rail',
    defaultSections: ['stats', 'pending', 'conversations'],
  },
  C: {
    name: 'Tátil',
    tokens: {
      '--bg': '#1C1A1F', '--surface': '#27242B', '--surface-2': '#2B272F', '--surface-3': '#3B3640', '--border': '#36323B', '--border-strong': '#4A4450',
      '--text': '#F4EFE9', '--text-2': '#C9C1B8', '--accent': '#FFB547', '--accent-soft': '#4A3415', '--on-accent': '#3A2300', '--mine': '#5C4318', '--on-mine': '#FFF1DC',
      '--danger': '#FF8C7A', '--danger-soft': '#4A2621', '--on-danger-soft': '#FFB4A8', '--nav-bg': 'rgba(39, 36, 43, 0.9)', '--glow-color': '#2B2420',
    },
    fonts: { heading: 'Nunito', body: "'DM Sans'", href: font('family=Nunito:wght@700;800;900&family=DM+Sans:wght@400;500;700') },
    effects: { glow: false, depth: true },
    defaultNav: 'bottom',
    defaultSections: ['stats', 'pending', 'conversations'],
  },
};

export function defaultLayout(preset: PresetId = 'A'): LayoutConfig {
  return {
    version: 1,
    preset,
    theme: { fontScale: 1, radius: 1, density: 'normal', bubble: 'flat' },
    nav: 'auto',
    home: { sections: [...PRESETS[preset].defaultSections], hidden: [] },
    plugins: { disabled: [] },
  };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const clamp = (v: unknown, min: number, max: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 50) : []);

/** Never throws: fills, clamps and migrates anything into a valid LayoutConfig. */
export function parseLayout(raw: unknown): LayoutConfig {
  const r = obj(raw);
  const preset = oneOf(r.preset, ['A', 'B', 'C'] as const, 'A');
  const base = defaultLayout(preset);
  const t = obj(r.theme);
  const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toUpperCase() : undefined);
  const accent = hex(t.accent);
  const bubbleColor = hex(t.bubbleColor);
  const h = obj(r.home);
  const listed = strings(h.sections).filter((s): s is HomeSection => (HOME_SECTIONS as string[]).includes(s));
  const sections = [...new Set(listed)];
  for (const s of base.home.sections) if (!sections.includes(s)) sections.push(s);
  return {
    version: 1,
    preset,
    theme: {
      ...(accent ? { accent } : {}),
      fontScale: clamp(t.fontScale, 0.85, 1.3, 1),
      radius: clamp(t.radius, 0.5, 1.5, 1),
      density: oneOf(t.density, ['compact', 'normal', 'comfortable'] as const, 'normal'),
      bubble: oneOf(t.bubble, BUBBLE_STYLES, 'flat'),
      ...(bubbleColor ? { bubbleColor } : {}),
    },
    nav: oneOf(r.nav, ['bottom', 'rail', 'auto'] as const, 'auto'),
    home: { sections, hidden: strings(h.hidden).filter((s): s is HomeSection => (HOME_SECTIONS as string[]).includes(s)) },
    plugins: { disabled: strings(obj(r.plugins).disabled) },
  };
}
