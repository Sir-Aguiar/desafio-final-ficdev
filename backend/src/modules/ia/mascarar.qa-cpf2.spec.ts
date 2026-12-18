// QA ciclo 2: variações do CPF e itens que não podem ser mascarados. `it.fails` = limitação aceita e documentada (docs/decisoes.md).
import { describe, expect, it } from 'vitest';
import { mascararCpf } from './mascarar.js';

describe('mascararCpf, QA ciclo 2', () => {
  it.each(['529.982.247 - 25', '529,982,247,25', '529/982/247/25', '5 2 9 9 8 2 2 4 7 2 5', '529_982_247_25', 'cpf: 529 . 982 . 247 - 25, ok'])('mascara %s', (t) => {
    expect(mascararCpf(t)).toContain('[CPF]');
  });
  it.each(['(65) 99999-1234', '+55 65 99999-1234', 'MT-2026-0000123', 'em 12/05/2024 as 10:30', '529.982.247-26'])('preserva %s', (t) => {
    expect(mascararCpf(t)).toBe(t);
  });
  it.each(['529;982;247;25', '529|982|247|25', '529+982+247+25', '529​.982​.247​-25', '５２９．９８２．２４７－２５'])('mascara (QA-CPF2-05): %s', (t) => {
    expect(mascararCpf(t)).toContain('[CPF]');
    expect(mascararCpf(t)).not.toMatch(/\d{3}/);
  });
  // Limitação aceita: mais de 4 caracteres entre os grupos e grupos 2+4+5 / 2+5+4 (parecem telefone).
  it.fails.each(['529  .  982  .  247  -  25', '52 9982 24725', '52 99822 4725'])('limitação aceita: %s', (t) => {
    expect(mascararCpf(t)).toContain('[CPF]');
  });
});
