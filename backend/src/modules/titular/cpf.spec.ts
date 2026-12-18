import { readFileSync } from 'node:fs';
import { cpfValido, mascaraDoCpf, normalizarCpf } from './cpf.js';

const casos = JSON.parse(
  readFileSync(new URL('./cpf-casos.json', import.meta.url), 'utf8'),
) as {
  validos: { entrada: string; digitos: string }[];
  invalidos: { entrada: string; motivo: string }[];
  mascaramento: { casos: string[] };
  preservar: { casos: string[] };
};

describe('CPF (F-101)', () => {
  it.each(casos.validos)(
    'aceita "$entrada" e normaliza para só dígitos',
    (c) => {
      expect(normalizarCpf(c.entrada)).toBe(c.digitos);
    },
  );

  it.each(casos.invalidos)('rejeita "$entrada" ($motivo)', (c) => {
    expect(normalizarCpf(c.entrada)).toBeNull();
  });

  it('rejeita todas as sequências repetidas de 000...0 a 999...9', () => {
    for (let d = 0; d <= 9; d++)
      expect(cpfValido(String(d).repeat(11))).toBe(false);
  });

  it('confere os dois dígitos verificadores', () => {
    expect(cpfValido('52998224725')).toBe(true);
    expect(cpfValido('52998224724')).toBe(false);
    expect(cpfValido('52998224735')).toBe(false);
  });

  it('a máscara mostra só os dois últimos dígitos', () => {
    expect(mascaraDoCpf('52998224725')).toBe('***.***.***-25');
    expect(mascaraDoCpf('52998224725')).not.toContain('529');
  });
});

describe('pontuação final', () => {
  it('aceita ponto final e afins depois do CPF', () => {
    expect(normalizarCpf(' 529.982.247-25. ')).toBe('52998224725');
    expect(normalizarCpf('52998224725!')).toBe('52998224725');
    expect(normalizarCpf('529.982.247-2.')).toBeNull();
  });
});
