import { rotuloPublico, textoPublicavel } from './publicacao.js';

describe('RF10 — projeção pública', () => {
  const item = {
    municipio: 'Sinop',
    contatoNome: 'Pessoa Fictícia',
    relato: 'Relato privado',
    processo: { pendencias: [{ complemento: 'Complemento privado' }] },
  };
  it.each([
    'Pessoa Fictícia, confira a situação',
    'Contato 65 99999-0000',
    'relato PRIVADO',
    'Complemento privado',
    'Texto interno',
    'Você está apto',
    'Atendimento garantido',
    'Tome 10 mg',
  ])('não libera %s', (texto) => {
    expect(textoPublicavel(item, texto, 'Texto interno')).toBe(false);
  });
  it('permite pedido administrativo de receita sem dados privados', () => {
    expect(textoPublicavel(item, 'Informe se tem receita médica.')).toBe(true);
  });
  it('oculta erro, reprovação e aprovação ainda sem publicação', () => {
    expect([
      rotuloPublico.ERRO_PROCESSAMENTO,
      rotuloPublico.EM_CORRECAO,
      rotuloPublico.APROVADO,
    ]).toEqual(Array(3).fill('Em análise'));
  });
});
