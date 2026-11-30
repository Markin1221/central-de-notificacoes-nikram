import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderApp, fakeApi } from './utils.tsx';

const bot = { id: 3, name: 'Deploy bot', avatar: null, muted: false, default_priority: 'normal' as const, delivery_mode: 'polling' as const };

describe('bots', () => {
  it('criar mostra token uma vez com exemplo curl', async () => {
    const list = vi.fn(async () => [] as any[]);
    const api = fakeApi({ bots: { list, create: vi.fn(async () => { list.mockResolvedValue([bot]); return { bot, token: '3:SEGREDOxyz' }; }) } as any });
    renderApp({ initialPath: '/bots', api });
    await userEvent.type(await screen.findByLabelText('Nome do bot'), 'Deploy bot');
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }));
    expect(api.bots.create).toHaveBeenCalledWith('Deploy bot');
    const card = await screen.findByRole('region', { name: 'Token do Deploy bot' });
    expect(within(card).getByText('3:SEGREDOxyz')).toBeInTheDocument();
    expect(within(card).getByText(/curl ".*\/bot3:SEGREDOxyz\/sendMessage\?text=Ol%C3%A1"/)).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Já guardei' }));
    expect(screen.queryByText('3:SEGREDOxyz')).toBeNull();
  });

  it('apagar exige confirmação', async () => {
    const api = fakeApi({ bots: { list: vi.fn(async () => [bot]), remove: vi.fn(async () => {}) } as any });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderApp({ initialPath: '/bots', api });
    const del = await screen.findByRole('button', { name: 'Apagar Deploy bot' });
    await userEvent.click(del);
    expect(api.bots.remove).not.toHaveBeenCalled();
    await userEvent.click(del);
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining('Deploy bot'));
    expect(api.bots.remove).toHaveBeenCalledWith(3);
  });

  it('silenciar alterna', async () => {
    const api = fakeApi({ bots: { list: vi.fn(async () => [bot]), update: vi.fn(async () => ({ ...bot, muted: true })) } as any });
    renderApp({ initialPath: '/bots', api });
    await userEvent.click(await screen.findByRole('button', { name: 'Silenciar Deploy bot' }));
    expect(api.bots.update).toHaveBeenCalledWith(3, { muted: true });
  });

  it('novo token pede confirmação e mostra o novo', async () => {
    const api = fakeApi({ bots: { list: vi.fn(async () => [bot]), regenerate: vi.fn(async () => '3:NOVO') } as any });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderApp({ initialPath: '/bots', api });
    await userEvent.click(await screen.findByRole('button', { name: 'Novo token para Deploy bot' }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('O token antigo para de funcionar'));
    expect(await screen.findByText('3:NOVO')).toBeInTheDocument();
  });
});
