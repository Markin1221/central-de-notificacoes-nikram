import { create } from 'zustand';
import type { UserDto } from '@central/shared';
import type { Api } from './api.ts';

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
  user: null,
  status: 'loading',
  expired: false,
  setUser: (user) => set({ user, status: user ? 'in' : 'out', expired: user ? false : get().expired }),
  markExpired: () => { if (get().status === 'in') set({ user: null, status: 'out', expired: true }); },
  refresh: async (api) => {
    try { set({ user: await api.me(), status: 'in', expired: false }); }
    catch { set({ user: null, status: 'out' }); }
  },
  signOut: async (api) => {
    await api.logout().catch(() => {});
    set({ user: null, status: 'out', expired: false });
  },
}));
