import { describe, expect, it } from 'vitest';
import { pedidoDeDenuncia, pareceDenuncia } from './protecao-denuncia.js';

describe('QA audio: pedidoDeDenuncia (bordas)', () => {
  it.each([
    'Quero fazer uma denúncia.',
    'Gostaria de registrar uma denúncia',
    'Eu quero fazer uma denúncia',
    'quero denunciar',
  ])('pedido puro: %s', (t) => {
    expect(pedidoDeDenuncia(t)).toBe(true);
  });

  it.each([
    'quero denunciar o médico Carlos por maus tratos',
    'quero fazer uma denúncia porque o médico cobra propina',
    'quero fazer uma denúncia sobre abuso no posto de saúde de Sinop hoje cedo',
    'quero denunciar o médico Carlos',
    'sim',
    '',
  ])('nao e pedido puro: %s', (t) => {
    expect(pedidoDeDenuncia(t)).toBe(false);
  });

  it.each([
    'quero fazer uma denúncia contra o doutor João Silva',
    'quero fazer uma denúncia e o médico cobrou dinheiro',
    'quero fazer uma denúncia da enfermeira Maria do posto',
    'quero fazer uma denúncia sobre o diretor Pedro Alves',
  ])('relato, não pedido: %s', (t) => {
    expect(pareceDenuncia(t)).toBe(true);
    expect(pedidoDeDenuncia(t)).toBe(false);
  });
});
