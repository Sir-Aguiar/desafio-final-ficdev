import { Logger } from '@nestjs/common';
import type { EnvService } from '../../config/env.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { UsoOpenAiService } from '../../modules/ia/uso-openai.service.js';
import { GeracaoService } from './geracao.service.js';

const segredos =
  'Relato-ficticio, telefone 65000000000 e protocolo MT-TESTE-42';
const sinal = new AbortController().signal;

function montar(chave?: string) {
  const valores = {
    OPENAI_API_KEY: chave,
    OPENAI_BASE_URL: 'https://openai.example/v1',
    OPENAI_MODELO: 'modelo-ficticio',
    OPENAI_PRECO_ENTRADA: 1,
    OPENAI_PRECO_SAIDA: 2,
  };
  const env = {
    get: (nome: keyof typeof valores) => valores[nome],
  } as EnvService;
  const create = vi.fn().mockResolvedValue(undefined);
  const prisma = { usoOpenAi: { create } } as unknown as PrismaService;
  return {
    geracao: new GeracaoService(env, new UsoOpenAiService(prisma)),
    create,
  };
}

describe('GeracaoService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('grava uma linha por etapa, com canal, versão e custo, sem conteúdo', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        Response.json({
          choices: [{ message: { content: 'Saida-ficticia' } }],
          usage: { prompt_tokens: 100, completion_tokens: 20 },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { geracao, create } = montar('chave-ficticia');

    await geracao.gerar('Sistema-ficticio', segredos, {
      canal: 'WEB',
      etapa: 'responder',
      versaoPrompt: 'rag-resposta-v3',
      sinal,
      json: true,
    });
    await geracao.gerar('Sistema-ficticio', segredos, {
      canal: 'WHATSAPP',
      etapa: 'classificar-servico',
      versaoPrompt: 'classificar-servico-v3',
      sinal,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenNthCalledWith(1, {
      data: {
        canal: 'WEB',
        workflow: 'WF-02',
        etapa: 'responder',
        modelo: 'modelo-ficticio',
        tokensEntrada: 100,
        tokensSaida: 20,
        custoEstimadoUsd: 0.00014,
        duracaoMs: expect.any(Number) as number,
        sucesso: true,
        codigoErro: null,
        versaoPrompt: 'rag-resposta-v3',
      },
    });
    expect(create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({
        canal: 'WHATSAPP',
        etapa: 'classificar-servico',
        versaoPrompt: 'classificar-servico-v3',
      }) as object,
    });
    expect(JSON.stringify(create.mock.calls)).not.toMatch(
      /Relato-ficticio|65000000000|MT-TESTE-42|Saida-ficticia|Sistema-ficticio/,
    );
  });

  it('descarta detalhe do erro do provedor nos logs e no registro de uso', async () => {
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error(segredos)));
    const { geracao, create } = montar('chave-ficticia');
    create.mockRejectedValueOnce(new Error(segredos));

    await expect(
      geracao.gerar('Sistema-ficticio', segredos, {
        canal: 'WEB',
        etapa: 'responder',
        versaoPrompt: 'rag-resposta-v3',
        sinal,
      }),
    ).rejects.toThrow('Não foi possível gerar a resposta.');

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sucesso: false,
        codigoErro: 'REDE',
      }) as object,
    });
    expect(log).toHaveBeenCalledOnce();
    expect(
      JSON.stringify([...create.mock.calls, ...log.mock.calls]),
    ).not.toMatch(/Relato-ficticio|65000000000|MT-TESTE-42/);
  });

  it('sem chave não envia dados e não grava utilização fictícia', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { geracao, create } = montar();
    await expect(
      geracao.gerar('Sistema-ficticio', segredos, {
        canal: 'WEB',
        etapa: 'responder',
        versaoPrompt: 'rag-resposta-v3',
        sinal,
      }),
    ).rejects.toThrow('Não foi possível gerar a resposta.');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});
