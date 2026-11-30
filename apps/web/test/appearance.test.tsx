import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, fireEvent, act, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderApp, fakeApi } from './utils.tsx';
import { useLayout } from '../src/theme/store.ts';

afterEach(() => { useLayout.setState({ account: null, device: null, draft: null }); vi.useRealTimers(); });

describe('Aparência', () => {
  it('trocar para C aplica na hora e salva na conta', async () => {
    const api = fakeApi();
    renderApp({ initialPath: '/ajustes/aparencia', api });
    await userEvent.click(await screen.findByRole('radio', { name: /Tátil/ }));
    expect(document.documentElement.dataset.preset).toBe('C');
    await waitFor(() => expect(api.layout.put).toHaveBeenCalledWith('account', expect.objectContaining({ preset: 'C' }), undefined), { timeout: 2000 });
  });

  it('20 mudanças de slider rápidas → 1 PUT com o último valor', async () => {
    const api = fakeApi();
    renderApp({ initialPath: '/ajustes/aparencia', api });
    const slider = await screen.findByLabelText('Tamanho do texto');
    vi.useFakeTimers();
    for (let i = 0; i < 20; i++) fireEvent.change(slider, { target: { value: String(0.85 + i * 0.02) } });
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(api.layout.put).toHaveBeenCalledTimes(1);
    expect((api.layout.put as any).mock.calls[0][1].theme.fontScale).toBeCloseTo(1.23, 2);
  });

  it('"Só neste aparelho" salva com scope device; restaurar padrão', async () => {
    const api = fakeApi();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp({ initialPath: '/ajustes/aparencia', api });
    await userEvent.click(await screen.findByRole('switch', { name: 'Só neste aparelho' }));
    expect(api.layout.put).toHaveBeenCalledWith('device', expect.anything(), expect.any(String));
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar padrão' }));
    await waitFor(() => expect(api.layout.removeDevice).toHaveBeenCalled());
  });

  it('cor de destaque com pouco contraste mostra aviso', async () => {
    renderApp({ initialPath: '/ajustes/aparencia', api: fakeApi() });
    fireEvent.change(await screen.findByLabelText('Cor personalizada'), { target: { value: '#0a1a12' } });
    expect(await screen.findByText(/pouco contraste/)).toBeInTheDocument();
  });

  it('Ajustes tem link para Aparência', async () => {
    renderApp({ initialPath: '/ajustes', api: fakeApi() });
    expect(await screen.findByRole('link', { name: /Aparência/ })).toHaveAttribute('href', '/ajustes/aparencia');
  });
});
