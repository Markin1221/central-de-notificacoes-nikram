import { useEffect, useRef } from 'react';
import { defaultLayout, parseLayout, type LayoutConfig } from '@central/shared';
import { useApi } from '../core/context.tsx';
import { deviceId, useEffectiveLayout, useLayout } from './store.ts';

const DEBOUNCE = 600;

/** Live editing: every change previews instantly (draft) and is saved after a pause. */
export function useLayoutEditor() {
  const api = useApi();
  const cfg = useEffectiveLayout();
  const onlyDevice = useLayout((s) => !!s.device);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function persist(next: LayoutConfig) {
    const st = useLayout.getState();
    if (st.device) { await api.layout.put('device', next, deviceId()); useLayout.setState({ device: next, draft: null }); }
    else { await api.layout.put('account', next, undefined); useLayout.setState({ account: next, draft: null }); }
  }

  function update(patch: Partial<LayoutConfig> | ((c: LayoutConfig) => LayoutConfig)) {
    const cur = useLayout.getState().effective();
    const next = parseLayout(typeof patch === 'function' ? patch(cur) : { ...cur, ...patch });
    useLayout.getState().setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void persist(next).catch(() => {}); }, DEBOUNCE);
  }

  async function setOnlyDevice(on: boolean) {
    clearTimeout(timer.current);
    const cur = useLayout.getState().effective();
    if (on) { await api.layout.put('device', cur, deviceId()); useLayout.setState({ device: cur, draft: null }); }
    else { await api.layout.removeDevice(deviceId()); useLayout.setState({ device: null, draft: null }); }
  }

  async function reset() {
    clearTimeout(timer.current);
    if (useLayout.getState().device) { await api.layout.removeDevice(deviceId()); useLayout.setState({ device: null, draft: null }); }
    else { const d = defaultLayout('A'); await api.layout.put('account', d, undefined); useLayout.setState({ account: d, draft: null }); }
  }

  useEffect(() => () => clearTimeout(timer.current), []);
  return { cfg, onlyDevice, update, setOnlyDevice, reset };
}
