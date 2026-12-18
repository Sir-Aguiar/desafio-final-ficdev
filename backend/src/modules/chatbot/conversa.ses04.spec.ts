// SES04 (Parte 11, F-121): nome, CPF, dados, encaminhamento ANEXADO e só depois a viabilidade.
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
      expect(resposta).toContain('complemento com o protocolo e o CPF');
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

describe('SES05, SES06 e SES08 intactas (CA-CR-08)', () => {
  it.each([
    ['3', 'Você tem pedido médico? (sim, não ou não sei)'],
    ['4', 'Você tem indicação médica? (sim, não ou não sei)'],
    ['5', 'acompanhamento ou indicação médica? (sim, não ou não sei)'],
  ])(
    'cenário %s mantém a pergunta sim/não/não sei',
    async (opcao, pergunta) => {
      const { conversar, enviar, anexos } = montar('whatsapp');
      const resposta = await conversar('menu', '2', opcao, '1', CPF);
      expect(resposta).toContain(pergunta);
      await enviar('não sei');
      await conversar('Sinop', 'item fictício', 'motivo', 'Maria Teste');
      // Sem etapa do encaminhamento: vai direto ao resumo.
      const resumo = await enviar('65999990000');
      expect(resumo).toContain('Confira:');
      expect(resumo).not.toContain('Encaminhamento anexado');
      expect(anexos.temEncaminhamentoDaColeta).not.toHaveBeenCalled();
    },
  );
});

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

  it('só a SES04 passa pela etapa do encaminhamento', () => {
    const consulta = avancar(noTelefone, '65999990000');
    expect(consulta.conversa.passo).toBe('encaminhamento');
    const exame = avancar({ ...noTelefone, cenario: 'exame' }, '65999990000');
    expect(exame.conversa.passo).toBe('resumo');
  });

  it('porta: o WF-06 que pula direto ao resumo volta à etapa do encaminhamento', () => {
    const pulou = { ...noTelefone, passo: 'resumo' as const };
    const porta = portaDoEncaminhamento(pulou);
    expect(porta.conversa.passo).toBe('encaminhamento');
    expect(porta.resposta).toContain('documento de encaminhamento');
    // Já feita a etapa, ou outro cenário, ou manifestação: nada muda.
    expect(
      portaDoEncaminhamento({ ...pulou, encaminhamento: 'pendente' }).resposta,
    ).toBeUndefined();
    expect(
      portaDoEncaminhamento({ ...pulou, cenario: 'exame' }).resposta,
    ).toBeUndefined();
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
});

describe('anexo na coleta da SES04 (F-09)', () => {
  it('antes do CPF o arquivo é recusado; depois, aceito', async () => {
    const { conversar, servico } = montar('whatsapp');
    await conversar('menu', '2', '2', '1');
    expect(await servico.situacaoParaAnexo('sessao')).toBe('responder_antes');
    await conversar(CPF, '1', 'Sinop');
    expect(await servico.situacaoParaAnexo('sessao')).toBe('ok');
  });
});
