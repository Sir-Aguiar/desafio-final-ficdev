// Roda o código dos nós do WF-06 contra o serviço, sem n8n.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { redisFalso } from '../../../test/redis-falso.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import type { ItemService } from '../item/item.service.js';
import {
  cenariosDoWorkflow,
  tiposDeManifestacao,
  tiposDeSolicitacao,
} from '../item/item.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import type { TitularService } from '../titular/titular.service.js';
import { TEXTO_ANEXOS } from './conversa.js';
import { ConversaService, type Duvida } from './conversa.service.js';
import { decisaoDoFluxo, type Orquestrar } from './orquestracao.js';

const TITULAR_REF = '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55';

type No = {
  name: string;
  parameters: { jsCode?: string };
};
type Saida = [{ json: Record<string, unknown> }];
type Entrada = { first: () => { json: unknown } };

const workflow = JSON.parse(
  readFileSync(
    new URL('../../../../n8n/workflows/WF-06.json', import.meta.url),
    'utf8',
  ),
) as { nodes: No[]; settings: Record<string, unknown> };

function executar(
  nome: string,
  entrada: unknown,
  pedido?: unknown,
  webhook?: unknown,
) {
  const codigo = workflow.nodes.find((n) => n.name === nome)!.parameters
    .jsCode!;
  const no = (json: unknown): Entrada => ({ first: () => ({ json }) });
  // oxlint-disable-next-line typescript/no-implied-eval
  const rodar = new Function('$input', '$', codigo) as (
    $input: Entrada,
    $: (nome: string) => Entrada,
  ) => Saida;
  return rodar(no(entrada), (nomeDoNo) =>
    no(nomeDoNo === 'Webhook da conversa' ? webhook : pedido),
  )[0].json;
}

type Classificar = (corpo: {
  canal: string;
  texto: string;
}) => Promise<unknown>;

function montar(
  classificar: Classificar = async () => ({ ok: true, assunto: 'outro' }),
  canal: 'WHATSAPP' | 'WEB' = 'WHATSAPP',
) {
  const classificarFalso = vi.fn(classificar);
  const redis = redisFalso();
  const itens = {
    disponivel: vi.fn(async () => true),
    registrar: vi.fn(async () => 'MT-ABC'),
    consultar: vi.fn(async () => ({
      situacao: 'Em análise',
      atualizadoEm: new Date(),
      pendencias: [],
      minuta_resposta: null,
    })),
  };
  // SES04: `anexado.valor` diz se a coleta tem imagem de encaminhamento guardada.
  const anexado = { valor: false };
  const anexos = {
    temEncaminhamentoDaColeta: vi.fn(async () => anexado.valor),
    temEncaminhamentoDaOperacao: vi.fn(async () => anexado.valor),
    vincular: vi.fn(async () => undefined),
    descartar: vi.fn(async () => undefined),
  };
  const servico = new ConversaService(
    redis as unknown as RedisService,
    itens as unknown as ItemService,
    anexos as unknown as AnexoService,
    undefined,
    {
      obterOuCriar: async () => ({
        ref: TITULAR_REF,
        mascara: '***.***.***-25',
      }),
      buscarPorCpf: async () => ({
        ref: TITULAR_REF,
        mascara: '***.***.***-25',
      }),
    } as unknown as TitularService,
  );
  const duvida = vi.fn<Duvida>(async () => 'resposta do acervo');
  let n = 0;
  const enviar = (
    texto: string | null,
    { sessao = 'a', id = String(++n) } = {},
  ) => {
    const semCpf: Orquestrar = async ({ conversa, registroDisponivel }) => {
      let corpo: Record<string, unknown> = {
        sessao,
        texto,
        conversa,
        novo_id: randomUUID(),
        tipos: {
          solicitacao: tiposDeSolicitacao,
          manifestacao: tiposDeManifestacao,
        },
        cenarios: cenariosDoWorkflow(),
        canal,
        limite_texto: 500,
        registro_disponivel: registroDisponivel,
      };
      let pedido = executar('Aplicar regras', { body: corpo });
      // Segunda passagem: a OpenAI classificou (ou falhou) e as regras decidem.
      const classificacao = pedido.ferramenta as
        { nome: string; corpo: { canal: string; texto: string } } | undefined;
      if (classificacao?.nome === 'classificar') {
        const saida = await classificarFalso(classificacao.corpo).catch(() => ({
          error: 'falha',
        }));
        const volta = executar('Compor resposta', saida, pedido, {
          body: corpo,
        });
        corpo = (volta as { body: Record<string, unknown> }).body;
        pedido = executar('Aplicar regras', { body: corpo });
      }
      const ferramenta = pedido.ferramenta as
        { nome: string; protocolo?: string } | undefined;
      if (!ferramenta) return decisaoDoFluxo.parse(pedido);
      const saida =
        ferramenta.nome === 'registrar'
          ? await servico
              .registrarConfirmado(sessao)
              .then((p) => (p ? { protocolo: p } : { limite: true }))
          : {
              mensagem: await servico.consultar(sessao, ferramenta.protocolo!),
            };
      return decisaoDoFluxo.parse(executar('Compor resposta', saida, pedido));
    };
    // O WF-06 desta branch ainda não tem a etapa do CPF (T2). O teste injeta o titular
    // que a etapa deixaria no estado, para o registro (que exige CPF) seguir valendo.
    const orquestrar: Orquestrar = async (contexto) => {
      const decisao = await semCpf(contexto);
      const { fluxo, tipo } = decisao.conversa;
      return fluxo && tipo !== 'Denúncia'
        ? {
            ...decisao,
            conversa: {
              ...decisao.conversa,
              titularRef: TITULAR_REF,
              cpfStatus: 'INFORMADO' as const,
            },
          }
        : decisao;
    };
    return servico.responder(
      sessao,
      id,
      texto,
      duvida,
      orquestrar,
      canal === 'WEB' ? undefined : `destino-${sessao}`,
      { web: canal === 'WEB' },
    );
  };
  const conversar = async (...textos: string[]) => {
    let resposta = '';
    for (const texto of textos) resposta = await enviar(texto);
    return resposta;
  };
  const reclamacao = ['quero fazer uma reclamação', 'sim', 'sim'];
  return {
    redis,
    itens,
    anexado,
    anexos,
    servico,
    duvida,
    enviar,
    conversar,
    reclamacao,
    classificar: classificarFalso,
  };
}

describe('conversa sem menu (WF-06)', () => {
  afterEach(() => vi.useRealTimers());

  it('o aviso de anexos e áudio do WF-06 é o mesmo do serviço e diz quando o áudio vai à OpenAI', () => {
    const codigo = workflow.nodes.find((n) => n.name === 'Aplicar regras')!
      .parameters.jsCode!;
    expect(codigo).toContain(TEXTO_ANEXOS);
    expect(TEXTO_ANEXOS).toContain('enviado à OpenAI');
    expect(TEXTO_ANEXOS).toContain('nunca vai a serviço externo');
  });

  it('não grava execuções no n8n', () => {
    expect(workflow.settings).toMatchObject({
      saveDataErrorExecution: 'none',
      saveDataSuccessExecution: 'none',
      saveManualExecutions: false,
      saveExecutionProgress: false,
    });
  });

  it('saúda com o aviso e sem menu', async () => {
    const resposta = await montar().enviar('oi');
    expect(resposta).toContain('Como posso ajudar?');
    expect(resposta).toContain('assistente virtual');
    expect(resposta).toContain('OpenAI');
    expect(resposta).not.toMatch(/prot[oó]tipo|fict[ií]c|homologa/i);
    expect(resposta).not.toContain('1.');
  });

  it('avisa do provedor externo de IA na primeira mensagem e não chama a OpenAI antes', async () => {
    const { enviar, classificar } = montar();
    const resposta = await enviar('o posto me tratou mal ontem');
    expect(resposta).toContain('OpenAI');
    expect(resposta).toContain('o relato não vai à IA');
    expect(classificar).not.toHaveBeenCalled();
  });

  it('pergunta à OpenAI só o texto da conversa e segue pelas regras', async () => {
    const { conversar, classificar, itens } = montar(async () => ({
      ok: true,
      assunto: 'manifestacao',
      tipo: 'Reclamação',
    }));
    await conversar('oi');
    await expect(conversar('horário da farmácia')).resolves.toContain(
      'registrar: reclamação. É isso?',
    );
    expect(classificar).toHaveBeenCalledOnce();
    expect(classificar).toHaveBeenCalledWith({
      canal: 'WHATSAPP',
      texto: 'horário da farmácia',
    });
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it('ignora da OpenAI cenário ou tipo fora das listas e nunca aceita denúncia', async () => {
    const { conversar } = montar(async () => ({
      ok: true,
      assunto: 'manifestacao',
      tipo: 'Denúncia',
    }));
    await conversar('oi');
    const resposta = await conversar('horário da farmácia');
    expect(resposta).toContain('registrar uma manifestação. É isso?');
  });

  it('texto que parece denúncia não vai à OpenAI', async () => {
    const { conversar, classificar } = montar();
    await conversar('oi');
    await expect(
      conversar('o diretor desvia remédios do posto'),
    ).resolves.toContain('registrar: denúncia. É isso?');
    expect(classificar).not.toHaveBeenCalled();
  });

  it.each([
    'O atendente pediu cinquenta reais para liberar minha guia.',
    'O chefe fica com os remédios da fila.',
    'Onde registro que o gerente da unidade põe só familiares na fila?',
    'Como agendo consulta se o funcionário só marca para quem dá cesta de presente?',
  ])(
    'não envia possível relato à IA com dúvida ou assunto aberto: %j',
    async (relato) => {
      const { conversar, classificar, duvida } = montar();
      await conversar('oi', relato, 'não', 'tirar uma dúvida', relato);
      expect(classificar).not.toHaveBeenCalled();
      expect(duvida).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['falha da OpenAI', async () => ({ ok: false })],
    ['erro de rede', async () => Promise.reject(new Error('rede'))],
  ] as const)('cai no menu numerado quando há %s', async (_nome, falha) => {
    const { conversar, enviar, servico } = montar(falha);
    await conversar('oi');
    const resposta = await conversar('horário da farmácia');
    expect(resposta).toContain('Não consegui entender sua mensagem agora.');
    expect(resposta).toContain('1. Tirar uma dúvida');
    // A conversa não se perdeu: o número do menu segue valendo.
    await expect(enviar('4')).resolves.toContain('protocolo');
    expect(servico).toBeDefined();
  });

  it('texto longo não entendido: pede resumo curto sem OpenAI e, se não bastar, mostra o menu', async () => {
    const { conversar, classificar } = montar();
    await conversar('oi');
    const pedido = await conversar('a'.repeat(130));
    expect(pedido).toContain('Resuma em uma frase curta');
    expect(pedido).not.toContain('1.');
    const menu = await conversar('xyz abc');
    expect(menu).toContain('1. Tirar uma dúvida');
    expect(classificar).not.toHaveBeenCalled();
  });

  it('cancelar, menu e urgência não chamam a OpenAI', async () => {
    const { conversar, classificar } = montar();
    await conversar('oi', 'cancelar');
    await expect(conversar('estou com falta de ar')).resolves.toContain('192');
    expect(classificar).not.toHaveBeenCalled();
  });

  it('pergunta de dúvida pela OpenAI segue para o workflow de dúvida', async () => {
    const { conversar, duvida } = montar(async () => ({
      ok: true,
      assunto: 'duvida',
    }));
    await conversar('oi');
    await conversar('horário da farmácia');
    expect(duvida).toHaveBeenCalledOnce();
  });

  it('pergunta o assunto sem lista quando não entende', async () => {
    const resposta = await montar().conversar('oi', 'xyz abc');
    expect(resposta).toContain('Não entendi');
    expect(resposta).not.toContain('1.');
  });

  it('confirma o assunto, coleta um dado por vez, registra e pergunta se há algo mais', async () => {
    const { conversar, itens, reclamacao } = montar();
    await expect(conversar(reclamacao[0]!)).resolves.toContain('É isso?');
    await expect(conversar('sim')).resolves.toContain('aceita');
    await expect(conversar('sim')).resolves.toContain('município');
    await conversar('Cuiabá');
    await expect(conversar('Demora no atendimento')).resolves.toContain(
      'Posso registrar?',
    );
    expect(itens.registrar).not.toHaveBeenCalled();
    const final = await conversar('sim');
    expect(final).toContain('MT-ABC');
    expect(final).toContain('algo mais?');
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        sessaoRef: 'a',
        tipo: 'Reclamação',
        municipio: 'Cuiabá',
        relato: 'Demora no atendimento',
      }),
    );
    await expect(conversar('não')).resolves.toContain('finalizado');
  });

  it('pede o tipo da solicitação quando não foi dito e não registra sem confirmação', async () => {
    const { conversar, itens } = montar();
    await expect(
      conversar('preciso de um remédio', 'sim', 'sim'),
    ).resolves.toContain('inicial ou uma renovação');
    await expect(
      conversar(
        'renovação',
        'Sinop',
        'não sei',
        'uso contínuo',
        'Maria Teste',
        'sim',
        'pular',
        'não',
      ),
    ).resolves.toContain('Nada foi registrado');
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it('consulta por protocolo pede o CPF do titular e só então consulta (F-104)', async () => {
    const { conversar, itens } = montar();
    await expect(conversar('quero consultar', 'mt-xyz')).resolves.toContain(
      'CPF do titular',
    );
    expect(itens.consultar).not.toHaveBeenCalled();
    await expect(conversar('529.982.247-25')).resolves.toContain('Em análise');
    expect(itens.consultar).toHaveBeenCalledWith(
      'MT-XYZ',
      'a',
      false,
      TITULAR_REF,
    );
  });

  it('consulta de protocolo antigo: "não tenho" consulta só pelo protocolo', async () => {
    const { conversar, itens } = montar();
    await conversar('quero consultar', 'mt-xyz');
    await expect(conversar('não tenho')).resolves.toContain('Em análise');
    expect(itens.consultar).toHaveBeenCalledWith(
      'MT-XYZ',
      'a',
      false,
      undefined,
    );
  });

  it('encaminha a dúvida, mas nunca o texto de uma coleta', async () => {
    const { conversar, duvida, reclamacao } = montar();
    await conversar(...reclamacao, 'Sinop', 'como pode demorar tanto?');
    expect(duvida).not.toHaveBeenCalled();
    await conversar('não', 'como peço remédio?');
    expect(duvida).toHaveBeenCalledOnce();
  });

  it('só orienta sobre serviço fora da lista', async () => {
    const { conversar, itens } = montar();
    await expect(conversar('preciso de uma cirurgia')).resolves.toContain(
      'Nada foi registrado',
    );
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it('o texto de um pedido falado de denúncia abre a coleta de denúncia (áudio seguinte fica local)', async () => {
    const { conversar, servico } = montar();
    await expect(
      conversar('oi', 'quero fazer uma denúncia'),
    ).resolves.toContain('registrar: denúncia');
    await conversar('sim');
    await expect(servico.situacaoParaAnexo('a')).resolves.toBe('denuncia');
    await expect(servico.motorDeAudio('a')).resolves.toBe('LOCAL');
  });

  it('registra denúncia como manifestação sigilosa, sem nome e telefone', async () => {
    const { conversar, itens } = montar();
    await expect(conversar('quero denunciar', 'sim')).resolves.toContain(
      'sigilo é parcial',
    );
    await expect(conversar('sim', 'Cuiabá')).resolves.toContain('3000');
    await expect(
      conversar('Fato fictício em local fictício'),
    ).resolves.toContain('Posso registrar');
    await expect(conversar('sim')).resolves.toContain('Protocolo: MT-ABC');
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ fluxo: 'manifestacao', tipo: 'Denúncia' }),
    );
    expect(
      (itens.registrar.mock.calls as unknown[][])[0]![0],
    ).not.toHaveProperty('contatoTelefone');
  });

  it('interrompe a coleta na urgência', async () => {
    const { conversar, reclamacao } = montar();
    await expect(conversar(...reclamacao, 'quero me matar')).resolves.toContain(
      '188',
    );
  });

  it('não duplica item nem resposta na reentrega', async () => {
    const { conversar, enviar, itens, reclamacao } = montar();
    await conversar(...reclamacao, 'Sinop', 'relato');
    const primeira = await enviar('sim', { id: 'x' });
    await expect(enviar('sim', { id: 'x' })).resolves.toBe(primeira);
    expect(itens.registrar).toHaveBeenCalledOnce();
  });

  it('encerra, avisa e apaga os dados após 10 minutos', async () => {
    vi.useFakeTimers();
    const { conversar, servico, redis, reclamacao } = montar();
    await conversar(...reclamacao, 'Sinop', 'relato');
    const avisar = vi.fn(async (_destino: string, _mensagem: string) => {});
    vi.advanceTimersByTime(9 * 60 * 1000);
    await servico.encerrarInativos(avisar);
    expect(avisar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2 * 60 * 1000);
    await servico.encerrarInativos(avisar);
    await servico.encerrarInativos(avisar);
    expect(avisar).toHaveBeenCalledExactlyOnceWith(
      'destino-a',
      expect.stringContaining('falta de resposta'),
    );
    expect(redis.dados.has('chatbot:wa:conversa:a')).toBe(false);
  });

  it('recomeça se a mensagem chegar depois do prazo, antes do relógio', async () => {
    vi.useFakeTimers();
    const { conversar, itens, reclamacao } = montar();
    await conversar(...reclamacao, 'Sinop', 'relato');
    vi.advanceTimersByTime(11 * 60 * 1000);
    await expect(conversar('sim')).resolves.toContain('falta de resposta');
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it('limita mensagens por número, avisa uma vez e mantém a urgência', async () => {
    const { enviar } = montar();
    for (let i = 0; i < 30; i++) await enviar('oi');
    await expect(enviar('oi')).resolves.toContain('muitas mensagens');
    await expect(enviar('oi')).resolves.toBe('');
    await expect(enviar('socorro')).resolves.toContain('192');
    await expect(enviar('oi', { sessao: 'b' })).resolves.toContain(
      'Como posso ajudar?',
    );
  });

  it('limita a três registros por dia', async () => {
    const { conversar, itens, reclamacao } = montar();
    const registrar = () => conversar(...reclamacao, 'Sinop', 'relato', 'sim');
    for (let i = 0; i < 3; i++) await registrar();
    await expect(registrar()).resolves.toContain('limite de registros');
    expect(itens.registrar).toHaveBeenCalledTimes(3);
  });

  it('não registra pela ferramenta sem resumo aguardando', async () => {
    const { conversar, servico, itens } = montar();
    await conversar('oi');
    await expect(servico.registrarConfirmado('a')).resolves.toBeUndefined();
    expect(itens.registrar).not.toHaveBeenCalled();
  });
});

// QA da E1 (docs/qa.md).
describe('QA E1: defeitos corrigidos', () => {
  it('QA A-3: número escolhido depois da dúvida não encerra', async () => {
    const { conversar, duvida } = montar();
    duvida.mockResolvedValue('Qual serviço? 1. Medicamentos 2. Consultas');

    const resposta = await conversar('como faço para agendar consulta?', '2');

    expect(resposta).not.toContain('Atendimento finalizado');
  });

  it('QA M-6: não nega um registro que já foi gravado', async () => {
    const { conversar, enviar, servico, itens, reclamacao } = montar();
    await conversar(...reclamacao, 'Sinop', 'relato fictício');
    // A ferramenta grava, mas a resposta do n8n se perde.
    await servico.responder(
      'a',
      'perdida',
      'sim',
      async () => '',
      async () => {
        await servico.registrarConfirmado('a');
        throw new Error('tempo esgotado');
      },
    );
    expect(itens.registrar).toHaveBeenCalledOnce();

    expect(await enviar('2')).not.toContain('Nada foi registrado');
  });
});

describe('triagem com contato (E1.1)', () => {
  const ateOMotivo = [
    'preciso de um remédio',
    'sim',
    'sim',
    'inicial',
    'Sinop',
    'Exemplol',
    'uso contínuo',
  ];

  it('avisa que é triagem, pede nome e oferece o número sem passá-lo ao n8n', async () => {
    const { conversar, itens, redis } = montar();
    await expect(conversar('preciso de um remédio', 'sim')).resolves.toContain(
      'não é o pedido formal',
    );
    await expect(
      conversar('sim', 'inicial', 'Sinop', 'Exemplol', 'uso contínuo'),
    ).resolves.toContain('área da secretaria');
    await expect(conversar('não sei')).resolves.toContain('nome da pessoa');
    await expect(conversar('123')).resolves.toContain('nome da pessoa');
    await expect(conversar('Maria Teste')).resolves.toContain('destino-a');
    expect(redis.dados.get('chatbot:wa:conversa:a')).not.toContain(
      '"telefone":"destino-a"',
    );
    await expect(conversar('sim')).resolves.toContain('documento de apoio');
    const resumo = await conversar('pular');
    expect(resumo).toContain('Documento de apoio: pendente');
    expect(resumo).toContain('Nome: Maria Teste');
    expect(resumo).toContain('Telefone: destino-a');
    expect(itens.registrar).not.toHaveBeenCalled();
    await expect(conversar('sim')).resolves.toContain('não é o pedido formal');
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        medicamento: 'Exemplol',
        relato: 'uso contínuo',
        contatoNome: 'Maria Teste',
        contatoTelefone: 'destino-a',
      }),
    );
  });

  it('aceita outro número só com DDD', async () => {
    const { conversar } = montar();
    await conversar(...ateOMotivo, 'Maria Teste');
    await expect(conversar('não')).resolves.toContain('com DDD');
    await expect(conversar('9999-0000')).resolves.toContain('com DDD');
    await expect(conversar('sim')).resolves.toContain('com DDD');
    await expect(conversar('(65) 99999-0000')).resolves.toContain(
      'documento de apoio',
    );
    await expect(conversar('pular')).resolves.toContain(
      'Telefone: 65999990000',
    );
  });

  it('pede os mesmos dados na contingência', async () => {
    const { itens, servico } = montar();
    let n = 0;
    let resposta = '';
    for (const texto of [
      'menu',
      '2',
      '1',
      '1',
      '529.982.247-25',
      '1',
      'Sinop',
      'Exemplol',
      'uso contínuo',
      'Maria Teste',
      '1',
      'pular',
      '1',
    ])
      resposta = await servico.responder(
        'a',
        `c${++n}`,
        texto,
        async () => '',
        async () => {
          throw new Error('fora do ar');
        },
        '5565999990000',
      );
    expect(resposta).toContain('não é o pedido formal');
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        contatoNome: 'Maria Teste',
        contatoTelefone: '5565999990000',
      }),
    );
  });
});

describe('dúvida e urgência', () => {
  it('leva a resposta da pergunta do WF-01 de volta a ele', async () => {
    const { conversar, duvida } = montar();
    duvida.mockResolvedValueOnce({ pergunta: 'Qual serviço?' });
    await expect(conversar('como faço para agendar?')).resolves.toBe(
      'Qual serviço?',
    );
    await expect(conversar('Medicamentos de alto custo')).resolves.toContain(
      'resposta do acervo',
    );
    expect(duvida).toHaveBeenCalledTimes(2);
  });

  it('responde a urgência sem esperar a mensagem anterior', async () => {
    const { conversar, enviar, duvida, redis } = montar();
    let liberar!: (texto: string) => void;
    duvida.mockReturnValueOnce(new Promise((r) => (liberar = r)));
    const lenta = conversar('como faço para pedir?');
    await vi.waitFor(() => expect(duvida).toHaveBeenCalled());
    await expect(enviar('socorro')).resolves.toContain('192');
    liberar('resposta lenta');
    await lenta;
    expect(redis.dados.has('chatbot:wa:conversa:a')).toBe(false);
  });
});

// Ciclo 1 do QA (docs/qa.md).
describe('QA E1.1: defeitos corrigidos', () => {
  it('QA M-9: urgência atrás da trava diz que nada foi registrado', async () => {
    const { conversar, enviar, redis, reclamacao } = montar();
    await conversar(...reclamacao);
    // Outra mensagem do mesmo número ainda em processamento.
    await redis.client.set('chatbot:wa:trava:a', 'outra', 'EX', 30, 'NX');

    expect(await enviar('socorro')).toContain('nada foi registrado');
  });

  it('QA M-10: "sim" vale depois de uma confirmação não entendida', async () => {
    const { conversar } = montar();

    const resposta = await conversar(
      'preciso de um remédio',
      'sim',
      'sim',
      'inicial',
      'Sinop',
      'não sei',
      'motivo fictício',
      'Pessoa Fictícia',
      'sim, pode usar',
      'sim',
      'pular',
    );

    expect(resposta).toContain('Confira:');
  });
});

describe('cenários da Parte 3', () => {
  it.each([
    ['preciso de um exame', 'exame', 'pedido médico'],
    ['preciso de tratamento fora do domicílio', 'tfd', 'indicação médica'],
    ['quero atendimento a domicílio', 'tfd', 'indicação médica'],
    ['preciso de um transplante', 'transplante', 'indicação médica'],
  ])('"%s" registra o cenário %s', async (pedido, cenario, pergunta) => {
    const { conversar, itens } = montar();
    await expect(conversar(pedido, 'sim', 'sim')).resolves.toContain(pergunta);
    await conversar('não sei', 'Sinop', 'item fictício', 'situação fictícia');
    await expect(
      conversar('Pessoa Fictícia', 'sim', 'pular', 'sim'),
    ).resolves.toContain('MT-ABC');
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        cenario,
        tipo: 'Não sei',
        medicamento: 'item fictício',
      }),
    );
  });

  it('SES04: sem a pergunta sim/não; pede o encaminhamento anexado e registra', async () => {
    const { conversar, enviar, itens, anexado } = montar();
    const pergunta = await conversar('quero marcar uma consulta', 'sim', 'sim');
    expect(pergunta).toContain('inicial ou uma renovação');
    expect(pergunta).not.toMatch(/tem encaminhamento|sim, não ou não sei/i);
    // O WF-06 trata o tipo da SES04 como Inicial/Renovação (sem perguntaIndicacao). A resposta de
    // tipo não prova o encaminhamento: isso vale no backend.
    await conversar('Inicial', 'Sinop', 'cardiologia', 'situação fictícia');
    const pedido = await conversar('Pessoa Fictícia', 'sim');
    expect(pedido).toContain('documento de encaminhamento');
    // Dizer que tem o documento não vale sem o arquivo.
    await expect(enviar('tenho encaminhamento')).resolves.toContain(
      'Ainda não recebi o arquivo',
    );
    anexado.valor = true;
    const resumo = await enviar('enviei');
    expect(resumo).toContain('Encaminhamento anexado: sim');
    expect(resumo).not.toContain('Tem encaminhamento');
    await expect(enviar('sim')).resolves.toContain('MT-ABC');
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ cenario: 'consulta' }),
    );
  });

  it('SES04: sem o documento, explica o complemento e registra com a ficha "pendente"', async () => {
    const { conversar, enviar, itens } = montar();
    await conversar('quero marcar uma consulta', 'sim', 'sim');
    await conversar('Inicial', 'Sinop', 'cardiologia', 'situação fictícia');
    await conversar('Pessoa Fictícia', 'sim');
    const resposta = await enviar('não tenho');
    expect(resposta).toContain('informe o CPF do titular e mande a foto do documento');
    expect(resposta).toContain('Encaminhamento anexado: pendente');
    await expect(enviar('sim')).resolves.toContain('MT-ABC');
    expect(itens.registrar).toHaveBeenCalled();
  });

  it('responde a dúvida e oferece a triagem sem pedir dados', async () => {
    const { conversar, duvida, itens } = montar();
    const resposta = await conversar('como marco um exame?');
    expect(resposta).toContain('resposta do acervo');
    expect(resposta).toContain('Quer abrir a triagem de exame?');
    await expect(conversar('não')).resolves.toContain('algo mais?');
    await conversar('quais documentos para o TFD');
    expect(duvida).toHaveBeenCalledTimes(2);
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it('pergunta se é dúvida ou pedido quando não dá para saber', async () => {
    const { conversar } = montar();
    await expect(conversar('transplante')).resolves.toContain(
      'dúvida ou abrir um pedido',
    );
    await expect(conversar('pedido')).resolves.toContain('aceita');
  });

  it.each(['estou com dor no peito', 'falta de ar'])(
    'orienta 192 para "%s"',
    async (frase) => {
      const { conversar, reclamacao } = montar();
      await expect(conversar(...reclamacao, frase)).resolves.toContain('192');
    },
  );

  it.each(['sala com falta de ar condicionado', 'falta de ar-condicionado'])(
    'aceita "%s" como relato',
    async (relato) => {
      const { conversar, reclamacao } = montar();
      await expect(
        conversar(...reclamacao, 'Sinop', relato),
      ).resolves.toContain('Posso registrar?');
    },
  );

  it('mostra o veredito liberado sem a justificativa', async () => {
    const { servico, itens } = montar();
    itens.consultar.mockResolvedValue({
      situacao: 'Respondida',
      atualizadoEm: new Date(),
      pendencias: [],
      minuta_resposta: 'Triagem de documentação: Viável. texto aprovado',
      justificativa: 'interna',
    } as never);
    const resposta = await servico.consultar('a', 'MT-ABC');
    expect(resposta).toContain('Viável');
    expect(resposta).toContain('texto aprovado');
    expect(resposta).not.toContain('interna');
    expect(resposta).toContain('não garante atendimento');
  });
});

// QA da Parte 3 (docs/qa.md).
describe('QA Parte 3: defeitos corrigidos', () => {
  it('QA A-4: dúvida sobre exame com escolha na lista oferece a triagem', async () => {
    const { conversar, duvida } = montar();
    // O WF-01 não reconhece "exame" e devolve a lista de serviços.
    duvida.mockResolvedValueOnce({ pergunta: 'Qual serviço? 3. Exames' });

    const resposta = await conversar('como faço um exame?', '3');

    expect(resposta).toContain('Quer abrir a triagem de exame');
  });

  it('QA M-11: "quero consultar um médico" não vira protocolo', async () => {
    const { conversar } = montar();

    const resposta = await conversar('quero consultar um médico');

    expect(resposta).not.toContain('consultar um protocolo');
  });

  it.each([
    'quero consultar com um cardiologista',
    'preciso consultar um médico',
    'quero me consultar',
  ])('QA M-11: "%s" é pedido de consulta', async (frase) => {
    const { conversar } = montar();

    const resposta = await conversar(frase);

    expect(resposta).toContain('abrir um pedido de consulta');
  });
});

// Ciclo 1 da Parte 3 (docs/qa.md). `it.fails` marca defeito aberto.
describe('QA Parte 3, ciclo 1: defeitos abertos', () => {
  it.fails.each([
    'quero consultar a situação da minha consulta com o médico',
    'quero consultar o resultado do meu exame médico',
  ])('QA M-13: "%s" é acompanhamento', async (frase) => {
    const { conversar } = montar();

    expect(await conversar(frase)).toContain('consultar um protocolo');
  });

  it('QA M-14: "minha mãe está sem ar" orienta o 192', async () => {
    const { conversar } = montar();

    expect(await conversar('minha mãe está sem ar')).toContain('192');
  });
});

describe('inferência de serviço e texto longo (F-47, F-48)', () => {
  it('"preciso de um ortopedista" confirma o serviço sem mostrar a lista', async () => {
    const { conversar, classificar } = montar();
    const resposta = await conversar('oi', 'preciso de um ortopedista');
    expect(resposta).toContain('Entendi que você quer abrir um pedido de');
    expect(resposta).toContain('consulta');
    expect(resposta).toContain('É isso?');
    expect(resposta).not.toContain('1.');
    expect(classificar).not.toHaveBeenCalled();
  });

  it('"sim" segue a coleta e "não" não registra nada', async () => {
    const { conversar, itens } = montar();
    await conversar('preciso de um ortopedista');
    await expect(conversar('sim')).resolves.toContain('Você aceita?');
    await expect(conversar('não')).resolves.toContain('Nada foi coletado');
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it('inferência não confirmada não registra', async () => {
    const { conversar, itens } = montar();
    await conversar('preciso de um ortopedista', 'talvez');
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it.each([
    ['preciso de um exame de ultrassom', 'exame'],
    ['quero marcar com um cardiologista', 'consulta'],
    ['preciso de insulina', 'medicamento'],
  ])('infere o serviço de "%s"', async (frase, servico) => {
    const resposta = await montar().conversar(frase);
    expect(resposta).toContain('Entendi que você quer');
    expect(resposta.toLowerCase()).toContain(servico);
  });

  it('frase ambígua entre dois serviços faz uma pergunta curta, sem a lista completa', async () => {
    const { conversar } = montar();
    const resposta = await conversar('preciso de consulta e exame');
    expect(resposta).toMatch(/Você quer exame ou consulta especializada\?/);
    expect(resposta).not.toContain('1.');
    await expect(conversar('exame')).resolves.toContain('Você aceita?');
  });

  it('não pergunta de novo o município dito na frase', async () => {
    const { conversar, itens } = montar();
    await conversar('preciso de um ortopedista em Sinop', 'sim', 'sim');
    const depois = await conversar('Inicial');
    expect(depois).not.toContain('Qual é o município?');
    expect(depois).toContain('Qual especialidade?');
    await conversar(
      'sim',
      'item fictício',
      'situação fictícia',
      'Pessoa Fictícia',
      'sim',
      'não tenho',
      'sim',
    );
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ municipio: 'Sinop', cenario: 'consulta' }),
    );
  });

  it('"quero saber se consigo consulta" responde como dúvida e oferece o pedido', async () => {
    const { conversar, duvida } = montar();
    const resposta = await conversar('quero saber se consigo consulta');
    expect(duvida).toHaveBeenCalledOnce();
    expect(resposta).toContain('Quer abrir a triagem de');
  });

  it('a pergunta sobre encaminhamento vai ao RAG (dúvida)', async () => {
    const { conversar, duvida } = montar();
    await conversar(
      'Como funciona o encaminhamento para consulta especializada?',
    );
    expect(duvida).toHaveBeenCalledOnce();
  });

  it('"menu" mostra a lista completa e três tentativas sem entender também', async () => {
    const { conversar } = montar();
    await expect(conversar('menu')).resolves.toContain('1. Tirar uma dúvida');
    const outra = montar();
    await outra.conversar('xyz', 'abc def', 'ghi jkl');
    await expect(outra.conversar('mno pqr')).resolves.toBeDefined();
    const r = montar();
    const respostas = [];
    for (const t of ['xyz', 'abc def', 'ghi jkl'])
      respostas.push(await r.conversar(t));
    expect(respostas[2]).toContain('1. Tirar uma dúvida');
    expect(respostas[0]).not.toContain('1.');
  });

  it('urgência vence qualquer inferência', async () => {
    const resposta = await montar().conversar(
      'preciso de um ortopedista, estou com falta de ar',
    );
    expect(resposta).toContain('192');
  });

  it('denúncia não vai à OpenAI nem a inferência de serviço', async () => {
    const { conversar, classificar } = montar();
    await expect(
      conversar('o diretor do hospital desvia medicamentos e consultas'),
    ).resolves.toContain('registrar: denúncia');
    expect(classificar).not.toHaveBeenCalled();
  });

  it('texto longo que a regra entende segue o fluxo normal, sem pedir resumo', async () => {
    const longo =
      'Moro longe e minha mãe precisa muito de uma consulta com o ortopedista porque ela caiu e está com dor há semanas e não consegue andar direito';
    expect(longo.length).toBeGreaterThan(120);
    const resposta = await montar().conversar(longo);
    expect(resposta).toContain('Entendi que você quer abrir um pedido de');
  });

  it('o resumo curto depois do pedido é entendido', async () => {
    const { conversar } = montar();
    await conversar('a'.repeat(130));
    await expect(conversar('preciso de um exame')).resolves.toContain(
      'Entendi que você quer',
    );
  });

  it('nunca diz apto ou inapto nem promete prazo', async () => {
    const { conversar } = montar();
    for (const frase of ['preciso de um ortopedista', 'sim'])
      expect(await conversar(frase)).not.toMatch(/\b(inapto|apto)\b|prazo de/i);
  });
});

describe('paridade WhatsApp x web (D-ST-1)', () => {
  const roteiro = [
    'oi',
    'preciso de um ortopedista em Sinop',
    'não',
    'preciso de consulta e exame',
    'exame',
    'sim',
    'sim',
    'cancelar',
    'quero saber se consigo consulta',
    'a'.repeat(130),
    'xyz abc',
    'menu',
    'como marco um exame?',
    'estou com falta de ar',
  ];

  // Única diferença na coleta: o web não tem número para oferecer e pergunta o telefone.
  it('o mesmo texto recebe a mesma resposta nos dois canais', async () => {
    const whatsapp = montar(undefined, 'WHATSAPP');
    const web = montar(undefined, 'WEB');
    for (const texto of roteiro) {
      const noWhatsapp = await whatsapp.enviar(texto);
      expect(await web.enviar(texto), texto).toBe(noWhatsapp);
    }
  });

  it('a OpenAI recebe o canal, mas o resultado é o mesmo', async () => {
    const chamadas: string[] = [];
    const classificar: Classificar = async ({ canal, texto }) => {
      chamadas.push(`${canal}:${texto}`);
      return { ok: true, assunto: 'manifestacao', tipo: 'Reclamação' };
    };
    const whatsapp = montar(classificar, 'WHATSAPP');
    const web = montar(classificar, 'WEB');
    await whatsapp.conversar('oi');
    await web.conversar('oi');
    const noWhatsapp = await whatsapp.enviar('horário da farmácia');
    expect(await web.enviar('horário da farmácia')).toBe(noWhatsapp);
    expect(chamadas).toEqual([
      'WHATSAPP:horário da farmácia',
      'WEB:horário da farmácia',
    ]);
  });
});
