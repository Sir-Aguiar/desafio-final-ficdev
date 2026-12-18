import { Situacao } from '../../generated/prisma/enums.js';
import { dicionarioV1 } from './dto/dicionario.js';

// F-70: o dicionário e o enum do banco não podem divergir em silêncio.
describe('paridade dicionário x enum Situacao', () => {
  it('tem exatamente os mesmos estados', () => {
    const dicionario = [...dicionarioV1.shape.situacao.options].sort();
    const banco = Object.values(Situacao).sort();
    const faltamNoDicionario = banco.filter((s) => !dicionario.includes(s));
    const sobramNoDicionario = dicionario.filter((s) => !banco.includes(s));
    expect({ faltamNoDicionario, sobramNoDicionario }).toEqual({
      faltamNoDicionario: [],
      sobramNoDicionario: [],
    });
  });
});
