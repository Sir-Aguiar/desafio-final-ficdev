import { fraseConfere, normalizarFrase } from './veredito-confirmacao.js';

describe('frase de confirmação', () => {
  it('ignora caixa, acento e espaços', () => {
    expect(normalizarFrase('  Confirmo   APTIDÃO ')).toBe('confirmo aptidao');
    expect(fraseConfere('VIAVEL', 'Confirmo APTIDAO ')).toBe(true);
    expect(fraseConfere('NAO_VIAVEL', 'confirmo   inaptidão')).toBe(true);
  });

  it.each([
    ['VIAVEL', 'confirmo inaptidão'],
    ['NAO_VIAVEL', 'confirmo aptidão'],
    ['VIAVEL', 'Confirmo a aptidão'],
    ['VIAVEL', 'confirmo apto'],
    ['VIAVEL', 'confirmo'],
    ['VIAVEL', ''],
    ['NAO_VIAVEL', 'confirmo inapto'],
  ] as const)('recusa %s com "%s"', (veredito, frase) => {
    expect(fraseConfere(veredito, frase)).toBe(false);
  });
});
