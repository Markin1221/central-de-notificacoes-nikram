import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Message } from '@central/shared';
import { formatText, safeUrl } from '../src/plugins/format.ts';
import { getRenderer, registerMessageRenderer, allowsReply } from '../src/plugins/registry.ts';
import '../src/plugins/builtin.tsx';

const msg = (o: Partial<Message> = {}): Message => ({ message_id: 1, date: 0, text: 'oi', type: 'conversation', payload: null, priority: 'normal', reply_markup: null, from: { id: 1, is_bot: true, name: 'B' }, ...o });

describe('formatText', () => {
  it('remove script e handlers em HTML', () => {
    const h = formatText('<b>ok</b><script>alert(1)</script><img src=x onerror=alert(1)>', 'HTML');
    expect(h).toContain('<b>ok</b>');
    expect(h).not.toMatch(/script|onerror|<img/i);
  });
  it('link javascript: vira texto sem href', () => {
    const h = formatText('[x](javascript:alert(1))', 'Markdown');
    expect(h).not.toMatch(/href=.javascript/i);
    const h2 = formatText('<a href="javascript:alert(1)">x</a>', 'HTML');
    expect(h2).not.toMatch(/javascript/i);
  });
  it('markdown básico e links https com target seguro', () => {
    const h = formatText('*negrito* e [site](https://ex.com)', 'Markdown');
    expect(h).toMatch(/<(strong|em)>negrito<\/(strong|em)>/);
    expect(h).toContain('href="https://ex.com"');
    expect(h).toContain('rel="noopener noreferrer"');
  });
  it('sem parse_mode escapa e mantém quebras', () => {
    expect(formatText('<b>a</b>\nb', null)).toBe('&lt;b&gt;a&lt;/b&gt;<br>b');
  });
  it('safeUrl', () => {
    expect(safeUrl('https://a.com/x')).toBe('https://a.com/x');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
  });
});

describe('registry', () => {
  it('tipo desconhecido usa o renderizador padrão e mostra o text', () => {
    const R = getRenderer('grafico');
    render(<R message={msg({ type: 'grafico', text: 'fallback aqui' })} botId={1} />);
    expect(screen.getByText('fallback aqui')).toBeInTheDocument();
  });
  it('registrar um tipo passa a usar o componente', () => {
    registerMessageRenderer('grafico', ({ message }) => <div>GRAFICO {String((message.payload as any).v)}</div>);
    const R = getRenderer('grafico');
    render(<R message={msg({ type: 'grafico', payload: { v: 42 } })} botId={1} />);
    expect(screen.getByText('GRAFICO 42')).toBeInTheDocument();
  });
  it('allowsReply só em conversation', () => {
    expect(allowsReply(msg())).toBe(true);
    expect(allowsReply(msg({ type: 'notification' }))).toBe(false);
  });
});
