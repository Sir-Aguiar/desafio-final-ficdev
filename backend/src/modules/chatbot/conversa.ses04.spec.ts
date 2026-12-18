// Documento de apoio em todos os cenários de solicitação (decisão do usuário, Parte 11).
// Só imagem vale; 'pular' ou 'não tenho' segue sem bloquear. Canais web e WhatsApp iguais.
// CPF fictício válido. Chat web e WhatsApp têm o mesmo comportamento (RN-73).
import type { RedisService } from '../../infra/redis/redis.service.js';
import { redisFalso } from '../../../test/redis-falso.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import type { ItemService } from '../item/item.service.js';
import type { TitularService } from '../titular/titular.service.js';
import { avancar, portaDoEncaminhamento, type Conversa } from './conversa.js';
import { ConversaService } from './conversa.service.js';
import type { Orquestrar } from './orquestracao.js';

const CPF = '529.982.247-25';
const DIGITOS = '52998224725';
const TITULAR = {
  ref: '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55',
  mascara: '***.***.***-25',
};

function montar(canal: 'web' | 'whatsapp') {
  const redis = redisFalso();
  const itens = {
    disponivel: vi.fn(async () => true),
    registrar: vi.fn(async (_novo: Record<string, unknown>) => 'MT-ABC123'),
    consultar: vi.fn(),
    complementar: vi.fn(),
  };
  const titulares = { obterOuCriar: vi.fn(async () => TITULAR) };
  const anexado = { valor: false };
  const anexos = {
    vincular: vi.fn(async () => 0),
    descartar: vi.fn(async () => 0),
    temEncaminhamentoDaColeta: vi.fn(async () => anexado.valor),
    temEncaminhamentoDaOperacao: vi.fn(async () => anexado.valor),
  };
  const servico = new ConversaService(
    redis as unknown as RedisService,
    itens as unknown as ItemService,
    anexos as unknown as AnexoService,
    undefined,
    titulares as unknown as TitularService,
  );
  const duvida = vi.fn(async () => 'resposta do acervo');
  // Contingência: o fluxo local (menu numerado) conduz a coleta.
  const orquestrar = vi.fn<Orquestrar>(async () => {
    throw new Error('fora do ar');
  });
  const respostas: string[] = [];
  let n = 0;
  const enviar = async (texto: string) => {
    const resposta = await servico.responder(
      'sessao',
      `m${++n}`,
      texto,
      duvida,
      orquestrar,
      canal === 'web' ? undefined : '5565999990000',
      { web: canal === 'web' },
    );
    respostas.push(resposta);
    return resposta;
  };
  const conversar = async (...textos: string[]) => {
    let resposta = '';
    for (const texto of textos) resposta = await enviar(texto);
    return resposta;
  };
  return {
    servico,
    redis,
    itens,
    titulares,
    anexos,
    anexado,
    duvida,
    orquestrar,
    enviar,
    conversar,
    respostas,
  };
}

// menu, solicitação, SES04 (2º cenário), ciência, CPF, tipo, município, especialidade, motivo, nome, telefone.
const ATE_O_TELEFONE = [
  'menu',
  '2',
  '2',
  '1',
  CPF,
  '1',
  'Sinop',
  'cardiologia',
  'consulta de rotina pendente',
  'Maria Teste',
  '65999990000',
];

describe.each(['whatsapp', 'web'] as const)(
  'SES04 com encaminhamento anexado (%s)',
  (canal) => {
    it('ordem: CPF antes do anexo, anexo antes do resumo; sem pergunta sim/não/não sei (CA-CR-07)', async () => {
      const { conversar, enviar, respostas } = montar(canal);
      await conversar(...ATE_O_TELEFONE.slice(0, 5));
      // Até o CPF ser aceito, nada pede o encaminhamento.
      expect(respostas.join('\n')).not.toMatch(/encaminhamento/i);
      await conversar(...ATE_O_TELEFONE.slice(5, -1));
      expect(respostas.join('\n')).not.toMatch(/encaminhamento/i);
      const pedido = await enviar(ATE_O_TELEFONE.at(-1)!);
      expect(pedido).toContain('documento de encaminhamento');
      expect(respostas.join('\n')).not.toMatch(
        /tem encaminhamento|sim, não ou não sei/i,
      );
    });

    it('"tenho encaminhamento" em texto não vale: o pré-veredito não nasce da resposta (CA-CR-05)', async () => {
      const { conversar, enviar, itens, redis } = montar(canal);
      await conversar(...ATE_O_TELEFONE);
      for (const frase of ['tenho encaminhamento', 'sim', '1']) {
        const resposta = await enviar(frase);
        expect(resposta).toContain('Ainda não recebi o arquivo');
        expect(resposta).not.toContain('Confira:');
      }
      const estado = JSON.parse(
        redis.dados.get('chatbot:wa:conversa:sessao')!,
      ) as { conversa: Conversa };
      expect(estado.conversa.passo).toBe('encaminhamento');
      expect(itens.registrar).not.toHaveBeenCalled();
    });

    it('sem o documento: explica o complemento, a ficha diz "pendente" e o registro segue (CA-CR-05, RF-CR-13)', async () => {
      const { conversar, enviar, itens, servico } = montar(canal);
      await conversar(...ATE_O_TELEFONE);
      const resposta = await enviar('não tenho');
      expect(resposta).toContain('informe o CPF do titular e mande a foto do documento');
      expect(resposta).toContain('Encaminhamento anexado: pendente');
      expect(resposta).not.toContain('Tem encaminhamento');
      await expect(enviar('1')).resolves.toContain('MT-ABC123');
      expect(itens.registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          cenario: 'consulta',
          fluxo: 'solicitacao',
          titularRef: TITULAR.ref,
          cpfStatus: 'INFORMADO',
        }),
      );
      expect(await servico.lerMinuta('sessao')).toMatchObject({
        rotulo_indicacao: 'Tipo; encaminhamento anexado',
        indicacao: 'Inicial; pendente',
      });
    });

    it('com o arquivo recebido: segue ao resumo com "Encaminhamento anexado: sim" (CA-CR-06)', async () => {
      const { conversar, enviar, itens, servico, anexado, anexos } =
        montar(canal);
      await conversar(...ATE_O_TELEFONE);
      // O arquivo chega pelo canal de anexos (WhatsApp ou botão do web) e fica na coleta.
      anexado.valor = true;
      const resumo = await enviar('enviei');
      expect(anexos.temEncaminhamentoDaColeta).toHaveBeenCalledWith('sessao');
      expect(resumo).toContain('Encaminhamento anexado: sim');
      expect(resumo).toContain('Especialidade: cardiologia');
      await expect(enviar('1')).resolves.toContain('MT-ABC123');
      expect(itens.registrar).toHaveBeenCalledOnce();
      expect(await servico.lerMinuta('sessao')).toMatchObject({
        rotulo_indicacao: 'Tipo; encaminhamento anexado',
        indicacao: 'Inicial; sim',
      });
    });

    it('a etapa não chama n8n nem OpenAI e o CPF não fica em lugar nenhum', async () => {
      const { conversar, enviar, orquestrar, duvida, redis, respostas } =
        montar(canal);
      await conversar(...ATE_O_TELEFONE);
      const chamadas = orquestrar.mock.calls.length;
      await enviar('tenho sim, meu cpf é ' + CPF);
      await enviar('não tenho');
      expect(orquestrar.mock.calls.length).toBe(chamadas);
      expect(duvida).not.toHaveBeenCalled();
      const tudo = JSON.stringify([[...redis.dados.entries()], respostas]);
      expect(tudo.replace(/\D/g, '')).not.toContain(DIGITOS);
    });

    it('cancelar na etapa descarta a coleta e os anexos soltos', async () => {
      const { conversar, enviar, anexos, itens } = montar(canal);
      await conversar(...ATE_O_TELEFONE);
      const resposta = await enviar('cancelar');
      expect(resposta).toContain('Coleta cancelada');
      expect(anexos.descartar).toHaveBeenCalledWith('sessao');
      expect(itens.registrar).not.toHaveBeenCalled();
    });
  },
);

const CENARIOS = [
  ['medicamento', 'SES01', '1', '1', 'receita, o laudo ou o LME'],
  ['consulta', 'SES04', '2', '1', 'encaminhamento médico'],
  ['exame', 'SES05', '3', 'sim', 'pedido médico'],
  ['tfd', 'SES06', '4', 'sim', 'indicação médica'],
  ['transplante', 'SES08', '5', 'sim', 'indicação médica ou o laudo'],
] as const;

describe.each(['whatsapp', 'web'] as const)(
  'documento de apoio por cenário (%s)',
  (canal) => {
    describe.each(CENARIOS)(
      '%s (%s)',
      (cenario, _codigo, opcao, tipo, rotuloDoc) => {
        const ate = [
          'menu',
          '2',
          opcao,
          '1',
          CPF,
          tipo,
          'Sinop',
          'item fictício',
          'motivo fictício',
          'Maria Teste',
        ];
        const ficha =
          cenario === 'consulta'
            ? [
                'Encaminhamento anexado: pendente',
                'Encaminhamento anexado: sim',
              ]
            : ['Documento de apoio: pendente', 'Documento de apoio: anexado'];

        it('depois dos dados e antes do resumo, pergunta pelo documento com o rótulo do cenário', async () => {
          const { conversar, enviar, respostas, orquestrar, duvida } =
            montar(canal);
          await conversar(...ate);
          expect(respostas.join('\n')).not.toContain('decisão judicial');
          const pedido = await enviar('65999990000');
          const chamadas = orquestrar.mock.calls.length;
          expect(pedido).toContain(rotuloDoc);
          expect(pedido).toContain('decisão judicial');
          expect(pedido).toContain('"pular"');
          expect(pedido).not.toContain('Confira:');
          // Regra fixa: o texto digitado não vai ao n8n nem à OpenAI.
          await enviar('tenho sim');
          expect(orquestrar.mock.calls.length).toBe(chamadas);
          expect(duvida).not.toHaveBeenCalled();
        });

        it.each(['pular', 'não tenho'])(
          '"%s" segue ao resumo, ficha pendente, e registra sem bloquear',
          async (resposta) => {
            const { conversar, enviar, itens, servico } = montar(canal);
            await conversar(...ate, '65999990000');
            const resumo = await enviar(resposta);
            expect(resumo).toContain(ficha[0]);
            expect(resumo).toContain('Confira:');
            await expect(enviar('1')).resolves.toContain('MT-ABC123');
            expect(itens.registrar).toHaveBeenCalledWith(
              expect.objectContaining({ fluxo: 'solicitacao', cenario }),
            );
            expect(await servico.lerMinuta('sessao')).toMatchObject({
              indicacao: expect.stringContaining('pendente'),
            });
          },
        );

        it('texto nunca vale como prova; imagem recebida vale', async () => {
          const { conversar, enviar, anexado, itens, servico } = montar(canal);
          await conversar(...ate, '65999990000');
          for (const frase of ['tenho o documento', 'sim', 'enviei']) {
            const r = await enviar(frase);
            expect(r).toContain('Ainda não recebi o arquivo');
            expect(r).not.toContain('Confira:');
          }
          expect(itens.registrar).not.toHaveBeenCalled();
          anexado.valor = true;
          const resumo = await enviar('enviei');
          expect(resumo).toContain(ficha[1]);
          await expect(enviar('1')).resolves.toContain('MT-ABC123');
          expect(await servico.lerMinuta('sessao')).toMatchObject({
            indicacao: expect.stringMatching(/(anexado|sim)$/),
          });
        });
      },
    );
  },
);

describe('regras puras', () => {
  const agora = Date.now();
  const noTelefone: Conversa = {
    passo: 'telefone',
    fluxo: 'solicitacao',
    cenario: 'consulta',
    tipo: 'Inicial',
    municipio: 'Sinop',
    medicamento: 'cardiologia',
    texto: 'motivo',
    nome: 'Maria Teste',
    cpfStatus: 'INFORMADO',
    titularRef: TITULAR.ref,
    atualizadoEm: agora,
  };

  it('todo cenário de solicitação passa pela etapa do documento de apoio', () => {
    for (const cenario of [
      'medicamento',
      'consulta',
      'exame',
      'tfd',
      'transplante',
    ] as const) {
      const r = avancar({ ...noTelefone, cenario }, '65999990000');
      expect(r.conversa.passo).toBe('encaminhamento');
    }
  });

  it('porta: o WF-06 que pula direto ao resumo volta à etapa do documento', () => {
    const pulou = { ...noTelefone, passo: 'resumo' as const };
    const porta = portaDoEncaminhamento(pulou);
    expect(porta.conversa.passo).toBe('encaminhamento');
    expect(porta.resposta).toContain('documento de encaminhamento');
    expect(
      portaDoEncaminhamento({ ...pulou, encaminhamento: 'pendente' }).resposta,
    ).toBeUndefined();
    for (const cenario of [
      'medicamento',
      'exame',
      'tfd',
      'transplante',
    ] as const)
      expect(portaDoEncaminhamento({ ...pulou, cenario }).resposta).toContain(
        'decisão judicial',
      );
    expect(
      portaDoEncaminhamento({ ...pulou, fluxo: 'manifestacao' }).resposta,
    ).toBeUndefined();
  });

  it('a etapa decide pelo arquivo, não pelo texto', () => {
    const etapa: Conversa = { ...noTelefone, passo: 'encaminhamento' };
    expect(avancar(etapa, 'sim').conversa.passo).toBe('encaminhamento');
    expect(
      avancar(etapa, 'sim', agora, { encaminhamentoAnexado: true }).conversa,
    ).toMatchObject({ passo: 'resumo', encaminhamento: 'anexado' });
    expect(avancar(etapa, 'não tenho').conversa).toMatchObject({
      passo: 'resumo',
      encaminhamento: 'pendente',
    });
  });

  it('fora da SES04 a resposta sem documento não fala em bloqueio', () => {
    const etapa: Conversa = {
      ...noTelefone,
      cenario: 'exame',
      passo: 'encaminhamento',
    };
    const r = avancar(etapa, 'pular');
    expect(r).toMatchObject({ acao: 'responder' });
    expect((r as { resposta: string }).resposta).toContain(
      'seguimos sem o documento de apoio',
    );
  });
});

describe.each(['whatsapp', 'web'] as const)(
  'textos como produção (%s)',
  (canal) => {
    it('nenhuma mensagem do fluxo fala em protótipo, dados fictícios ou homologação', async () => {
      const { conversar, enviar, respostas } = montar(canal);
      await conversar('menu', '2', '3', '1', CPF, 'sim', 'Sinop', 'exame');
      await conversar('motivo', 'Maria Teste', '65999990000', 'pular', '1');
      await conversar('menu', '3', '5', '1');
      await enviar('menu');
      await conversar('3', '5', '1');
      const tudo = respostas.join('\n');
      expect(tudo).toContain('Registrado. Protocolo');
      expect(tudo).not.toMatch(
        /prot[oó]tipo|fict[ií]c|homologa|n[aã]o é um protocolo oficial/i,
      );
      // O aviso de transparência fica.
      expect(tudo).toContain('OpenAI');
    });
  },
);

describe('anexo na coleta da SES04 (F-09)', () => {
  it('antes do CPF o arquivo é recusado; depois, aceito', async () => {
    const { conversar, servico } = montar('whatsapp');
    await conversar('menu', '2', '2', '1');
    expect(await servico.situacaoParaAnexo('sessao')).toBe('responder_antes');
    await conversar(CPF, '1', 'Sinop');
    expect(await servico.situacaoParaAnexo('sessao')).toBe('ok');
  });
});
