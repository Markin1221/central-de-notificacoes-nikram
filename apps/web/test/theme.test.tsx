import { describe, it, expect, vi } from 'vitest';
import { defaultLayout, parseLayout } from '@central/shared';
import { applyLayout } from '../src/theme/engine.ts';
import { contrast, onAccentText } from '../src/theme/contrast.ts';
import { useLayout } from '../src/theme/store.ts';
import { fakeApi } from './utils.tsx';

describe('motor de tema', () => {
  it('aplica preset B com glow e fonte uma vez só', () => {
    const root = document.documentElement;
    applyLayout(defaultLayout('B'), root);
    applyLayout(defaultLayout('B'), root);
    expect(root.style.getPropertyValue('--accent')).toBe('#7C5CFF');
    expect(root.dataset.preset).toBe('B');
    expect(root.dataset.glow).toBe('true');
    expect(document.querySelectorAll('link[data-preset-font="B"]')).toHaveLength(1);
  });
  it('destaque claro troca o texto para preto', () => {
    applyLayout(parseLayout({ preset: 'A', theme: { accent: '#FFE14D' } }));
    expect(document.documentElement.style.getPropertyValue('--on-accent')).toBe('#000000');
    expect(onAccentText('#1A237E')).toBe('#FFFFFF');
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });
  it('escala de fonte e cantos viram variáveis', () => {
    applyLayout(parseLayout({ theme: { fontScale: 1.2, radius: 0.5 } }));
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1.2');
    expect(document.documentElement.style.getPropertyValue('--radius-scale')).toBe('0.5');
  });
  it('store: efetivo = aparelho > conta > padrão; load busca do servidor', async () => {
    const api = fakeApi({ layout: { get: vi.fn(async () => ({ account: parseLayout({ preset: 'B' }), device: null })) } as any });
    await useLayout.getState().load(api);
    expect(useLayout.getState().effective().preset).toBe('B');
    useLayout.setState({ device: parseLayout({ preset: 'C' }) });
    expect(useLayout.getState().effective().preset).toBe('C');
  });
});
