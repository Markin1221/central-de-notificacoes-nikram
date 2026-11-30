import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderApp } from './utils.tsx';

describe('app', () => {
  it('sem sessão mostra a tela de entrar', async () => {
    renderApp({ initialPath: '/', me: null });
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
  });
  it('tema A define as variáveis do mockup', () => {
    const css = readFileSync(resolve(__dirname, '../src/ui/theme/a.css'), 'utf8');
    expect(css).toContain('--bg: #08110D');
    expect(css).toContain('--accent: #25D366');
    expect(css).toContain('--radius-card: calc(24px * var(--radius-scale))');
  });
});
void render;
