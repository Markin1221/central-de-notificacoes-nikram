import { describe, it, expect } from 'vitest';
import { parseLayout, defaultLayout, PRESETS } from '../src/index.ts';

describe('LayoutConfig', () => {
  it('lixo vira padrão A', () => {
    expect(parseLayout(null)).toEqual(defaultLayout('A'));
    expect(parseLayout('x')).toEqual(defaultLayout('A'));
  });
  it('só preset B completa com padrão B', () => {
    const c = parseLayout({ preset: 'B' });
    expect(c).toEqual(defaultLayout('B'));
    expect(c.nav).toBe('auto');
  });
  it('limita valores e ignora cor inválida', () => {
    const c = parseLayout({ preset: 'C', theme: { fontScale: 9, radius: 0, accent: 'vermelho', density: 'x' } });
    expect(c.theme.fontScale).toBe(1.3);
    expect(c.theme.radius).toBe(0.5);
    expect(c.theme.accent).toBeUndefined();
    expect(c.theme.density).toBe('normal');
  });
  it('migra versão 0 e mantém campos válidos', () => {
    const c = parseLayout({ version: 0, preset: 'B', theme: { accent: '#ff0000' }, home: { sections: ['stats', 'pending', 'lixo'], hidden: ['conversations'] } });
    expect(c.version).toBe(1);
    expect(c.theme.accent).toBe('#FF0000');
    expect(c.home.sections).toEqual(['stats', 'pending', 'conversations']);
    expect(c.home.hidden).toEqual(['conversations']);
  });
  it('presets têm os valores do canvas', () => {
    expect(PRESETS.A.tokens['--accent']).toBe('#25D366');
    expect(PRESETS.B.tokens['--accent']).toBe('#7C5CFF');
    expect(PRESETS.B.defaultNav).toBe('rail');
    expect(PRESETS.C.tokens['--accent']).toBe('#FFB547');
    expect(PRESETS.C.effects.depth).toBe(true);
  });
});

describe('balões', () => {
  it('padrão é sem bolha e cor inválida é descartada', () => {
    expect(parseLayout({}).theme.bubble).toBe('flat');
    expect(parseLayout({ theme: { bubble: 'xyz', bubbleColor: 'azul' } }).theme).toMatchObject({ bubble: 'flat' });
    expect(parseLayout({ theme: { bubbleColor: 'azul' } }).theme.bubbleColor).toBeUndefined();
    expect(parseLayout({ theme: { bubble: 'shape', bubbleColor: '#3a7bd5' } }).theme).toMatchObject({ bubble: 'shape', bubbleColor: '#3A7BD5' });
  });
});
