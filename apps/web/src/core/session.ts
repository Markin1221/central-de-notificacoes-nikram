import { create } from 'zustand';
import type { UserDto } from '@central/shared';
import { ApiError, type Api } from './api.ts';
import { readCache } from './cache.ts';

const cached = readCache()?.user ?? null;

export interface SessionState {
  user: UserDto | null;
  status: 'loading' | 'in' | 'out';
  expired: boolean;
  setUser: (u: UserDto | null) => void;
  markExpired: () => void;
  refresh: (api: Api) => Promise<void>;
  signOut: (api: Api) => Promise<void>;
}

export const useSession = create<SessionState>((set, get) => ({
  user: cached,
  status: cached ? 'in' : 'loading',
  expired: false,
  setUser: (user) => set({ user, status: user ? 'in' : 'out', expired: user ? false : get().expired }),
  markExpired: () => { if (get().status === 'in') set({ user: null, status: 'out', expired: true }); },
  refresh: async (api) => {
    try { set({ user: await api.me(), status: 'in', expired: false }); }
    catch (e) {
      // Server asleep or no network: stay on the saved data. Only a refused session signs out.
      if (get().user && !(e instanceof ApiError && e.status === 401)) return;
      set({ expired: get().expired || !!get().user, user: null, status: 'out' });
    }
  },
  signOut: async (api) => {
    await api.logout().catch(() => {});
    set({ user: null, status: 'out', expired: false });
  },
}));
