import { EmbeddingService } from './embedding.service.js';
import type { UsoOpenAiService } from '../../modules/ia/uso-openai.service.js';
import type { EnvService } from '../../config/env.service.js';

const mensagem = 'Não foi possível consultar o acervo.';

const contexto = { canal: 'WEB', workflow: 'WF-02' } as const;

function servico(
  valores: Partial<Record<'OPENAI_API_KEY' | 'OPENAI_BASE_URL', string>> = {},
) {
  const env = {
    get: (chave: 'OPENAI_API_KEY' | 'OPENAI_BASE_URL') =>
      valores[chave] ??
      (chave === 'OPENAI_BASE_URL' ? 'http://openai.test/v1' : undefined),
  } as EnvService;
  const uso = { registrar: vi.fn().mockResolvedValue(undefined) };
  return new EmbeddingService(env, uso as unknown as UsoOpenAiService);
}

function resposta(corpo: unknown, ok = true) {
  return {
    ok,
    json: () => Promise.resolve(corpo),
  } as Response;
}

describe('EmbeddingService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('devolve o vetor de 1536 dimensões', async () => {
    const embedding = Array.from({ length: 1536 }, (_, indice) => indice / 10);
    const fetchMock = vi
      .fn()
      .mockResolvedValue(resposta({ data: [{ index: 0, embedding }] }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      servico({ OPENAI_API_KEY: 'sk' }).vetorizar('insulina', contexto),
    ).resolves.toEqual(embedding);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://openai.test/v1/embeddings',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          model: 'text-embedding-3-small',
          input: 'insulina',
        }),
      }),
    );
  });

  it('responde 503 sem a chave', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(servico().vetorizar('oi', contexto)).rejects.toMatchObject({
      status: 503,
      message: mensagem,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['dimensão errada', { data: [{ embedding: [1, 2, 3] }] }],
    [
      'valor NaN',
      { data: [{ embedding: Array.from({ length: 1536 }, () => Number.NaN) }] },
    ],
    ['lista vazia', { data: [] }],
    ['corpo inesperado', { erro: true }],
  ])('responde 503 quando a resposta tem %s', async (_caso, corpo) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta(corpo)));

    await expect(
      servico({ OPENAI_API_KEY: 'sk' }).vetorizar('oi', contexto),
    ).rejects.toMatchObject({ status: 503, message: mensagem });
  });

  it('responde 503 quando a OpenAI falha', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resposta({}, false)));

    await expect(
      servico({ OPENAI_API_KEY: 'sk' }).vetorizar('oi', contexto),
    ).rejects.toMatchObject({ status: 503, message: mensagem });
  });

  it('responde 503 quando a chamada estoura o tempo', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              reject(
                new DOMException('The operation was aborted.', 'AbortError'),
              );
            });
          }),
      ),
    );

    const pendente = servico({ OPENAI_API_KEY: 'sk' }).vetorizar(
      'oi',
      contexto,
    );
    const falha = expect(pendente).rejects.toMatchObject({
      status: 503,
      message: mensagem,
    });
    await vi.advanceTimersByTimeAsync(15_000);
    await falha;
  });
});
