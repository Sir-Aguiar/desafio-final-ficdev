import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import type { EnvService } from '../../config/env.service.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import { assinaturaBiano } from './biano.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import type { AudioService } from './audio.service.js';
import type { ConversaService } from './conversa.service.js';
import type { WhatsappCanalService } from './whatsapp-canal.service.js';
import { WhatsappController } from './whatsapp.controller.js';

const variaveis: Record<string, string> = {
  WA_PROXY_SHARED_SECRET: 'proxy',
  WA_SESSION_SECRET: 's'.repeat(32),
  WA_N8N_HEADER_KEY: 'chave',
  WA_GRAPH_VERSION: 'v1.0',
};

function montar() {
  const dados = new Map<string, string>();
  const redis = {
    client: {
      set: async (chave: string, valor: string, ...op: unknown[]) => {
        if (op.includes('NX') && dados.has(chave)) return null;
        dados.set(chave, valor);
        return 'OK';
      },
      get: async (chave: string) => dados.get(chave) ?? null,
      del: async (chave: string) => Number(dados.delete(chave)),
    },
  };
  const responder = vi.fn<(...args: unknown[]) => Promise<string>>(
    async () => 'ok',
  );
  const situacao = vi.fn(async () => 'ok');
  const receberDaMeta = vi.fn(async () => ({ ok: true, duplicado: false }));
  const conciliarAnexo = vi.fn(
    async (): Promise<string | undefined> => undefined,
  );
  const baixarDaMeta = vi.fn(
    async () => ({ ok: true, temporario: '/tmp/a' }) as unknown,
  );
  const atender = vi.fn(async (_entrada: unknown) => ({
    resposta: 'resposta ao áudio',
    transcricao: 'preciso de uma consulta',
  }));
  const controller = new WhatsappController(
    { get: (nome: string) => variaveis[nome] } as unknown as EnvService,
    redis as unknown as RedisService,
    {
      credenciais: async () => ({ phoneNumberId: '12345', token: 't' }),
    } as unknown as WhatsappCanalService,
    {
      responder,
      situacaoParaAnexo: situacao,
      conciliarAnexo,
      retirarMinuta: async () => null,
      avisarAudio: async (_s: string, aviso: string) => aviso,
    } as unknown as ConversaService,
    { receberDaMeta, baixarDaMeta } as unknown as AnexoService,
    { atender } as unknown as AudioService,
  );
  return {
    controller,
    responder,
    situacao,
    receberDaMeta,
    conciliarAnexo,
    baixarDaMeta,
    atender,
  };
}

function receber(
  controller: WhatsappController,
  mensagens: { id: string; from: string; type: string }[] &
    Record<string, unknown>[],
  { phoneId = '12345', assinatura = '' } = {},
) {
  const corpo = {
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: phoneId },
              messages: mensagens.map((m) => ({ ...m, text: { body: 'oi' } })),
            },
          },
        ],
      },
    ],
  };
  const rawBody = Buffer.from(JSON.stringify(corpo));
  const ts = String(Math.floor(Date.now() / 1000));
  return controller.receber(
    { rawBody, body: corpo } as unknown as RawBodyRequest<Request>,
    ts,
    assinatura || assinaturaBiano(rawBody, ts, 'proxy'),
  );
}

const texto = (id: string, from: string) => ({ id, from, type: 'text' });

describe('webhook do WhatsApp', () => {
  const enviar = vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => ({
    ok: true,
  }));
  beforeEach(() => {
    enviar.mockClear();
    vi.stubGlobal('fetch', enviar);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('responde a qualquer número, com uma sessão por remetente', async () => {
    const { controller, responder } = montar();
    await receber(controller, [
      texto('a', '5565911111111'),
      texto('b', '5511922222222'),
      texto('c', '5565911111111'),
    ]);
    const sessoes = responder.mock.calls.map(([sessao]) => sessao);
    expect(sessoes[0]).not.toBe(sessoes[1]);
    expect(sessoes[2]).toBe(sessoes[0]);
    expect(enviar).toHaveBeenCalledTimes(3);
  });

  it('não repete a reentrega e ignora outro número de destino e tipos sem suporte', async () => {
    const { controller, responder } = montar();
    await receber(controller, [texto('a', '5565911111111')]);
    await receber(controller, [texto('a', '5565911111111')]);
    await receber(controller, [texto('b', '5565911111111')], {
      phoneId: '99999',
    });
    await receber(controller, [
      { id: 'c', from: '5565911111111', type: 'reaction' },
    ]);
    expect(responder).toHaveBeenCalledOnce();
  });

  describe('anexos de mídia', () => {
    const imagem = (legenda?: string) => ({
      id: 'm1',
      from: '5565911111111',
      type: 'image',
      text: undefined,
      image: { id: 'media-1', ...(legenda ? { caption: legenda } : {}) },
    });
    const respostas = () =>
      enviar.mock.calls.map(([, o]) => JSON.stringify(o)).join();

    it('guarda a imagem com coleta ativa, sem passar pelo workflow', async () => {
      const { controller, responder, receberDaMeta } = montar();
      await receber(controller, [imagem()]);
      expect(receberDaMeta).toHaveBeenCalledWith(
        expect.objectContaining({ categoria: 'IMAGEM', mediaId: 'media-1' }),
      );
      expect(responder).not.toHaveBeenCalled();
      expect(respostas()).toContain('Recebi seu arquivo');
    });

    it('M-1: concilia o anexo com o fim da coleta depois do download', async () => {
      const { controller, conciliarAnexo } = montar();
      await receber(controller, [imagem()]);
      expect(conciliarAnexo).toHaveBeenCalledOnce();
    });

    it('recusa arquivo fora de uma coleta e não baixa nada', async () => {
      const { controller, situacao, receberDaMeta } = montar();
      situacao.mockResolvedValueOnce('sem_coleta');
      await receber(controller, [imagem()]);
      expect(receberDaMeta).not.toHaveBeenCalled();
      expect(respostas()).toContain('Só recebo arquivos durante');
    });

    it('avisa quando o download ou o tipo falham', async () => {
      const { controller, receberDaMeta } = montar();
      receberDaMeta.mockResolvedValueOnce({
        ok: false,
        motivo: 'TIPO',
      } as never);
      await receber(controller, [imagem()]);
      expect(respostas()).toContain('Não consegui ler esse arquivo');
    });

    it('QA-CPF2-08: PDF recebe aviso claro de que só imagem vale, sem passar pelo workflow nem baixar', async () => {
      const { controller, responder, receberDaMeta, baixarDaMeta } = montar();
      await receber(controller, [
        { id: 'p1', from: '5565911111111', type: 'document' },
      ]);
      expect(respostas()).toContain('Só aceito imagem como documento');
      expect(receberDaMeta).not.toHaveBeenCalled();
      expect(baixarDaMeta).not.toHaveBeenCalled();
      expect(responder).not.toHaveBeenCalled();
    });

    it('complemento com documento: a resposta do serviço substitui o aviso genérico', async () => {
      const { controller, conciliarAnexo } = montar();
      conciliarAnexo.mockResolvedValueOnce(
        'Recebi o documento de apoio' as never,
      );
      await receber(controller, [imagem()]);
      expect(respostas()).toContain('Recebi o documento de apoio');
      expect(respostas()).not.toContain('Recebi seu arquivo');
    });

    it('trata urgência na legenda como mensagem de texto', async () => {
      const { controller, responder, receberDaMeta } = montar();
      await receber(controller, [imagem('socorro')]);
      expect(responder).toHaveBeenCalledOnce();
      expect(receberDaMeta).not.toHaveBeenCalled();
    });
  });

  describe('áudio', () => {
    const audio = (tipo: 'audio' | 'voice' = 'audio') => ({
      id: 'a1',
      from: '5565911111111',
      type: tipo,
      text: undefined,
      [tipo]: { id: 'media-a' },
    });
    const respostas = () =>
      enviar.mock.calls.map(([, o]) => JSON.stringify(o)).join();

    it.each(['audio', 'voice'] as const)(
      'transcreve a mensagem %s e responde pelo fluxo do texto',
      async (tipo) => {
        const { controller, baixarDaMeta, atender, receberDaMeta, responder } =
          montar();
        await receber(controller, [audio(tipo)]);
        expect(baixarDaMeta).toHaveBeenCalledWith(
          'media-a',
          expect.objectContaining({ versao: 'v1.0' }),
        );
        expect(receberDaMeta).not.toHaveBeenCalled();
        expect(atender).toHaveBeenCalledWith(
          expect.objectContaining({ canal: 'WHATSAPP', temporario: '/tmp/a' }),
        );
        expect(respostas()).toContain('Entendi seu áudio');
        expect(respostas()).toContain('resposta ao áudio');
        const { responder: seguir } = atender.mock.calls[0]![0] as {
          responder: (texto: string) => Promise<string>;
        };
        await seguir('preciso de uma consulta');
        expect(responder).toHaveBeenCalledWith(
          expect.any(String),
          expect.any(String),
          'preciso de uma consulta',
          expect.any(Function),
          expect.any(Function),
          '5565911111111',
        );
      },
    );

    it('avisa quando o download falha, sem travar o fluxo', async () => {
      const { controller, baixarDaMeta, atender } = montar();
      baixarDaMeta.mockResolvedValueOnce({ ok: false, motivo: 'DOWNLOAD' });
      await receber(controller, [audio()]);
      expect(atender).not.toHaveBeenCalled();
      expect(respostas()).toContain('repetir ou escrever');
    });

    it('não repete a reentrega do mesmo áudio', async () => {
      const { controller, atender } = montar();
      await receber(controller, [audio()]);
      await receber(controller, [audio()]);
      expect(atender).toHaveBeenCalledOnce();
    });
  });

  it('recusa assinatura inválida', async () => {
    const { controller, responder } = montar();
    await expect(
      receber(controller, [texto('a', '5565911111111')], {
        assinatura: '0'.repeat(64),
      }),
    ).rejects.toMatchObject({ status: 401 });
    expect(responder).not.toHaveBeenCalled();
  });

  it('avisa que recebeu quando a resposta demora (M-8)', async () => {
    vi.useFakeTimers();
    const { controller, responder } = montar();
    responder.mockImplementationOnce(
      () => new Promise((r) => setTimeout(() => r('pronta'), 12_000)),
    );
    const pedido = receber(controller, [texto('a', '5565911111111')]);
    await vi.advanceTimersByTimeAsync(12_000);
    await pedido;
    expect(enviar.mock.calls.map(([, o]) => JSON.stringify(o))).toEqual([
      expect.stringContaining('Recebi sua mensagem'),
      expect.stringContaining('pronta'),
    ]);
    vi.useRealTimers();
  });
});
