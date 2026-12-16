import { readFileSync } from 'node:fs';

type No = { name: string; parameters: { jsCode?: string } };
const workflow = JSON.parse(
  readFileSync(
    new URL('../../../../n8n/workflows/WF-02.json', import.meta.url),
    'utf8',
  ),
) as { nodes: No[] };
const codigo = workflow.nodes.find((n) => n.name === 'Preparar decisão WF-02')!
  .parameters.jsCode!;

type Saida = { response: { desfecho: string; mensagem: string } };

/** Executa o nó de decisão com o banco sem trecho e a resposta do acervo. */
function decidir(doAcervo: object) {
  const contexto = {
    classificacao: { servico_codigo: 'SES05' },
    state: {},
  };
  const nos: Record<string, object> = {
    'Entrada WF-02': contexto,
    'Buscar trechos homologados': { sources: [] },
  };
  // oxlint-disable-next-line typescript/no-implied-eval
  const executar = new Function('$', '$input', codigo) as (
    $: (nome: string) => object,
    $input: object,
  ) => [{ json: Saida }];
  return executar((nome) => ({ first: () => ({ json: nos[nome] }) }), {
    first: () => ({ json: doAcervo }),
  })[0].json.response;
}

describe('WF-02: dúvida com o acervo', () => {
  it('responde com o trecho e o título da fonte', () => {
    const resposta = decidir({
      trechos: [{ texto: 'O exame exige pedido.', titulo: 'Manual' }],
    });

    expect(resposta).toMatchObject({
      desfecho: 'ORIENTACAO_COM_FONTE',
      mensagem: 'O exame exige pedido.\n\nFonte: Manual',
    });
  });

  it.each([{ trechos: [] }, { error: 'status 503' }])(
    'sem trecho ou sem a rota mantém a resposta anterior',
    (doAcervo) => {
      expect(decidir(doAcervo).desfecho).toBe(
        'ORIENTACAO_SEM_TRECHO_HOMOLOGADO',
      );
    },
  );
});
