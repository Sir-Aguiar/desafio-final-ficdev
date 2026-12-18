import type { EnvService } from '../../config/env.service.js';
import { IaService } from './ia.service.js';
import { mascarar } from './mascarar.js';
import type { UsoOpenAi, UsoOpenAiService } from './uso-openai.service.js';

const valores: Record<string, string | number | undefined> = {
  OPENAI_API_KEY: 'sk-teste',
  OPENAI_BASE_URL: 'http://openai.test/v1',
  OPENAI_MODELO: 'modelo-teste',
  OPENAI_PRECO_ENTRADA: 1,
  OPENAI_PRECO_SAIDA: 2,
};

function montar(chave: string | null = 'sk-teste') {
  const usos: UsoOpenAi[] = [];
  const env = {
    get: (nome: string) =>
      nome === 'OPENAI_API_KEY' ? (chave ?? undefined) : valores[nome],
  } as unknown as EnvService;
  const uso = {
    registrar: vi.fn((linha: UsoOpenAi) => {
      usos.push(linha);
      return Promise.resolve();
    }),
  } as unknown as UsoOpenAiService;
  return { servico: new IaService(env, uso), usos };
}

function responderCom(
  conteudo: unknown,
  usage = { prompt_tokens: 100, completion_tokens: 20 },
) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: () =>
      Promise.resolve({
        choices: [{ message: { content: JSON.stringify(conteudo) } }],
        usage,
      }),
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const enviado = (fetchMock: ReturnType<typeof vi.fn>) =>
  String((fetchMock.mock.calls[0] as [string, { body: string }])[1].body);

describe('mascarar', () => {
  it('remove e-mail e números longos', () => {
    const saida = mascarar(
      'Maria, maria@teste.com, (65) 99999-0000, 12 consultas',
    );
    expect(saida).not.toMatch(/@|99999/);
    expect(saida).toContain('12 consultas');
  });
});

describe('IaService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('classifica só o texto mascarado e grava o uso sem conteúdo', async () => {
    const fetchMock = responderCom({
      assunto: 'manifestacao',
      tipo: 'Reclamação',
    });
    const { servico, usos } = montar();

    const resultado = await servico.classificar(
      'WEB',
      'Como saber o horário do posto pelo e-mail maria@teste.com ou 65 99999-0000',
    );

    expect(resultado).toEqual({ assunto: 'manifestacao', tipo: 'Reclamação' });
    const corpo = enviado(fetchMock);
    expect(corpo).toContain('o horário do posto');
    expect(corpo).not.toContain('maria@teste.com');
    expect(corpo).not.toContain('99999');
    expect(usos).toHaveLength(1);
    expect(usos[0]).toMatchObject({
      canal: 'WEB',
      workflow: 'WF-06',
      etapa: 'classificar',
      modelo: 'modelo-teste',
      tokensEntrada: 100,
      tokensSaida: 20,
      custoEstimadoUsd: 0.00014,
      sucesso: true,
      versaoPrompt: 'classificar-v1',
    });
    // Nada do texto, da resposta ou do telefone na linha de uso.
    expect(JSON.stringify(usos[0])).not.toMatch(/posto|Reclama|99999/);
  });

  it('rejeita classificação fora do esquema', async () => {
    responderCom({ assunto: 'inventado' });
    const { servico, usos } = montar();
    await expect(
      servico.classificar('WHATSAPP', 'Horário da farmácia'),
    ).resolves.toBeNull();
    expect(usos[0]).toMatchObject({
      sucesso: false,
      codigoErro: 'RESPOSTA_INVALIDA',
    });
  });

  it('sem chave não chama a OpenAI nem grava uso', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { servico, usos } = montar(null);
    await expect(
      servico.classificar('WEB', 'Horário da farmácia'),
    ).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(usos).toHaveLength(0);
  });

  it.each([
    [
      'status',
      () => vi.fn().mockResolvedValue({ ok: false, status: 503 }),
      'HTTP_503',
    ],
    ['rede', () => vi.fn().mockRejectedValue(new Error('rede')), 'REDE'],
    [
      'tempo',
      () =>
        vi
          .fn()
          .mockRejectedValue(
            Object.assign(new Error('x'), { name: 'TimeoutError' }),
          ),
      'TEMPO_ESGOTADO',
    ],
  ])('grava a falha (%s) com tokens zerados', async (_nome, criar, codigo) => {
    vi.stubGlobal('fetch', criar());
    const { servico, usos } = montar();
    await expect(
      servico.classificar('WEB', 'Horário da farmácia'),
    ).resolves.toBeNull();
    expect(usos[0]).toMatchObject({
      sucesso: false,
      codigoErro: codigo,
      tokensEntrada: 0,
      tokensSaida: 0,
    });
  });
});

describe('preVeredito', () => {
  it('envia só dado mascarado, sem relato, e grava o uso sem conteúdo', async () => {
    const { servico, usos } = montar();
    const f = responderCom({
      viavel: false,
      analise: 'Falta a fonte estadual.',
      conflito: true,
    });
    const r = await servico.preVeredito({
      cenario: 'Medicamento de alto custo',
      detalhe: 'Exemplol ligue 65 99999-0000',
      indicacao: 'Inicial',
      trechos: [{ titulo: 'Protocolo', texto: 'Regra do protocolo.' }],
    });
    expect(r).toEqual({
      viavel: false,
      analise: 'Falta a fonte estadual.',
      conflito: true,
    });
    expect(enviado(f)).not.toContain('99999');
    expect(enviado(f)).toContain('Regra do protocolo.');
    expect(usos).toHaveLength(1);
    expect(usos[0]).toMatchObject({ etapa: 'pre-veredito', sucesso: true });
    expect(JSON.stringify(usos[0])).not.toContain('Regra do protocolo');
  });

  it('resposta fora do esquema devolve null', async () => {
    const { servico } = montar();
    responderCom({ viavel: 'talvez' });
    expect(
      await servico.preVeredito({
        cenario: 'x',
        detalhe: 'y',
        indicacao: 'z',
        trechos: [],
      }),
    ).toBeNull();
  });
});
