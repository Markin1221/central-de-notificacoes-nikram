import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, screen } from '@testing-library/react';
import { defaultLayout } from '@central/shared';
import { useLayout } from '../src/theme/store.ts';
import { renderApp, fakeApi } from './utils.tsx';

const splash = () => document.getElementById('splash')!;
afterEach(() => { splash().remove(); useLayout.setState({ account: null, device: null, draft: null, ready: false }); });

function setup(get: () => Promise<any>, over = {}) {
  document.body.insertAdjacentHTML('beforeend', '<div id="splash"></div>');
  renderApp({ api: fakeApi({ layout: { get: vi.fn(get) } as any, ...over }) });
}

describe('tela de abertura', () => {
  it('só mostra o app depois que o visual da pessoa chegou e foi aplicado', async () => {
    let send!: (v: unknown) => void;
    setup(() => new Promise((r) => { send = r; }));
    await vi.waitFor(() => expect(send).toBeTypeOf('function'));
    expect(splash()).not.toHaveClass('off');
    expect(screen.queryByRole('heading', { name: 'Central' })).toBeNull();
    await act(async () => send({ account: defaultLayout('B'), device: null }));
    expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
    expect(document.documentElement.dataset.preset).toBe('B');
    expect(splash()).toHaveClass('off');
  });
  it('abre mesmo se o visual falhar', async () => {
    setup(async () => { throw new Error('x'); });
    expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
    expect(splash()).toHaveClass('off');
  });
  it('sai para o login quando não há sessão', async () => {
    setup(async () => ({ account: null, device: null }), { me: null });
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(splash()).toHaveClass('off');
  });
});
