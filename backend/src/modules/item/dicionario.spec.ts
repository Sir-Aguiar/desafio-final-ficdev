import { dicionarioSchema, dicionarioV1 } from './dto/dicionario.js';

const inicial = {
  versao_esquema: 1,
  gerado_em: '2026-12-17T14:00:00.000Z',
  protocolo: 'MT-EXEMPLO',
  categoria: 'manifestacoes',
  servico_codigo: 'SES09',
  dados_extraidos: {
    municipio: { valor: 'Sinop', origem: 'ConteudoProcesso.municipio' },
    cpf: null,
  },
  verificacoes: [],
  fontes: [],
  pendencias: [],
  resultado_proposto: null,
  minuta_resposta: null,
  versao: 1,
  situacao: 'RECEBIDO',
  revisao: null,
};

describe('Dicionário de resposta RF10', () => {
  it('lê a versão 1 após serialização JSON', () => {
    const json = JSON.stringify(dicionarioV1.parse(inicial));
    expect(dicionarioSchema.parse(JSON.parse(json))).toEqual(inicial);
  });

  it.each([
    { protocolo: undefined },
    { protocolo: ' ' },
    { categoria: 'outra' },
    { servico_codigo: 'SES11' },
    { versao: 0 },
    { versao_esquema: 2 },
    { dados_extraidos: { cpf: { valor: 'fictício' } } },
    { fontes: [{ titulo: 'Sem referência' }] },
    { pendencias: [{ tipo: 'DADO_AUSENTE' }] },
    { contatoTelefone: 'privado' },
    { situacao: 'RESPONDIDO', minuta_resposta: 'Sem decisão' },
  ])('rejeita %j', (alteracao) => {
    expect(
      dicionarioSchema.safeParse({ ...inicial, ...alteracao }).success,
    ).toBe(false);
  });

  it('exige aprovação da versão exata pelo revisor', () => {
    const resposta = {
      ...inicial,
      versao: 2,
      situacao: 'RESPONDIDO',
      minuta_resposta: 'Resposta',
      revisao: {
        decisao: 'APROVADA',
        responsavel: '60b20609-b984-48dc-87ee-56762fbae81e',
        data: inicial.gerado_em,
        versao_aprovada: 1,
        justificativa: null,
      },
    };
    expect(dicionarioSchema.safeParse(resposta).success).toBe(false);
    resposta.revisao.versao_aprovada = 2;
    expect(dicionarioSchema.safeParse(resposta).success).toBe(true);
    resposta.revisao.responsavel = '';
    expect(dicionarioSchema.safeParse(resposta).success).toBe(false);
  });
});
