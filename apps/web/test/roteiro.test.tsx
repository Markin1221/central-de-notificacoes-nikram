import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Roteiro } from '../src/screens/Roteiro.tsx';
import { useRoteiro } from '../src/roteiro/store.ts';
import { TASKS, timing } from '../src/roteiro/data.ts';
import { resetRememberPlace } from '../src/core/lastPlace.ts';
import { renderApp } from './utils.tsx';

const day = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 10); };

beforeEach(() => {
  localStorage.clear();
  useRoteiro.setState({ status: {}, dates: {}, quests: {} });
  resetRememberPlace();
});

describe('roteiro', () => {
  it('mostra as tarefas de hoje em "Agora"', () => {
    render(<Roteiro now={day('2026-12-09')} />);
    const agora = screen.getByRole('heading', { name: 'Agora' }).parentElement!;
    expect(within(agora).getByText('Instalar e aprender a navegar')).toBeInTheDocument();
    expect(within(agora).getByText('Preparar a pesquisa')).toBeInTheDocument();
    expect(within(agora).queryByText('Casa sem reboco')).not.toBeInTheDocument();
  });

  it('status gira A fazer → Fazendo → Feito e fica salvo no aparelho', async () => {
    render(<Roteiro now={day('2026-12-09')} />);
    const agora = screen.getByRole('heading', { name: 'Agora' }).parentElement!;
    const btn = within(agora).getByRole('button', { name: /Status de Instalar e aprender a navegar/ });
    await userEvent.click(btn);
    expect(btn).toHaveTextContent('Fazendo');
    await userEvent.click(btn);
    expect(within(agora).queryByText('Instalar e aprender a navegar')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Status de Instalar e aprender a navegar: Feito' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('roteiro:v1')!).state.status.b1).toBe('done');
    expect(screen.getByText('1 de 27 feitas')).toBeInTheDocument();
  });

  it('avisa quando passou do prazo e da folga', () => {
    render(<Roteiro now={day('2026-12-14')} />);
    expect(screen.getAllByText(/Passou da folga/).length).toBeGreaterThan(0);
    expect(screen.getByText(/passou da folga: corte escopo/)).toBeInTheDocument();
    expect(timing(TASKS.find((t) => t.id === 'v1')!, 'todo', '2026-12-14')).toBe('atrasada');
  });

  it('na viagem mostra a pausa e esconde as quests', () => {
    render(<Roteiro now={day('2027-01-10')} />);
    expect(screen.getByText(/Pausa: Viagem até sex 15\/01/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Quests de hoje' })).not.toBeInTheDocument();
  });

  it('as 2 primeiras quests fazem o dia ganho', async () => {
    render(<Roteiro now={day('2026-12-09')} />);
    await userEvent.click(screen.getByLabelText('Trabalhar na tarefa do dia'));
    await userEvent.click(screen.getByLabelText('Mostrar algo ou falar com 1 pessoa real'));
    expect(screen.getByText('Dia ganho!')).toBeInTheDocument();
    expect(screen.getByText('Dias ganhos: 1')).toBeInTheDocument();
  });
});

describe('gerenciar tarefas', () => {
  const section = (name: string | RegExp) => screen.getByRole('heading', { name }).parentElement!;
  const card = (sec: HTMLElement, title: string) => within(sec).getByRole('article', { name: title });

  it('adiantar traz uma tarefa futura para "Agora"', async () => {
    render(<Roteiro now={day('2026-12-09')} />);
    const c = card(section('Próximas'), 'Modelagem low-poly básica');
    await userEvent.click(within(c).getByText('Modelagem low-poly básica'));
    await userEvent.click(within(c).getByRole('button', { name: 'Adiantar pra hoje' }));
    expect(within(section('Agora')).getByText('Modelagem low-poly básica')).toBeInTheDocument();
    expect(useRoteiro.getState().dates.b2).toEqual({ start: '2026-12-09', due: '2026-12-16', slack: '2026-12-18' });
  });

  it('adiar 1 semana empurra início, prazo e folga, e dá para voltar', async () => {
    render(<Roteiro now={day('2026-12-09')} />);
    const c = card(section('Agora'), 'Instalar e aprender a navegar');
    await userEvent.click(within(c).getByText('Instalar e aprender a navegar'));
    await userEvent.click(within(c).getByRole('button', { name: 'Adiar 1 semana' }));
    expect(useRoteiro.getState().dates.b1).toEqual({ start: '2026-12-16', due: '2026-12-18', slack: '2026-12-20' });
    expect(within(section('Agora')).queryByText('Instalar e aprender a navegar')).not.toBeInTheDocument();
    const moved = card(section('Roteiro completo'), 'Instalar e aprender a navegar');
    expect(within(moved).getByText(/datas mudadas/)).toBeInTheDocument();
    await userEvent.click(within(moved).getByRole('button', { name: 'Voltar às datas originais' }));
    expect(useRoteiro.getState().dates.b1).toBeUndefined();
    expect(within(section('Agora')).getByText('Instalar e aprender a navegar')).toBeInTheDocument();
  });

  it('deixar de lado tira do roteiro e da contagem; retomar devolve', async () => {
    render(<Roteiro now={day('2026-12-09')} />);
    const c = card(section('Agora'), 'Preparar a pesquisa');
    await userEvent.click(within(c).getByText('Preparar a pesquisa'));
    await userEvent.click(within(c).getByRole('button', { name: 'Deixar de lado' }));
    expect(screen.getByText('0 de 26 feitas')).toBeInTheDocument();
    const lado = section(/Deixadas de lado/);
    expect(within(section('Agora')).queryByText('Preparar a pesquisa')).not.toBeInTheDocument();
    await userEvent.click(within(lado).getByRole('button', { name: 'Retomar' }));
    expect(screen.getByText('0 de 27 feitas')).toBeInTheDocument();
    expect(within(section('Agora')).getByText('Preparar a pesquisa')).toBeInTheDocument();
  });
});

describe('lembrar onde parou', () => {
  it('a aba Roteiro aparece na navegação', async () => {
    renderApp({ initialPath: '/' });
    const nav = (await screen.findAllByRole('navigation', { name: 'Principal' }))[0];
    expect(within(nav).getByRole('link', { name: /Roteiro/ })).toHaveAttribute('href', '/roteiro');
  });

  it('reabrir o app em "/" volta para o Roteiro se era onde estava', async () => {
    localStorage.setItem('central:last-path', '/roteiro');
    renderApp({ initialPath: '/' });
    expect(await screen.findByRole('heading', { name: 'Roteiro' })).toBeInTheDocument();
  });

  it('salva a tela atual', async () => {
    renderApp({ initialPath: '/roteiro' });
    await screen.findByRole('heading', { name: 'Roteiro' });
    expect(localStorage.getItem('central:last-path')).toBe('/roteiro');
  });

  it('não leva para telas de login', async () => {
    localStorage.setItem('central:last-path', '/login');
    renderApp({ initialPath: '/' });
    expect(await screen.findByRole('heading', { name: 'Central' })).toBeInTheDocument();
  });
});
