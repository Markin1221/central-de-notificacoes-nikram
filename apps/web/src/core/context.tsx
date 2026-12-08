import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Api } from './api.ts';
import { useSession } from './session.ts';
import { startRealtime, wsUrl } from './realtime.ts';
import { useLayout } from '../theme/store.ts';
import { ThemeProvider } from '../theme/ThemeProvider.tsx';
import { startRoteiroSync, DATA_KEY } from '../roteiro/sync.ts';

const ApiContext = createContext<Api | null>(null);

export function useApi(): Api {
  const api = useContext(ApiContext);
  if (!api) throw new Error('ApiProvider ausente');
  return api;
}

export function AppProviders({ api, queryClient, children, realtime = true }: { api: Api; queryClient?: QueryClient; children: ReactNode; realtime?: boolean }) {
  const [qc] = useState(() => queryClient ?? new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 10_000 } } }));
  const refresh = useSession((s) => s.refresh);
  const status = useSession((s) => s.status);
  useEffect(() => { if (status === 'loading') void refresh(api); }, [api, refresh, status]);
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
