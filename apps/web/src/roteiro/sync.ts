import type { Api } from '../core/api.ts';
import { snapshot, useRoteiro, type Snapshot } from './store.ts';

export const DATA_KEY = 'roteiro';

/**
 * Mantém o roteiro igual em todos os aparelhos da conta.
 * Vence a mudança mais recente: ao abrir (e ao voltar para o app) busca o da conta;
 * cada mudança aqui sobe logo depois.
 */
export function startRoteiroSync(api: Api, { delay = 400 } = {}) {
  let applying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const push = async () => {
    try { await api.data.put(DATA_KEY, snapshot(useRoteiro.getState())); } catch { /* tenta de novo na próxima mudança ou ao voltar para o app */ }
  };

  const pull = async () => {
    let remote: Snapshot | null = null;
    try { remote = (await api.data.get<Snapshot>(DATA_KEY)).data; } catch { return; }
    if (stopped) return;
    const local = useRoteiro.getState();
    const remoteAt = remote?.updatedAt ?? 0;
    if (remote && remoteAt > local.updatedAt) {
      applying = true;
      useRoteiro.getState().applyRemote(remote);
      applying = false;
    } else if (local.updatedAt > remoteAt) {
      await push();
    }
  };

  const unsub = useRoteiro.subscribe((s, prev) => {
    if (applying || s.updatedAt === prev.updatedAt) return;
    clearTimeout(timer);
    timer = setTimeout(() => { void push(); }, delay);
  });
  const onVisible = () => { if (document.visibilityState === 'visible') void pull(); };
  document.addEventListener('visibilitychange', onVisible);
  void pull();

  return {
    pull,
    stop() { stopped = true; unsub(); clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); },
  };
}
