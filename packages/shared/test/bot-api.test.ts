import { describe, it, expect } from 'vitest';
import { makeSendMessageSchema } from '../src/index.ts';

const schema = makeSendMessageSchema(4096);

describe('SendMessageParams', () => {
  it('aceita texto com emoji e aplica defaults', () => {
    const r = schema.parse({ text: 'Olá 🚀' });
    expect(r.text).toBe('Olá 🚀');
    expect(r.type).toBe('conversation');
    expect(r.priority).toBe('normal');
  });
  it('rejeita texto vazio, ausente ou longo demais', () => {
    expect(schema.safeParse({ text: '' }).success).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ text: 'a'.repeat(4097) }).success).toBe(false);
  });
  it('rejeita callback_data com mais de 64 bytes', () => {
    const r = schema.safeParse({ text: 'x', reply_markup: { inline_keyboard: [[{ text: 'a', callback_data: 'é'.repeat(33) }]] } });
    expect(r.success).toBe(false);
  });
  it('aceita teclado inline válido', () => {
    const r = schema.parse({ text: 'x', reply_markup: { inline_keyboard: [[{ text: 'Sim', callback_data: 'y' }]] } });
    expect(r.reply_markup?.inline_keyboard[0][0].text).toBe('Sim');
  });
});
