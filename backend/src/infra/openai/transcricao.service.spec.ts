import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EnvService } from '../../config/env.service.js';
import type { UsoOpenAiService } from '../../modules/ia/uso-openai.service.js';
import {
  TranscricaoOpenAiErro,
  TranscricaoOpenAiService,
} from './transcricao.service.js';

function montar(chave: string | null = 'sk-ficticia') {
  const valores: Record<string, unknown> = {
    OPENAI_API_KEY: chave ?? undefined,
    OPENAI_BASE_URL: 'http://openai.test/v1',
    OPENAI_TRANSCRICAO_MODELO: 'modelo-t',
    OPENAI_TRANSCRICAO_PRECO_ENTRADA: 2,
    OPENAI_TRANSCRICAO_PRECO_SAIDA: 10,
  };
  const uso = { registrar: vi.fn().mockResolvedValue(undefined) };
  return {
    uso,
    servico: new TranscricaoOpenAiService(
      { get: (n: string) => valores[n] } as unknown as EnvService,
      uso as unknown as UsoOpenAiService,
    ),
  };
}

describe('TranscricaoOpenAiService', () => {
  let dir: string;
  let arquivo: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'tr-'));
    arquivo = join(dir, 'a.ogg');
    await writeFile(arquivo, Buffer.from('OggS-ficticio'));
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true, force: true });
  });

  it('envia o arquivo com o modelo configurado e registra só metadados', async () => {
    const fetchMock = vi.fn(async (..._a: unknown[]) => ({
      ok: true,
      json: async () => ({
        text: 'preciso de um exame',
        usage: { input_tokens: 1000, output_tokens: 100 },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { servico, uso } = montar();
    await expect(
      servico.transcrever(arquivo, 'audio/ogg', 'ogg', 'WHATSAPP'),
    ).resolves.toBe('preciso de um exame');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://openai.test/v1/audio/transcriptions');
    const corpo = init.body as FormData;
    expect(corpo.get('model')).toBe('modelo-t');
    expect(corpo.get('language')).toBe('pt');
    expect((corpo.get('file') as File).name).toBe('audio.ogg');
    const registro = uso.registrar.mock.calls[0]![0] as Record<string, unknown>;
    expect(registro).toMatchObject({
      canal: 'WHATSAPP',
      workflow: 'CHAT_AUDIO',
      etapa: 'transcrever-audio',
      modelo: 'modelo-t',
      tokensEntrada: 1000,
      tokensSaida: 100,
      sucesso: true,
    });
    expect(registro.custoEstimadoUsd).toBeCloseTo(0.003);
    expect(JSON.stringify(registro)).not.toContain('exame');
  });

  it('sem chave não chama a OpenAI nem registra uso', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { servico, uso } = montar(null);
    await expect(
      servico.transcrever(arquivo, 'audio/ogg', 'ogg', 'WEB'),
    ).rejects.toMatchObject({ motivo: 'INDISPONIVEL' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(uso.registrar).not.toHaveBeenCalled();
  });

  it('erro HTTP e resposta inválida viram FALHOU, com código no uso', async () => {
    const { servico, uso } = montar();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) })),
    );
    await expect(
      servico.transcrever(arquivo, 'audio/ogg', 'ogg', 'WEB'),
    ).rejects.toBeInstanceOf(TranscricaoOpenAiErro);
    expect(uso.registrar.mock.calls[0]![0]).toMatchObject({
      sucesso: false,
      codigoErro: 'HTTP_429',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ texto: 1 }) })),
    );
    await expect(
      servico.transcrever(arquivo, 'audio/ogg', 'ogg', 'WEB'),
    ).rejects.toMatchObject({ motivo: 'FALHOU' });
    expect(uso.registrar.mock.calls[1]![0]).toMatchObject({
      codigoErro: 'RESPOSTA_INVALIDA',
    });
  });

  it('rede fora vira FALHOU sem vazar a mensagem original', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('segredo-na-mensagem');
      }),
    );
    const { servico, uso } = montar();
    const erro = await servico
      .transcrever(arquivo, 'audio/ogg', 'ogg', 'WEB')
      .catch((e: Error) => e);
    expect(erro).toMatchObject({ motivo: 'FALHOU' });
    expect((erro as Error).message).not.toContain('segredo');
    expect(uso.registrar.mock.calls[0]![0]).toMatchObject({
      codigoErro: 'REDE',
    });
  });

  it('tempo esgotado é reconhecido', async () => {
    const controle = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controle.signal);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_u: string, init: RequestInit) =>
          new Promise((_r, rejeitar) => {
            init.signal!.addEventListener('abort', () =>
              rejeitar(new DOMException('x', 'TimeoutError')),
            );
            setTimeout(() => controle.abort(), 5);
          }),
      ),
    );
    const { servico, uso } = montar();
    await expect(
      servico.transcrever(arquivo, 'audio/ogg', 'ogg', 'WEB'),
    ).rejects.toMatchObject({ motivo: 'TEMPO_ESGOTADO' });
    expect(uso.registrar.mock.calls[0]![0]).toMatchObject({
      codigoErro: 'TEMPO_ESGOTADO',
    });
    vi.restoreAllMocks();
  });
});
