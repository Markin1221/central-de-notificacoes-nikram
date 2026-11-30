import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderApp, fakeApi } from './utils.tsx';

describe('esqueci a senha', () => {
  it('link só aparece com email ligado', async () => {
    renderApp({ initialPath: '/login', api: fakeApi({ me: null }) });
    await screen.findByRole('heading', { name: 'Entrar' });
    expect(screen.queryByRole('link', { name: 'Esqueci a senha' })).toBeNull();
  });

  it('pede o link e redefine', async () => {
    const api = fakeApi({ me: null, features: vi.fn(async () => ({ mail: true, registration: 'open' as const })), forgot: vi.fn(async () => {}), reset: vi.fn(async () => {}) });
    renderApp({ initialPath: '/login', api });
    await userEvent.click(await screen.findByRole('link', { name: 'Esqueci a senha' }));
    await userEvent.type(await screen.findByLabelText('Email'), 'eu@x.com');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(api.forgot).toHaveBeenCalledWith('eu@x.com');
    expect(await screen.findByText(/Se existir uma conta/)).toBeInTheDocument();
  });

  it('tela de redefinir usa o token da URL', async () => {
    const api = fakeApi({ me: null, reset: vi.fn(async () => {}) });
    renderApp({ initialPath: '/reset?token=TK', api });
    await userEvent.type(await screen.findByLabelText('Nova senha'), 'senha-nova-1');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar senha' }));
    expect(api.reset).toHaveBeenCalledWith('TK', 'senha-nova-1');
    expect(await screen.findByText('Senha alterada. Entre com a nova senha.')).toBeInTheDocument();
  });
});
