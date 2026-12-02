import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderApp, fakeApi, user } from './utils.tsx';

describe('administração', () => {
  it('admin vê o atalho em Ajustes; usuário comum não', async () => {
    renderApp({ initialPath: '/ajustes', api: fakeApi() });
    expect(await screen.findByRole('link', { name: /Administração/ })).toHaveAttribute('href', '/ajustes/admin');
  });
  it('usuário comum não vê nem abre o painel', async () => {
    renderApp({ initialPath: '/ajustes', api: fakeApi({ me: { ...user, role: 'user' } }) });
    await screen.findByRole('heading', { name: 'Conta' });
    expect(screen.queryByRole('link', { name: /Administração/ })).toBeNull();
  });
  it('visão geral mostra os números', async () => {
    renderApp({ initialPath: '/ajustes/admin', api: fakeApi() });
    expect(await screen.findByText('Mensagens nas últimas 24 h')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
  });
  it('usuários: promover, desativar, redefinir senha e excluir', async () => {
    const api = fakeApi();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp({ initialPath: '/ajustes/admin', api });
    await userEvent.click(await screen.findByRole('tab', { name: 'Usuários' }));
    await userEvent.click(await screen.findByRole('button', { name: /João/ }));
    const row = screen.getByRole('region', { name: /João/ });
    await userEvent.click(within(row).getByRole('button', { name: 'Tornar admin' }));
    expect(api.admin.updateUser).toHaveBeenCalledWith(2, { role: 'admin' });
    await userEvent.click(within(row).getByRole('button', { name: 'Desativar conta' }));
    expect(api.admin.updateUser).toHaveBeenCalledWith(2, { disabled: true });
    await userEvent.type(within(row).getByLabelText('Nova senha'), 'nova-senha-123');
    await userEvent.click(within(row).getByRole('button', { name: 'Definir senha' }));
    expect(api.admin.setPassword).toHaveBeenCalledWith(2, 'nova-senha-123');
    await userEvent.click(within(row).getByRole('button', { name: 'Excluir conta' }));
    expect(api.admin.deleteUser).toHaveBeenCalledWith(2);
  });
  it('não mostra ações perigosas na própria conta', async () => {
    renderApp({ initialPath: '/ajustes/admin', api: fakeApi() });
    await userEvent.click(await screen.findByRole('tab', { name: 'Usuários' }));
    await userEvent.click(await screen.findByRole('button', { name: /Nikram/ }));
    const row = screen.getByRole('region', { name: /Nikram/ });
    expect(within(row).queryByRole('button', { name: 'Excluir conta' })).toBeNull();
    expect(within(row).queryByRole('button', { name: 'Desativar conta' })).toBeNull();
  });
  it('admin fixo pelo servidor não pode ser rebaixado pelo painel', async () => {
    const api = fakeApi({ admin: { users: vi.fn(async () => [{ id: 5, email: 'chefe@x.com', name: 'Chefe', role: 'admin', plan: 'free', disabled: false, created_at: '2026-11-29T12:00:00Z', bots: 0, messages_24h: 0, locked: true }]) } as any });
    renderApp({ initialPath: '/ajustes/admin', api });
    await userEvent.click(await screen.findByRole('tab', { name: 'Usuários' }));
    await userEvent.click(await screen.findByRole('button', { name: /Chefe/ }));
    const row = screen.getByRole('region', { name: /Chefe/ });
    expect(within(row).queryByRole('button', { name: 'Remover admin' })).toBeNull();
    expect(within(row).queryByRole('button', { name: 'Excluir conta' })).toBeNull();
    expect(within(row).getByText(/ADMIN_EMAILS/)).toBeInTheDocument();
  });
  it('convites: gerar e revogar', async () => {
    const api = fakeApi();
    renderApp({ initialPath: '/ajustes/admin', api });
    await userEvent.click(await screen.findByRole('tab', { name: 'Convites' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar convite' }));
    expect(api.admin.invite).toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Revogar convite abc' }));
    expect(api.admin.revokeInvite).toHaveBeenCalledWith('abc');
  });
  it('limites mostram a configuração', async () => {
    renderApp({ initialPath: '/ajustes/admin', api: fakeApi() });
    await userEvent.click(await screen.findByRole('tab', { name: 'Limites' }));
    expect(await screen.findByText('Só com convite')).toBeInTheDocument();
  });
  it('logado em /login vai para o início', async () => {
    renderApp({ initialPath: '/login', api: fakeApi() });
    expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
  });
});
