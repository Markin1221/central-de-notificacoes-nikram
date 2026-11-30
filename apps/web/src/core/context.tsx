import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Api } from './api.ts';
import { useSession } from './session.ts';
import { startRealtime, wsUrl } from './realtime.ts';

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
    if (!realtime || status !== 'in') return;
    const rt = startRealtime(qc, { url: wsUrl() });
    return () => rt.stop();
  }, [qc, realtime, status]);
  return (
    <ApiContext.Provider value={api}>
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    </ApiContext.Provider>
  );
}
