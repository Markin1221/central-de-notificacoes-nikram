import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { useRoteiro, type Snapshot } from '../src/roteiro/store.ts';
import { startRoteiroSync } from '../src/roteiro/sync.ts';
import { resetRememberPlace } from '../src/core/lastPlace.ts';
import { fakeApi, renderApp } from './utils.tsx';

const remote = (s: Partial<Snapshot>) => ({ data: { status: {}, dates: {}, quests: {}, updatedAt: 0, ...s }, updated_at: '2026-12-08T12:00:00Z' });
let stop: (() => void) | undefined;

beforeEach(() => {
  localStorage.clear();
  useRoteiro.setState({ status: {}, dates: {}, quests: {}, updatedAt: 0 });
  resetRememberPlace();
});
afterEach(() => { stop?.(); stop = undefined; });

describe('sincronizar o roteiro com a conta', () => {
  it('o que foi marcado em outro aparelho (mais novo) aparece aqui', async () => {
    const api = fakeApi({ data: { get: vi.fn(async () => remote({ status: { b1: 'done' }, updatedAt: 1000 })) } as any });
    const s = startRoteiroSync(api); stop = s.stop;
    await s.pull();
    expect(useRoteiro.getState().status.b1).toBe('done');
    expect(api.data.put).not.toHaveBeenCalled();
  });

  it('o daqui (mais novo) sobe para a conta', async () => {
    useRoteiro.setState({ status: { b2: 'doing' }, updatedAt: 2000 });
    const api = fakeApi({ data: { get: vi.fn(async () => remote({ status: { b1: 'done' }, updatedAt: 1000 })) } as any });
    const s = startRoteiroSync(api); stop = s.stop;
    await s.pull();
    expect(useRoteiro.getState().status).toEqual({ b2: 'doing' });
    expect(api.data.put).toHaveBeenCalledWith('roteiro', expect.objectContaining({ status: { b2: 'doing' }, updatedAt: 2000 }));
  });

  it('aparelho sem nada marcado não apaga a conta', async () => {
    const api = fakeApi();
    const s = startRoteiroSync(api); stop = s.stop;
    await s.pull();
    expect(api.data.put).not.toHaveBeenCalled();
  });

  it('cada mudança sobe logo depois', async () => {
    const api = fakeApi();
    const s = startRoteiroSync(api, { delay: 10 }); stop = s.stop;
    await s.pull();
    useRoteiro.getState().cycle('b1');
    await vi.waitFor(() => expect(api.data.put).toHaveBeenCalledWith('roteiro', expect.objectContaining({ status: { b1: 'doing' } })));
  });

  it('o que já estava marcado antes desta versão também sobe', async () => {
    localStorage.setItem('roteiro:v1', JSON.stringify({ state: { status: { b1: 'done' }, quests: {} }, version: 0 }));
    await useRoteiro.persist.rehydrate();
    expect(useRoteiro.getState().status.b1).toBe('done');
    expect(useRoteiro.getState().updatedAt).toBeGreaterThan(0);
  });

  it('no app, a tela do Roteiro mostra o que veio da conta', async () => {
    const api = fakeApi({ data: { get: vi.fn(async () => remote({ status: { b1: 'done' }, updatedAt: Date.now() })) } as any });
    renderApp({ initialPath: '/roteiro', api });
    await screen.findByRole('heading', { name: 'Roteiro' });
    const all = screen.getByRole('heading', { name: 'Roteiro completo' }).parentElement!;
    expect(await within(all).findByRole('button', { name: 'Status de Instalar e aprender a navegar: Feito' })).toBeInTheDocument();
  });
});
