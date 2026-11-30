import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderApp, fakeApi, user } from './utils.tsx';
import { ApiError } from '../src/core/api.ts';
import { useSession } from '../src/core/session.ts';

describe('entrar e criar conta', () => {
  it('login certo vai para o início', async () => {
    const api = fakeApi({ me: null, login: vi.fn(async () => user) });
    renderApp({ initialPath: '/login', api });
    await userEvent.type(await screen.findByLabelText('Email'), 'eu@x.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-forte-1');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(api.login).toHaveBeenCalledWith('eu@x.com', 'senha-forte-1');
    await waitFor(() => expect(useSession.getState().status).toBe('in'));
    expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
  });

  it('senha errada mostra erro perto do campo', async () => {
    const api = fakeApi({ me: null, login: vi.fn(async () => { throw new ApiError(401, 'Invalid email or password'); }) });
    renderApp({ initialPath: '/login', api });
    await userEvent.type(await screen.findByLabelText('Email'), 'eu@x.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'errada123');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Email ou senha incorretos')).toBeInTheDocument();
  });

  it('/register?invite=abc preenche o convite e cria a conta', async () => {
    const api = fakeApi({ me: null, register: vi.fn(async () => user), features: vi.fn(async () => ({ mail: false, registration: 'invite' as const })) });
    renderApp({ initialPath: '/register?invite=abc', api });
    expect(await screen.findByLabelText('Convite')).toHaveValue('abc');
    await userEvent.type(screen.getByLabelText('Nome'), 'Nikram');
    await userEvent.type(screen.getByLabelText('Email'), 'eu@x.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-forte-1');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(api.register).toHaveBeenCalledWith('eu@x.com', 'senha-forte-1', 'Nikram', 'abc');
  });

  it('senha curta no cadastro avisa antes de enviar', async () => {
    const api = fakeApi({ me: null });
    renderApp({ initialPath: '/register', api });
    await userEvent.type(await screen.findByLabelText('Nome'), 'N');
    await userEvent.type(screen.getByLabelText('Email'), 'eu@x.com');
    await userEvent.type(screen.getByLabelText('Senha'), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('Use pelo menos 8 caracteres')).toBeInTheDocument();
    expect(api.register).not.toHaveBeenCalled();
  });

  it('sessão expirada mostra o aviso no login', async () => {
    renderApp({ initialPath: '/login', me: null });
    useSession.setState({ status: 'out', expired: true, user: null });
    expect(await screen.findByText('Sua sessão expirou. Entre de novo.')).toBeInTheDocument();
  });
});
