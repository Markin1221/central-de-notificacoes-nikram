import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor, within, act } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { Message } from '@central/shared';
import { renderApp, fakeApi } from './utils.tsx';
import * as photo from '../src/core/photo.ts';
import { upsertMessage } from '../src/core/queries.ts';

const now = Math.floor(Date.now() / 1000);
const m = (id: number, o: Partial<Message> = {}): Message => ({ message_id: id, date: now, text: 'msg ' + id, type: 'conversation', payload: null, priority: 'normal', reply_markup: null, from: { id: 1, is_bot: true, name: 'Deploy bot' }, ...o });
const bots = [{ id: 1, name: 'Deploy bot', avatar: null, muted: false, default_priority: 'normal' as const, delivery_mode: 'webhook' as const }];

function setup(messages: Message[], over: Record<string, unknown> = {}) {
  const api = fakeApi({ messages: vi.fn(async () => messages.slice().reverse()), bots: { list: vi.fn(async () => bots) } as any, ...over });
  return renderApp({ initialPath: '/c/1', api });
}

describe('conversa', () => {
  it('enviar mostra o balão na hora e não duplica quando o evento chega', async () => {
    const mine = m(5, { text: 'roda o teste', from: { id: 9, is_bot: false, name: 'Eu' } });
    const { api, qc } = setup([m(1)], { reply: vi.fn(async () => mine) });
    await screen.findByText('msg 1');
    await userEvent.type(screen.getByLabelText('Mensagem'), 'roda o teste');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(api.reply).toHaveBeenCalledWith(1, 'roda o teste', undefined);
    expect(await screen.findByText('roda o teste')).toBeInTheDocument();
    act(() => upsertMessage(qc, 1, mine));
    await waitFor(() => expect(screen.getAllByText('roda o teste')).toHaveLength(1));
    expect(screen.getByLabelText('Mensagem')).toHaveValue('');
  });

  it('manda foto sem texto, e a foto recebida abre em tela cheia', async () => {
    vi.spyOn(photo, 'shrinkPhoto').mockResolvedValue('data:image/jpeg;base64,AAAA');
    const pic = { id: 'abc', mime: 'image/jpeg', size: 3, width: 800, height: 600 };
    const { api } = setup([m(1, { text: 'gráfico', photo: pic })], { reply: vi.fn(async () => m(6, { text: '', photo: pic, from: { id: 9, is_bot: false, name: 'Eu' } })) });
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir foto: gráfico' }));
    expect(screen.getByRole('dialog', { name: 'Foto' }).querySelector('img')).toHaveAttribute('src', '/api/v1/images/abc');
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    await userEvent.upload(screen.getByLabelText('Escolher foto'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByAltText('Foto que vai ser enviada')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(api.reply).toHaveBeenCalledWith(1, '', undefined, 'data:image/jpeg;base64,AAAA');
    await waitFor(() => expect(screen.queryByAltText('Foto que vai ser enviada')).toBeNull());
  });

  it('Shift+Enter pula linha e Enter envia', async () => {
    const { api } = setup([m(1)], { reply: vi.fn(async () => m(6, { text: 'a\nb', from: { id: 9, is_bot: false, name: 'Eu' } })) });
    await screen.findByText('msg 1');
    const box = screen.getByLabelText('Mensagem');
    await userEvent.type(box, 'a{Shift>}{Enter}{/Shift}b');
    expect(api.reply).not.toHaveBeenCalled();
    expect(box).toHaveValue('a\nb');
    await userEvent.type(box, '{Enter}');
    expect(api.reply).toHaveBeenCalledWith(1, 'a\nb', undefined);
  });

  it('botão callback chama press', async () => {
    const { api } = setup([m(1, { reply_markup: { inline_keyboard: [[{ text: 'Sim', callback_data: 'y' }]] } })]);
    await userEvent.click(await screen.findByRole('button', { name: 'Sim' }));
    expect(api.press).toHaveBeenCalledWith(1, 1, 'y');
  });

  it('abrir marca como lido até a última mensagem', async () => {
    const { api } = setup([m(1), m(2)]);
    await screen.findByText('msg 2');
    await waitFor(() => expect(api.read).toHaveBeenCalledWith(1, 2));
  });

  it('notification não oferece Responder; conversation oferece', async () => {
    setup([m(1, { type: 'notification', text: 'aviso' }), m(2, { text: 'pergunta' })]);
    await userEvent.click(await screen.findByText('aviso'));
    const aviso = screen.getByText('aviso').closest('[data-msg]') as HTMLElement;
    expect(within(aviso).getByRole('button', { name: 'Copiar' })).toBeInTheDocument();
    expect(within(aviso).queryByRole('button', { name: 'Responder' })).toBeNull();
    expect(screen.queryAllByRole('button', { name: 'Responder' })).toHaveLength(0);
    await userEvent.click(screen.getByText('pergunta'));
    const perg = screen.getByText('pergunta').closest('[data-msg]') as HTMLElement;
    await userEvent.click(within(perg).getByRole('button', { name: 'Responder' }));
    expect(screen.getByText(/Respondendo a/)).toBeInTheDocument();
    expect(screen.getByLabelText('Mensagem')).toHaveFocus();
  });

  it('texto gigante sem espaços quebra e muitos botões ficam com 44px+', async () => {
    const rows = Array.from({ length: 8 }, (_, i) => [{ text: 'Opção ' + i, callback_data: 'o' + i }]);
    setup([m(1, { text: 'x'.repeat(5000), reply_markup: { inline_keyboard: rows } })]);
    const text = await screen.findByText('x'.repeat(5000));
    expect(text).toHaveStyle({ overflowWrap: 'anywhere' });
    for (const b of screen.getAllByRole('button', { name: /Opção/ })) expect(b).toHaveClass('kb-btn');
  });

  it('mostra separador de dia e prioridade alta', async () => {
    setup([m(1, { priority: 'high', text: 'urgente' })]);
    expect(await screen.findByText('Hoje')).toBeInTheDocument();
    expect(screen.getByText(/Alta prioridade/)).toBeInTheDocument();
  });

  it('muda a prioridade de uma mensagem do bot pelo app', async () => {
    const { api } = setup([m(1, { text: 'disco cheio' })]);
    await userEvent.click(await screen.findByText('disco cheio'));
    const grp = screen.getByRole('group', { name: 'Prioridade' });
    expect(within(grp).getByRole('button', { name: 'Normal' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(grp).getByRole('button', { name: 'Alta' }));
    expect(api.setPriority).toHaveBeenCalledWith(1, 1, 'high');
  });
});
