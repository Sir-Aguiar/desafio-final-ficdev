import { passoSchema } from './trilha.tipos.js';

const base = {
  chave: 'be.abcdef0123456789.0',
  atendimentoRef: '0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  canal: 'WEB',
  origem: 'BACKEND',
  no: 'CS.PASSO.MENU',
  macroetapa: 'ROTEAMENTO',
  motor: 'REGRA',
  resultado: 'CONCLUIDA',
  versaoFluxo: '1',
};

describe('esquema estrito do passo (F-81)', () => {
  it('aceita o mínimo e aplica padrões', () => {
    const r = passoSchema.parse(base);
    expect(r.duracaoMs).toBe(0);
    expect(r.fontes).toEqual([]);
  });

  it.each([
    ['campo fora do esquema', { texto: 'oi' }],
    ['ocorridoEm vem do servidor', { ocorridoEm: '2026-12-27T00:00:00Z' }],
    ['texto livre no nó', { no: 'quero uma consulta' }],
    ['texto livre na decisão', { decisao: 'o cidadão pediu exame' }],
    ['telefone no código de erro', { codigoErro: '65999990000' }],
    ['canal desconhecido', { canal: 'SMS' }],
    ['tokens sem OpenAI', { tokensEntrada: 1, tokensSaida: 1, custoUsd: 0, modelo: 'm' }],
    ['tentativa maior que o máximo', { tentativa: { atual: 3, maximo: 2 } }],
    ['protocolo inválido', { protocolo: 'abc' }],
    ['chave curta', { chave: 'x' }],
  ])('recusa: %s', (_nome, extra) => {
    expect(passoSchema.safeParse({ ...base, ...extra }).success).toBe(false);
  });

  it('aceita modelo, tokens e custo só juntos e com OpenAI', () => {
    const ok = {
      ...base,
      motor: 'OPENAI',
      modelo: 'gpt-4.1-mini',
      tokensEntrada: 10,
      tokensSaida: 2,
      custoUsd: 0.0001,
    };
    expect(passoSchema.safeParse(ok).success).toBe(true);
    expect(passoSchema.safeParse({ ...ok, tokensSaida: undefined }).success).toBe(false);
    expect(passoSchema.safeParse({ ...base, motor: 'OPENAI' }).success).toBe(true);
  });
});
