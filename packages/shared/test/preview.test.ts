import { it, expect } from 'vitest';
import { messagePreview } from '../src/index.ts';

it('prévia sem marcas de formatação', () => {
  const md = (text: string) => messagePreview({ text, parse_mode: 'Markdown' });
  expect(md('CPU em **92%** no `vps_01_sp`, [ver log](https://x.com) *agora*')).toBe('CPU em 92% no vps_01_sp, ver log agora');
  expect(md('# Título\n2 * 3 * 4')).toBe('Título\n2 * 3 * 4');
  expect(messagePreview({ text: '<b>1 &lt; 2</b>', parse_mode: 'HTML' })).toBe('1 < 2');
  expect(messagePreview({ text: '**cru**' })).toBe('**cru**');
  expect(messagePreview({ text: '', photo: { id: 'a', mime: 'image/png', size: 1, width: 1, height: 1 } })).toBe('📷 Foto');
});
