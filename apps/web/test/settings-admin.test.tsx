import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderApp, fakeApi, user } from './utils.tsx';

describe('convites e login', () => {
  it('admin gera convite', async () => {
    const api = fakeApi();
    renderApp({ initialPath: '/ajustes', api });
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar convite' }));
    expect(api.admin.invite).toHaveBeenCalled();
    expect(await screen.findByText('https://x/register?invite=abc')).toBeInTheDocument();
  });
  it('usuário comum não vê convites', async () => {
    renderApp({ initialPath: '/ajustes', api: fakeApi({ me: { ...user, role: 'user' } }) });
    await screen.findByRole('heading', { name: 'Conta' });
    expect(screen.queryByRole('button', { name: 'Gerar convite' })).toBeNull();
  });
  it('logado em /login vai para o início', async () => {
    renderApp({ initialPath: '/login', api: fakeApi() });
    expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
  });
});
