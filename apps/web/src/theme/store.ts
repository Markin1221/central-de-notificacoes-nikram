import { create } from 'zustand';
import { defaultLayout, parseLayout, type LayoutConfig } from '@central/shared';
import { readCache } from '../core/cache.ts';
import type { Api } from '../core/api.ts';

const KEY = 'central-device-id';
const cached = readCache();
const DEFAULT = defaultLayout('A');
export function deviceId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) { id = 'd' + Math.random().toString(36).slice(2, 12); localStorage.setItem(KEY, id); }
    return id;
  } catch { return 'default'; }
}

interface LayoutState {
  account: LayoutConfig | null;
  device: LayoutConfig | null;
  draft: LayoutConfig | null;
  /** The signed-in user's layout was fetched and applied; until then the splash stays up. */
  ready: boolean;
  effective: () => LayoutConfig;
  load: (api: Api) => Promise<void>;
  setDraft: (cfg: LayoutConfig | null) => void;
}

export const useLayout = create<LayoutState>((set, get) => ({
  account: cached?.account ?? null,
  device: cached?.device ?? null,
  draft: null,
  ready: !!cached,
  effective: () => get().draft ?? get().device ?? get().account ?? DEFAULT,
  load: async (api) => {
    try {
      const r = await api.layout.get(deviceId());
      set({ account: r.account ? parseLayout(r.account) : null, device: r.device ? parseLayout(r.device) : null });
    } catch { /* keep current */ }
  },
  setDraft: (draft) => set({ draft }),
}));

/** Subscribes to the effective config (re-renders on any change). */
export const useEffectiveLayout = () => useLayout((s) => s.draft ?? s.device ?? s.account ?? DEFAULT);
