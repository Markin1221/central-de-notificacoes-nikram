import { it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderApp, fakeApi } from './utils.tsx';
import * as photo from '../src/core/photo.ts';

const file = new File(['x'], 'a.png', { type: 'image/png' });

it('põe e tira a foto do perfil', async () => {
  vi.spyOn(photo, 'shrinkPhoto').mockResolvedValue('data:foto');
  const { api } = renderApp({ initialPath: '/ajustes' });
  await userEvent.upload(await screen.findByLabelText('Foto de perfil'), file);
  expect(api.setPhoto).toHaveBeenCalledWith('data:foto');
  await waitFor(() => expect(document.querySelector('.avatar img')).toHaveAttribute('src', '/api/v1/images/eu'));
  await userEvent.click(screen.getByRole('button', { name: 'Remover foto de perfil' }));
  expect(api.setPhoto).toHaveBeenLastCalledWith(null);
});

it('põe a foto de um bot; arquivo ruim avisa', async () => {
  const shrink = vi.spyOn(photo, 'shrinkPhoto').mockRejectedValueOnce(new Error('ruim')).mockResolvedValue('data:foto');
  const bot = { id: 7, name: 'Loja', avatar: null, muted: false, default_priority: 'normal', delivery_mode: 'polling', alarm: false };
  const api = fakeApi({ bots: { list: vi.fn(async () => [bot]) } as any });
  renderApp({ initialPath: '/bots', api });
  const input = await screen.findByLabelText('Foto de Loja');
  await userEvent.upload(input, file);
  expect(await screen.findByRole('alert')).toHaveTextContent('Tente outra');
  await userEvent.upload(input, file);
  await waitFor(() => expect(api.bots.update).toHaveBeenCalledWith(7, { photo: 'data:foto' }));
  expect(shrink).toHaveBeenCalledTimes(2);
});
