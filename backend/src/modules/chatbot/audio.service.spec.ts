import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EnvService } from '../../config/env.service.js';
import { TranscricaoOpenAiErro } from '../../infra/openai/transcricao.service.js';
import type { TranscricaoOpenAiService } from '../../infra/openai/transcricao.service.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import { AudioService } from './audio.service.js';
import type { ConversaService } from './conversa.service.js';

const ogg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64)]);
const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(64)]);
const wav = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.alloc(4),
  Buffer.from('WAVE'),
  Buffer.alloc(32),
]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(64)]);
const mp4 = Buffer.concat([
  Buffer.alloc(4),
  Buffer.from('ftypisom'),
  Buffer.alloc(32),
]);

type Resposta = { status: number; corpo: unknown };

function montar(python: Resposta = { status: 200, corpo: { texto: 'oi' } }) {
  const conversa = {
    motorDeAudio: vi.fn(async () => 'LOCAL' as 'LOCAL' | 'OPENAI'),
    avisarAudio: vi.fn(async (_s: string, aviso: string) => `P: ${aviso}`),
    situacaoParaAnexo: vi.fn(async () => 'ok' as string),
    conciliarAnexo: vi.fn(async () => {}),
  };
  const anexos = {
    guardar: vi.fn(async () => ({ ok: true, duplicado: false }) as unknown),
    descartarTemporario: vi.fn(async (c: string) => {
      await rm(c, { force: true });
    }),
  };
  const openai = {
    transcrever: vi.fn(async () => 'quero marcar uma consulta'),
  };
  const env = {
    get: (nome: string) =>
      ({ CHATBOT_API_TOKEN: 'tok', PYTHON_API_URL: 'http://py' })[nome],
  } as unknown as EnvService;
  const fetchMock = vi.fn(async (..._args: unknown[]) => ({
    ok: python.status < 300,
    json: async () => python.corpo,
  }));
  vi.stubGlobal('fetch', fetchMock);
  const servico = new AudioService(
    env,
    conversa as unknown as ConversaService,
    anexos as unknown as AnexoService,
    openai as unknown as TranscricaoOpenAiService,
  );
  return { servico, conversa, anexos, openai, fetchMock };
}

describe('AudioService', () => {
  let dir: string;
  const arquivo = async (bytes: Buffer) => {
    const caminho = join(dir, `a-${Math.random()}`);
    await writeFile(caminho, bytes);
    return caminho;
  };
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'audio-'));
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(dir, { recursive: true, force: true });
  });

  describe('transcrever', () => {
    it.each([
      ['ogg', ogg],
      ['mp3', mp3],
      ['wav', wav],
    ])(
      'aceita %s e usa o Whisper local com o token do serviço',
      async (_n, bytes) => {
        const { servico, fetchMock } = montar();
        await expect(
          servico.transcrever(await arquivo(bytes), 'LOCAL', 'WEB'),
        ).resolves.toMatchObject({ ok: true, texto: 'oi' });
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe('http://py/audio/transcrever');
        expect(init.headers).toMatchObject({ Authorization: 'Bearer tok' });
      },
    );

    it('recusa imagem e vídeo pelo conteúdo, sem chamar ninguém', async () => {
      const { servico, fetchMock, openai } = montar();
      for (const bytes of [jpeg, mp4, Buffer.alloc(0), Buffer.from('texto')])
        await expect(
          servico.transcrever(await arquivo(bytes), 'LOCAL', 'WEB'),
        ).resolves.toEqual({ ok: false, motivo: 'TIPO' });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(openai.transcrever).not.toHaveBeenCalled();
    });

    it.each([
      [{ status: 422, corpo: { codigo: 'LONGO' } }, 'LONGO'],
      [{ status: 413, corpo: { codigo: 'GRANDE' } }, 'GRANDE'],
      [{ status: 503, corpo: { codigo: 'OCUPADO' } }, 'OCUPADO'],
      [{ status: 504, corpo: { codigo: 'TEMPO_ESGOTADO' } }, 'TEMPO'],
      [{ status: 422, corpo: { codigo: 'ARQUIVO_INVALIDO' } }, 'TIPO'],
      [{ status: 500, corpo: null }, 'FALHOU'],
    ] as [Resposta, string][])(
      'traduz a falha do Python %j',
      async (python, motivo) => {
        const { servico } = montar(python);
        await expect(
          servico.transcrever(await arquivo(ogg), 'LOCAL', 'WEB'),
        ).resolves.toEqual({ ok: false, motivo });
      },
    );

    it('transcrição vazia ou ininteligível vira VAZIO', async () => {
      for (const texto of ['', '   ', '...', ' - ']) {
        const { servico } = montar({ status: 200, corpo: { texto } });
        await expect(
          servico.transcrever(await arquivo(ogg), 'LOCAL', 'WEB'),
        ).resolves.toEqual({ ok: false, motivo: 'VAZIO' });
      }
    });

    it('limita o texto a 4000 caracteres e compacta espaços', async () => {
      const { servico } = montar({
        status: 200,
        corpo: { texto: `  ${'ab  '.repeat(3000)}` },
      });
      const r = await servico.transcrever(await arquivo(ogg), 'LOCAL', 'WEB');
      expect(r.ok && r.texto.length).toBe(4000);
    });

    it('rede fora ou timeout do Python não derruba: FALHOU ou TEMPO', async () => {
      const { servico, fetchMock } = montar();
      fetchMock.mockRejectedValueOnce(new Error('rede'));
      await expect(
        servico.transcrever(await arquivo(ogg), 'LOCAL', 'WEB'),
      ).resolves.toEqual({ ok: false, motivo: 'FALHOU' });
      fetchMock.mockRejectedValueOnce(
        Object.assign(new Error('x'), { name: 'TimeoutError' }),
      );
      await expect(
        servico.transcrever(await arquivo(ogg), 'LOCAL', 'WEB'),
      ).resolves.toEqual({ ok: false, motivo: 'TEMPO' });
    });

    it('OpenAI: confere a duração no Python e só então envia o áudio', async () => {
      const { servico, fetchMock, openai } = montar({
        status: 200,
        corpo: { segundos: 20 },
      });
      await expect(
        servico.transcrever(await arquivo(ogg), 'OPENAI', 'WHATSAPP'),
      ).resolves.toMatchObject({
        ok: true,
        texto: 'quero marcar uma consulta',
      });
      expect((fetchMock.mock.calls[0] as [string])[0]).toBe(
        'http://py/audio/duracao',
      );
      expect(openai.transcrever).toHaveBeenCalledWith(
        expect.any(String),
        'audio/ogg',
        'ogg',
        'WHATSAPP',
      );
    });

    it('OpenAI: áudio de mais de 5 minutos não chega à OpenAI', async () => {
      const { servico, openai } = montar({
        status: 422,
        corpo: { codigo: 'LONGO' },
      });
      await expect(
        servico.transcrever(await arquivo(ogg), 'OPENAI', 'WEB'),
      ).resolves.toEqual({ ok: false, motivo: 'LONGO' });
      expect(openai.transcrever).not.toHaveBeenCalled();
    });

    it('OpenAI: falha ou tempo esgotado do provedor viram aviso', async () => {
      const { servico, openai } = montar({
        status: 200,
        corpo: { segundos: 1 },
      });
      openai.transcrever.mockRejectedValueOnce(
        new TranscricaoOpenAiErro('TEMPO_ESGOTADO'),
      );
      await expect(
        servico.transcrever(await arquivo(ogg), 'OPENAI', 'WEB'),
      ).resolves.toEqual({ ok: false, motivo: 'TEMPO' });
      openai.transcrever.mockRejectedValueOnce(
        new TranscricaoOpenAiErro('INDISPONIVEL'),
      );
      await expect(
        servico.transcrever(await arquivo(ogg), 'OPENAI', 'WEB'),
      ).resolves.toEqual({ ok: false, motivo: 'FALHOU' });
    });

    it('recusa quando já há áudios demais em andamento', async () => {
      const { servico, fetchMock } = montar();
      const liberar: (() => void)[] = [];
      fetchMock.mockImplementation(
        () =>
          new Promise((resolver) =>
            liberar.push(() =>
              resolver({
                ok: true,
                json: async () => ({ texto: 'oi' }),
              } as never),
            ),
          ),
      );
      const caminhos = await Promise.all(
        [1, 2, 3, 4, 5].map(() => arquivo(ogg)),
      );
      const pendentes = caminhos
        .slice(0, 4)
        .map((c) => servico.transcrever(c, 'LOCAL', 'WEB'));
      await vi.waitFor(() => expect(liberar).toHaveLength(4));
      await expect(
        servico.transcrever(caminhos[4]!, 'LOCAL', 'WEB'),
      ).resolves.toEqual({ ok: false, motivo: 'OCUPADO' });
      liberar.forEach((l) => l());
      await Promise.all(pendentes);
    });
  });

  describe('atender', () => {
    const entrada = (
      temporario: string,
      responder = vi.fn(async () => 'R'),
    ) => ({
      sessaoRef: 's',
      origemId: 'm',
      canal: 'WEB' as const,
      temporario,
      responder,
    });

    it('fora de denúncia: segue como texto e apaga o arquivo', async () => {
      const { servico, anexos } = montar();
      const caminho = await arquivo(ogg);
      const responder = vi.fn(async () => 'R');
      await expect(
        servico.atender(entrada(caminho, responder)),
      ).resolves.toEqual({ resposta: 'R', transcricao: 'oi' });
      expect(responder).toHaveBeenCalledWith('oi');
      expect(anexos.guardar).not.toHaveBeenCalled();
      expect(existsSync(caminho)).toBe(false);
    });

    it('em denúncia (motor local): guarda o áudio como evidência com o texto', async () => {
      const { servico, anexos, conversa } = montar();
      conversa.situacaoParaAnexo.mockResolvedValue('denuncia');
      const caminho = await arquivo(ogg);
      await servico.atender(entrada(caminho));
      expect(anexos.guardar).toHaveBeenCalledWith(
        caminho,
        { sessaoRef: 's', origemId: 'm', categoria: 'AUDIO' },
        'oi',
      );
      expect(conversa.conciliarAnexo).toHaveBeenCalledOnce();
      expect(anexos.descartarTemporario).not.toHaveBeenCalled();
    });

    it('a conversa virou denúncia neste turno: também guarda', async () => {
      const { servico, anexos, conversa } = montar();
      conversa.situacaoParaAnexo
        .mockResolvedValueOnce('sem_coleta')
        .mockResolvedValueOnce('denuncia');
      await servico.atender(entrada(await arquivo(ogg)));
      expect(anexos.guardar).toHaveBeenCalledOnce();
    });

    it('dúvida comum: lê local primeiro e depois a OpenAI transcreve', async () => {
      const { servico, anexos, conversa, openai, fetchMock } = montar({
        status: 200,
        corpo: { texto: 'como funciona o encaminhamento', segundos: 3 },
      });
      conversa.motorDeAudio.mockResolvedValue('OPENAI');
      const responder = vi.fn(async () => 'R');
      const saida = await servico.atender(
        entrada(await arquivo(ogg), responder),
      );
      expect((fetchMock.mock.calls[0] as [string])[0]).toContain(
        '/transcrever',
      );
      expect(openai.transcrever).toHaveBeenCalledOnce();
      expect(responder).toHaveBeenCalledWith('quero marcar uma consulta');
      expect(saida.transcricao).toBe('quero marcar uma consulta');
      expect(anexos.guardar).not.toHaveBeenCalled();
    });

    it('dúvida: se a OpenAI falhar vale o texto local', async () => {
      const { servico, conversa, openai } = montar({
        status: 200,
        corpo: { texto: 'como funciona o encaminhamento', segundos: 3 },
      });
      conversa.motorDeAudio.mockResolvedValue('OPENAI');
      openai.transcrever.mockRejectedValue(new TranscricaoOpenAiErro('FALHOU'));
      const responder = vi.fn(async () => 'R');
      await servico.atender(entrada(await arquivo(ogg), responder));
      expect(responder).toHaveBeenCalledWith('como funciona o encaminhamento');
    });

    it('denúncia falada no passo de dúvida nunca vai à OpenAI e fica como evidência', async () => {
      const { servico, anexos, conversa, openai } = montar({
        status: 200,
        corpo: { texto: 'o servidor fulano cobra propina no posto' },
      });
      conversa.motorDeAudio.mockResolvedValue('OPENAI');
      conversa.situacaoParaAnexo
        .mockResolvedValueOnce('sem_coleta')
        .mockResolvedValueOnce('denuncia');
      await servico.atender(entrada(await arquivo(ogg)));
      expect(openai.transcrever).not.toHaveBeenCalled();
      expect(anexos.guardar).toHaveBeenCalledOnce();
    });

    it('pedido curto de denúncia: segue com o texto local, abre a coleta e não vira evidência', async () => {
      const { servico, anexos, conversa, openai } = montar({
        status: 200,
        corpo: { texto: 'Quero fazer uma denúncia.' },
      });
      conversa.motorDeAudio.mockResolvedValue('OPENAI');
      conversa.situacaoParaAnexo
        .mockResolvedValueOnce('sem_coleta')
        .mockResolvedValueOnce('denuncia');
      const responder = vi.fn(async () => 'R');
      await servico.atender(entrada(await arquivo(ogg), responder));
      expect(responder).toHaveBeenCalledWith('Quero fazer uma denúncia.');
      expect(openai.transcrever).not.toHaveBeenCalled();
      expect(anexos.guardar).not.toHaveBeenCalled();
    });

    it.each([
      'o médico cobrou dinheiro de mim',
      'o enfermeiro me xingou na fila',
      'a médica bateu no meu filho',
    ])(
      'relato sem palavra-chave no passo de dúvida fica local: %s',
      async (texto) => {
        const { servico, conversa, openai } = montar({
          status: 200,
          corpo: { texto },
        });
        conversa.motorDeAudio.mockResolvedValue('OPENAI');
        await servico.atender(entrada(await arquivo(ogg)));
        expect(openai.transcrever).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['menu', 'LOCAL', 0],
      ['protocolo', 'LOCAL', 0],
      ['coleta', 'LOCAL', 0],
      ['dúvida', 'OPENAI', 1],
    ] as const)(
      'passo %s: motor %s, OpenAI chamada %s vez(es)',
      async (_passo, motor, chamadas) => {
        const { servico, conversa, openai } = montar({
          status: 200,
          corpo: { texto: 'como funciona o encaminhamento' },
        });
        conversa.motorDeAudio.mockResolvedValue(motor);
        await servico.atender(entrada(await arquivo(ogg)));
        expect(openai.transcrever).toHaveBeenCalledTimes(chamadas);
      },
    );

    it('denúncia nunca usa a OpenAI', async () => {
      const { servico, conversa, openai, fetchMock } = montar();
      conversa.situacaoParaAnexo.mockResolvedValue('denuncia');
      await servico.atender(entrada(await arquivo(ogg)));
      expect(openai.transcrever).not.toHaveBeenCalled();
      expect((fetchMock.mock.calls[0] as [string])[0]).toContain(
        '/transcrever',
      );
    });

    it('falha na transcrição: pede para repetir, repete a pergunta e não chama o fluxo', async () => {
      const { servico, conversa } = montar({
        status: 200,
        corpo: { texto: '' },
      });
      const caminho = await arquivo(ogg);
      const responder = vi.fn(async () => 'R');
      const saida = await servico.atender(entrada(caminho, responder));
      expect(saida.resposta).toContain('repetir ou escrever');
      expect(saida.transcricao).toBeUndefined();
      expect(conversa.avisarAudio).toHaveBeenCalledOnce();
      expect(responder).not.toHaveBeenCalled();
      expect(existsSync(caminho)).toBe(false);
    });

    it('apaga o arquivo e propaga o erro quando o fluxo falha', async () => {
      const { servico } = montar();
      const caminho = await arquivo(ogg);
      await expect(
        servico.atender(
          entrada(
            caminho,
            vi.fn(async () => {
              throw new Error('n8n');
            }),
          ),
        ),
      ).rejects.toThrow('n8n');
      expect(existsSync(caminho)).toBe(false);
    });

    it('falha ao guardar a evidência não derruba a resposta', async () => {
      const { servico, anexos, conversa } = montar();
      conversa.situacaoParaAnexo.mockResolvedValue('denuncia');
      anexos.guardar.mockRejectedValueOnce(new Error('banco'));
      const caminho = await arquivo(ogg);
      await expect(servico.atender(entrada(caminho))).resolves.toMatchObject({
        resposta: 'R',
      });
      expect(existsSync(caminho)).toBe(false);
    });
  });
});
