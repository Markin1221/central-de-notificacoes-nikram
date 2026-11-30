import { useEffect } from 'react';
import { useApi } from '../core/context.tsx';
import { useSession } from '../core/session.ts';
import { applyLayout } from './engine.ts';
import { setDisabledRenderers } from '../plugins/registry.ts';
import { useEffectiveLayout, useLayout } from './store.ts';

/** Loads the user's layout after sign-in and applies the effective config whenever it changes. */
export function ThemeProvider() {
  const api = useApi();
  const status = useSession((s) => s.status);
  const cfg = useEffectiveLayout();
  useEffect(() => { if (status === 'in') void useLayout.getState().load(api); }, [api, status]);
  useEffect(() => { applyLayout(cfg); setDisabledRenderers(cfg.plugins.disabled); }, [cfg]);
  return null;
}
