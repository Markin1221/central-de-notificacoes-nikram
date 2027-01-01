import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, hydrate } from '@tanstack/react-query';
import type { Api } from './api.ts';
import { clearCache, readCache, saveCache } from './cache.ts';
import { useSession } from './session.ts';
import { startRealtime, wsUrl } from './realtime.ts';
import { useLayout } from '../theme/store.ts';
import { ThemeProvider } from '../theme/ThemeProvider.tsx';
import { startRoteiroSync, DATA_KEY } from '../roteiro/sync.ts';

const ApiContext = createContext<Api | null>(null);

function createClient() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 10_000, gcTime: 86_400_000 } } });
  hydrate(qc, readCache()?.queries ?? {});
  return qc;
}

export function useApi(): Api {
  const api = useContext(ApiContext);
  if (!api) throw new Error('ApiProvider ausente');
  return api;
}

export function AppProviders({ api, queryClient, children, realtime = true }: { api: Api; queryClient?: QueryClient; children: ReactNode; realtime?: boolean }) {
  const [qc] = useState(() => queryClient ?? createClient());
  const refresh = useSession((s) => s.refresh);
  const status = useSession((s) => s.status);
  useEffect(() => { void refresh(api); }, [api, refresh]);
  useEffect(() => {
    // The next account on this device must not see this one's conversations.
    if (status === 'out') { clearCache(); qc.clear(); }
    if (status !== 'in') return;
    const save = () => {
      const { user } = useSession.getState();
      const { account, device } = useLayout.getState();
      if (document.visibilityState === 'hidden' && user) saveCache(qc, { user, account, device });
    };
    document.addEventListener('visibilitychange', save);
    return () => document.removeEventListener('visibilitychange', save);
  }, [qc, status]);
  useEffect(() => {
    if (status !== 'in') return;
    const sync = startRoteiroSync(api);
    if (!realtime) return () => sync.stop();
    const rt = startRealtime(qc, {
      url: wsUrl(),
      onEvent: (e) => {
        if (e.kind === 'layout.changed') void useLayout.getState().load(api);
        if (e.kind === 'data.changed' && e.key === DATA_KEY) void sync.pull();
      },
    });
    return () => { rt.stop(); sync.stop(); };
  }, [api, qc, realtime, status]);
  return (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={qc}><ThemeProvider />{children}</QueryClientProvider>
    </ApiContext.Provider>
  );
}
