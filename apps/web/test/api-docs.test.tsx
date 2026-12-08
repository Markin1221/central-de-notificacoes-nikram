import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderApp, fakeApi, user } from './utils.tsx';

afterEach(() => vi.unstubAllGlobals());

describe('documentação da API', () => {
  it('aparece em Ajustes para qualquer usuário', async () => {
    renderApp({ initialPath: '/ajustes', api: fakeApi({ me: { ...user, role: 'user' } }) });
    expect(await screen.findByRole('link', { name: /API de bots/ })).toHaveAttribute('href', '/ajustes/api');
  });

  it('mostra o guia com o endereço do servidor e oferece o download', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('# Guia\n\n## Começo rápido\n\n`https://SEU-SERVIDOR/botTOKEN/getMe`')));
    renderApp({ initialPath: '/ajustes/api', api: fakeApi() });
    expect(await screen.findByRole('heading', { name: 'Começo rápido' })).toHaveAttribute('id', 'começo-rápido');
    expect(screen.getByText(`${location.origin}/botTOKEN/getMe`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Baixar documentação (.md)' })).toHaveAttribute('download', 'central-api-bots.md');
  });

  it('avisa quando não consegue carregar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    renderApp({ initialPath: '/ajustes/api', api: fakeApi() });
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar');
  });
});
