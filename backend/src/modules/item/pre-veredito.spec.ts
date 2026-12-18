import type { PreVeredito } from './dto/dicionario.js';
import {
  esferaDoDocumento,
  motivosDoPreVeredito,
  motorLocal,
  naoSabe,
  podeUsarIa,
} from './pre-veredito.js';

const agora = new Date('2026-12-17T12:00:00Z');
const estadual: PreVeredito['fontes'] = [
  { documento_id: 'd1', titulo: 'Protocolo SES', esfera: 'ESTADUAL' },
];
const base = {
  denuncia: false,
  solicitacao: true,
  detalhe: 'Exemplol',
  indicacao: 'Inicial',
  fontes: estadual,
};

describe('pré-veredito local', () => {
  it('completo e com indicação: VIAVEL sem flag', () => {
    const r = motorLocal(base, agora);
    expect(r).toMatchObject({
      sugestao: 'VIAVEL',
      informacoes_incompletas: false,
      motivos_incompletos: [],
      origem: 'LOCAL',
    });
  });

  it.each([
    ['sem acervo', { ...base, fontes: [] }, ['a']],
    [
      'só nacional',
      {
        ...base,
        fontes: [
          { documento_id: 'd', titulo: 'MS', esfera: 'NACIONAL' as const },
        ],
      },
      ['b'],
    ],
    ['não sei', { ...base, detalhe: 'Não sei' }, ['c']],
    [
      'sem acervo e não sei',
      { ...base, fontes: [], indicacao: 'não sei' },
      ['a', 'c'],
    ],
    ['conflito', { ...base, conflito: true }, ['d']],
    ['falha', { ...base, fontes: null }, ['e']],
    ['denúncia', { ...base, denuncia: true, fontes: [] }, ['f']],
  ])('%s: motivos %j', (_nome, entrada, motivos) => {
    expect(motivosDoPreVeredito(entrada)).toEqual(motivos);
  });

  it('sem conclusão: NAO_VIAVEL com "informações insuficientes" e flag', () => {
    const r = motorLocal({ ...base, fontes: [] }, agora);
    expect(r.sugestao).toBe('NAO_VIAVEL');
    expect(r.informacoes_incompletas).toBe(true);
    expect(r.analise).toContain('Informações insuficientes');
  });

  it('falha deixa o veredito em branco só nesse caso', () => {
    expect(motorLocal({ ...base, fontes: null }, agora).sugestao).toBeNull();
    expect(motorLocal({ ...base, denuncia: true }, agora).sugestao).toBe(
      'NAO_VIAVEL',
    );
  });

  it('manifestação não tem motivo c', () => {
    expect(
      motivosDoPreVeredito({
        ...base,
        solicitacao: false,
        detalhe: null,
        indicacao: null,
      }),
    ).toEqual([]);
  });

  it('só chama a IA quando nada além da fonte nacional falta', () => {
    expect(podeUsarIa([])).toBe(true);
    expect(podeUsarIa(['b'])).toBe(true);
    expect(podeUsarIa(['a'])).toBe(false);
    expect(podeUsarIa(['c', 'b'])).toBe(false);
  });

  it('reconhece a esfera pelo documento', () => {
    expect(esferaDoDocumento(['Estadual'], null)).toBe('ESTADUAL');
    expect(esferaDoDocumento([], 'CIB/MT')).toBe('ESTADUAL');
    expect(esferaDoDocumento([], 'Ministério da Saúde')).toBe('NACIONAL');
    expect(esferaDoDocumento(['federal'], 'SES')).toBe('NACIONAL');
    expect(esferaDoDocumento([], null)).toBe('NAO_INFORMADA');
  });

  it('entende "não sei"', () => {
    for (const v of ['não sei', 'Nao sei', ' NÃO SEI ', 'ns', '', null])
      expect(naoSabe(v)).toBe(true);
    expect(naoSabe('Exemplol')).toBe(false);
  });
});
