import { dehydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query';
import type { LayoutConfig, UserDto } from '@central/shared';

const KEY = 'central-cache';
const BUILD = import.meta.url; // hashed file name: a new deploy never reads data saved in an older shape
const CHATS = 12;

export interface Cache { user: UserDto; account: LayoutConfig | null; device: LayoutConfig | null; queries: DehydratedState }

/** What was on screen last time, so the app opens at once even while the server is still waking up. */
export function readCache(): Cache | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return c?.build === BUILD ? c : null;
  } catch { return null; }
}

export function clearCache() { try { localStorage.removeItem(KEY); } catch { /* storage blocked */ } }

export function saveCache(qc: QueryClient, rest: Omit<Cache, 'queries'>) {
  const all = dehydrate(qc).queries;
  const chats = all.filter((q) => q.queryKey[0] === 'messages').sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt).slice(0, CHATS)
    .map((q) => { const d = q.state.data as { pages: unknown[]; pageParams: unknown[] }; return { ...q, state: { ...q.state, data: { pages: d.pages.slice(0, 1), pageParams: d.pageParams.slice(0, 1) } } }; });
  const queries = { mutations: [], queries: [...all.filter((q) => q.queryKey[0] === 'bots' || q.queryKey[0] === 'conversations'), ...chats] };
  try { localStorage.setItem(KEY, JSON.stringify({ build: BUILD, ...rest, queries })); } catch { clearCache(); }
}
