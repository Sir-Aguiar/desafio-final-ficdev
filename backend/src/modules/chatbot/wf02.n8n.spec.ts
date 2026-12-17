import { readFileSync } from 'node:fs';

type No = { name: string; parameters: { jsCode?: string; jsonBody?: string } };
const workflow = JSON.parse(
  readFileSync(
    new URL('../../../../n8n/workflows/WF-02.json', import.meta.url),
    'utf8',
  ),
) as { nodes: No[] };
const codigo = workflow.nodes.find((n) => n.name === 'Preparar decisão WF-02')!
  .parameters.jsCode!;

type Saida = {
  response: { desfecho: string; mensagem: string; fontes: unknown[] };
};

const trechos = [
  { texto: 'O exame exige pedido.', titulo: 'Manual' },
  { texto: 'Leve o documento.', titulo: 'Guia' },
];

/**
 * Executa o nó de decisão. Nó que não rodou lança erro, como no n8n:
 * `acervo` ausente = sem rota; `gerada` ausente = geração não rodou.
 */
function decidir(nos: { acervo?: object; gerada?: object }) {
  const todos: Record<string, object | undefined> = {
    'Entrada WF-02': {
      classificacao: { servico_codigo: 'SES05' },
      state: {},
    },
    'Buscar trechos homologados': { sources: [] },
    'Buscar no acervo': nos.acervo,
    'Gerar resposta': nos.gerada,
  };
  // oxlint-disable-next-line typescript/no-implied-eval
  const executar = new Function('$', '$input', codigo) as (
    $: (nome: string) => object,
    $input: object,
  ) => [{ json: Saida }];
  return executar(
    (nome) => {
      const json = todos[nome];
      if (!json) throw new Error('Nó não executado.');
      return { first: () => ({ json }) };
    },
    { first: () => ({ json: {} }) },
  )[0].json.response;
}

describe('WF-02: dúvida com o acervo', () => {
  it('usa a resposta gerada, com a fonte, e não o trecho cru', () => {
    const resposta = decidir({
      acervo: { trechos },
      gerada: {
        ok: true,
        mensagem: 'Leve o pedido.\n\nFonte: Manual',
      },
    });

    expect(resposta).toMatchObject({
      desfecho: 'ORIENTACAO_COM_FONTE',
      mensagem: 'Leve o pedido.\n\nFonte: Manual',
    });
  });

  it.each([
    ['sem chave ou erro', { ok: false }],
    ['falha da chamada', { error: 'status 503' }],
    ['geração que não rodou', undefined],
  ])('com %s mantém o trecho cru e a fonte', (_nome, gerada) => {
    const resposta = decidir({ acervo: { trechos }, gerada });

    expect(resposta).toMatchObject({
      desfecho: 'ORIENTACAO_COM_FONTE',
      mensagem: 'O exame exige pedido.\n\nFonte: Manual',
    });
  });

  it('no trecho cru, cita a página gravada na origem', () => {
    const resposta = decidir({
      acervo: {
        trechos: [
          {
            texto: 'O exame exige pedido.',
            titulo: 'Manual',
            origem: { pagina: 3 },
          },
        ],
      },
      gerada: { ok: false },
    });
    expect(resposta.mensagem).toBe(
      'O exame exige pedido.\n\nFonte: Manual (Página 3)',
    );
  });

  it.each([{ trechos: [] }, { error: 'status 503' }, undefined])(
    'sem trecho ou sem a rota mantém a resposta anterior',
    (acervo) => {
      expect(decidir({ acervo, gerada: { ok: false } }).desfecho).toBe(
        'ORIENTACAO_SEM_TRECHO_HOMOLOGADO',
      );
    },
  );

  it('busca até 5 trechos e envia só pergunta e trechos à geração', () => {
    const busca = workflow.nodes.find((n) => n.name === 'Buscar no acervo')!;
    const geracao = workflow.nodes.find((n) => n.name === 'Gerar resposta')!;
    expect(busca.parameters.jsonBody).toContain('limite: 5');
    expect(geracao.parameters.jsonBody).not.toMatch(/state|sessao|session/);
    expect(geracao.parameters.jsonBody).toContain('trechos');
  });
});
