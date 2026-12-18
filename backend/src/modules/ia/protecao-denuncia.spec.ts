import { pedidoDeDenuncia } from './protecao-denuncia.js';

describe('pedidoDeDenuncia', () => {
  it.each([
    'Quero fazer uma denúncia.',
    'gostaria de registrar uma denuncia',
    'Preciso fazer uma denúncia, por favor',
    'quero denunciar',
  ])('%s é só um pedido', (texto) => {
    expect(pedidoDeDenuncia(texto)).toBe(true);
  });

  it.each([
    'quero fazer uma denúncia: o servidor cobra propina no posto',
    'quero fazer uma denúncia porque o atendente tratou mal minha mãe no hospital da cidade',
    'o servidor fulano cobra propina',
    'como funciona o encaminhamento',
  ])('%s não é só um pedido', (texto) => {
    expect(pedidoDeDenuncia(texto)).toBe(false);
  });
});
