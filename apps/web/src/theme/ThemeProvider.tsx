import { useEffect, useLayoutEffect } from 'react';
import { useApi } from '../core/context.tsx';
import { useSession } from '../core/session.ts';
import { applyLayout } from './engine.ts';
import { setDisabledRenderers } from '../plugins/registry.ts';
import { useEffectiveLayout, useLayout } from './store.ts';

/** Loads the user's layout after sign-in and applies the effective config whenever it changes. */
export function ThemeProvider() {
  const api = useApi();
  const status = useSession((s) => s.status);
  const ready = useLayout((s) => s.ready);
  const cfg = useEffectiveLayout();
  useEffect(() => {
    if (status === 'in') void useLayout.getState().load(api).then(() => useLayout.setState({ ready: true }));
    else useLayout.setState({ ready: false });
  }, [api, status]);
  // The splash is static HTML (index.html) so it shows before any script loads.
  useLayoutEffect(() => {
    document.getElementById('splash')?.classList.toggle('off', status === 'out' || (status === 'in' && ready));
  }, [status, ready]);
  useLayoutEffect(() => { applyLayout(cfg); setDisabledRenderers(cfg.plugins.disabled); }, [cfg]);
  return null;
}
