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

type Saida = { response: { desfecho: string; mensagem: string } };

/** Executa o nó de decisão com o banco sem trecho e a resposta do acervo. */
function decidir(doAcervo: object) {
  const contexto = {
    classificacao: { servico_codigo: 'SES05' },
    state: {},
  };
  const nos: Record<string, object> = {
    'Entrada WF-02': contexto,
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
  it('responde com o texto redigido e os títulos das fontes', () => {
    const resposta = decidir({
      resposta: 'O exame exige pedido.',
      fontes: [
        { titulo: 'Manual', documentoId: 'a' },
        { titulo: 'Manual', documentoId: 'a' },
        { titulo: 'Portaria', documentoId: 'b' },
      ],
    });

    expect(resposta).toMatchObject({
      desfecho: 'ORIENTACAO_COM_FONTE',
      mensagem: 'O exame exige pedido.\n\nFonte: Manual; Portaria',
    });
  });

  it.each([
    { resposta: null, fontes: [] },
    { trechos: [] },
    { error: 'status 503' },
  ])('sem trecho ou sem a rota mantém a resposta anterior', (doAcervo) => {
    expect(decidir(doAcervo).desfecho).toBe('ORIENTACAO_SEM_TRECHO_HOMOLOGADO');
  });
});

describe('WF-02: pergunta sem serviço identificado', () => {
  function semServico(state: object, text: string) {
    const nos: Record<string, object> = {
      'Entrada WF-02': {
        classificacao: { servico_codigo: 'OUTROS' },
        state,
        text,
        menu: '1. Medicamentos de alto custo',
      },
    };
    // oxlint-disable-next-line typescript/no-implied-eval
    const executar = new Function('$', '$input', codigo) as (
      $: (nome: string) => object,
      $input: object,
    ) => [{ json: { next_state: { pergunta?: string } } }];
    return executar((nome) => ({ first: () => ({ json: nos[nome] }) }), {
      first: () => ({ json: { resposta: null } }),
    })[0].json.next_state;
  }

  it('guarda a pergunta para buscar com ela depois da escolha do serviço', () => {
    expect(semServico({}, 'Qual o horário da farmácia?').pergunta).toBe(
      'Qual o horário da farmácia?',
    );
  });

  it('mantém a primeira pergunta se o cidadão errar a escolha', () => {
    expect(semServico({ pergunta: 'Primeira' }, 'abc').pergunta).toBe(
      'Primeira',
    );
  });
});

describe('WF-02: serviço identificado pelo agente', () => {
  function comAgente(doAcervo: object) {
    const nos: Record<string, object> = {
      'Entrada WF-02': {
        classificacao: { servico_codigo: 'OUTROS' },
        state: {},
        text: 'Qual o horário da farmácia?',
        menu: '1. Medicamentos de alto custo',
      },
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

  it('sem evidência no serviço identificado, não mostra o menu', () => {
    expect(
      comAgente({ resposta: null, fontes: [], servicoCodigo: 'SES01' })
        .desfecho,
    ).toBe('ORIENTACAO_SEM_TRECHO_HOMOLOGADO');
  });

  it('sem serviço identificado, mostra o menu', () => {
    expect(
      comAgente({ resposta: null, fontes: [], servicoCodigo: null }).desfecho,
    ).toBe('CONFIRMAR_ASSUNTO');
  });
});

describe('WF-02: continuação da conversa', () => {
  it('guarda a última pergunta respondida', () => {
    const nos: Record<string, object> = {
      'Entrada WF-02': {
        classificacao: { servico_codigo: 'SES01' },
        state: {},
        text: 'Onde consigo remédio caro?',
        termo_busca: 'Onde consigo remédio caro?',
      },
    };
    // oxlint-disable-next-line typescript/no-implied-eval
    const executar = new Function('$', '$input', codigo) as (
      $: (nome: string) => object,
      $input: object,
    ) => [{ json: { next_state: { ultima_pergunta?: string } } }];
    const estado = executar(
      (nome) => ({ first: () => ({ json: nos[nome] }) }),
      {
        first: () => ({
          json: {
            resposta: 'Pelo SUS.',
            fontes: [{ titulo: 'Manual fictício', documentoId: 'a' }],
            servicoCodigo: 'SES01',
          },
        }),
      },
    )[0].json.next_state;

    expect(estado.ultima_pergunta).toBe('Onde consigo remédio caro?');
  });
});

describe('WF-02: contrato da única chamada de acervo', () => {
  it.each(['WEB', 'WHATSAPP'])(
    'leva canal %s, contexto e cinco trechos à rota',
    (canal) => {
      const no = workflow.nodes.find((n) => n.name === 'Buscar no acervo')!;
      const expressao = no.parameters.jsonBody!.slice(3, -2);
      const contexto = {
        termo_busca: 'Onde encontro orientação terapêutica?',
        classificacao: { servico_codigo: 'SES04' },
        state: { ultima_pergunta: 'Como pedir consulta especializada?' },
        canal,
      };
      // oxlint-disable-next-line typescript/no-implied-eval
      const executar = new Function('$', `return ${expressao}`) as (
        $: () => { first: () => { json: typeof contexto } },
      ) => string;
      expect(
        JSON.parse(executar(() => ({ first: () => ({ json: contexto }) }))),
      ).toEqual({
        pergunta: contexto.termo_busca,
        servicoCodigo: 'SES04',
        contexto: contexto.state.ultima_pergunta,
        canal,
        limite: 5,
      });
    },
  );
});
