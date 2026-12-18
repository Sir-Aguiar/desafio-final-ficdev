import { randomUUID } from 'node:crypto';
import type { EnvService } from '../../config/env.service.js';
import type { ConversaService } from './conversa.service.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import type { AudioService } from './audio.service.js';
import { WebController } from './web.controller.js';

function montar(chave: string | undefined = 'chave') {
  const conversa = {
    responder: vi.fn(async () => 'oi, como posso ajudar?'),
    lerMinuta: vi.fn(async () => null),
    coletaAtiva: vi.fn(async () => true),
    apagar: vi.fn(async () => {}),
    dentroDoLimiteDoIp: vi.fn(async () => true),
    situacaoParaAnexo: vi.fn(async () => 'ok' as string),
    avisarAudio: vi.fn(async (_s: string, aviso: string) => aviso),
    conciliarAnexo: vi.fn(async () => {}),
  };
  const audio = {
    atender: vi.fn(async (_entrada: unknown) => ({
      resposta: 'resposta ao áudio',
      transcricao: 'quero uma consulta',
    })),
  };
  const anexos = {
    baixarDoWeb: vi.fn(
      async () => ({ ok: true, temporario: '/tmp/x' }) as unknown,
    ),
    receberDoWeb: vi.fn(
      async () => ({ ok: true, duplicado: false }) as unknown,
    ),
  };
  const env = {
    get: (nome: string) => (nome === 'WA_N8N_HEADER_KEY' ? chave : undefined),
  } as unknown as EnvService;
  return {
    conversa,
    anexos,
    audio,
    controller: new WebController(
      env,
      conversa as unknown as ConversaService,
      anexos as unknown as AnexoService,
      audio as unknown as AudioService,
    ),
  };
}

const pedido = (remoto: string, cabecalhos: Record<string, string> = {}) => {
  const minusculos = Object.fromEntries(
    Object.entries(cabecalhos).map(([k, v]) => [k.toLowerCase(), v]),
  );
  return {
    socket: { remoteAddress: remoto },
    headers: minusculos,
    get: (nome: string) => minusculos[nome.toLowerCase()],
  } as never;
};
const interno = () => pedido('172.18.0.9');

describe('chat web', () => {
  it('envia o texto à mesma conversa do WhatsApp, sem destino e como web', async () => {
    const { controller, conversa } = montar();
    const sessao = randomUUID();
    const mensagem = randomUUID();

    await expect(
      controller.enviar({ sessao, mensagem, texto: 'oi' }, interno()),
    ).resolves.toEqual({ resposta: 'oi, como posso ajudar?', minuta: false });

    expect(conversa.responder).toHaveBeenCalledWith(
      sessao,
      mensagem,
      'oi',
      expect.any(Function),
      expect.any(Function),
      undefined,
      { web: true },
    );
  });

  it.each([
    { sessao: 'nao-e-uuid', mensagem: randomUUID(), texto: 'oi' },
    { sessao: randomUUID(), mensagem: randomUUID(), texto: '' },
    { sessao: randomUUID(), mensagem: randomUUID(), texto: 'x'.repeat(4001) },
    { sessao: randomUUID(), mensagem: randomUUID() },
  ])('recusa entrada inválida', async (corpo) => {
    const { controller, conversa } = montar();
    await expect(controller.enviar(corpo, interno())).rejects.toThrow(
      'Entrada inválida.',
    );
    expect(conversa.responder).not.toHaveBeenCalled();
  });

  it('não vaza o erro interno', async () => {
    const { controller, conversa } = montar();
    conversa.responder.mockRejectedValue(new Error('segredo interno'));
    await expect(
      controller.enviar(
        {
          sessao: randomUUID(),
          mensagem: randomUUID(),
          texto: 'oi',
        },
        interno(),
      ),
    ).rejects.toThrow('Falha no atendimento.');
  });

  it('informa se a coleta ainda vale e apaga a conversa', async () => {
    const { controller, conversa } = montar();
    const sessao = randomUUID();
    await expect(controller.estado({ sessao })).resolves.toEqual({
      ativa: true,
    });
    await expect(controller.apagar({ sessao })).resolves.toEqual({
      apagada: true,
    });
    expect(conversa.apagar).toHaveBeenCalledWith(sessao);
  });

  it('não entrega minuta de sessão que não registrou', async () => {
    const { controller } = montar();
    await expect(controller.minuta({ sessao: randomUUID() })).rejects.toThrow(
      'Minuta indisponível.',
    );
  });

  describe('IP do cidadão e limite', () => {
    const corpo = (texto: string) => ({
      sessao: randomUUID(),
      mensagem: randomUUID(),
      texto,
    });

    it('usa o IP do cabeçalho vindo da rede interna', async () => {
      const { controller, conversa } = montar();
      await controller.enviar(
        corpo('oi'),
        pedido('172.18.0.9', { 'X-Cidadao-IP': '203.0.113.5' }),
      );
      expect(conversa.dentroDoLimiteDoIp).toHaveBeenCalledWith('203.0.113.5');
    });

    it('cabeçalho forjado vindo da internet não muda o IP considerado', async () => {
      const { controller, conversa } = montar();
      await controller.enviar(
        corpo('oi'),
        pedido('198.51.100.20', { 'X-Cidadao-IP': '203.0.113.5' }),
      );
      expect(conversa.dentroDoLimiteDoIp).toHaveBeenCalledWith('198.51.100.20');
    });

    it('acima do limite responde 429 e não chama a conversa', async () => {
      const { controller, conversa } = montar();
      conversa.dentroDoLimiteDoIp.mockResolvedValue(false);
      await expect(controller.enviar(corpo('oi'), interno())).rejects.toThrow(
        'Muitas mensagens',
      );
      expect(conversa.responder).not.toHaveBeenCalled();
    });

    it('a urgência nunca é barrada pelo limite de IP', async () => {
      const { controller, conversa } = montar();
      conversa.dentroDoLimiteDoIp.mockResolvedValue(false);
      await controller.enviar(corpo('estou com falta de ar'), interno());
      expect(conversa.responder).toHaveBeenCalledTimes(1);
    });
  });

  describe('anexo', () => {
    const consulta = {
      sessao: randomUUID(),
      mensagem: randomUUID(),
      tipo: 'IMAGEM',
    };
    const arquivo = (tamanho?: number) =>
      pedido(
        '172.18.0.9',
        tamanho ? { 'content-length': String(tamanho) } : {},
      );

    it('segue o mesmo fluxo do WhatsApp quando a coleta aceita', async () => {
      const { controller, anexos, conversa } = montar();
      await expect(
        controller.receberAnexo(consulta, arquivo()),
      ).resolves.toEqual({
        resposta: 'Recebi seu arquivo e vou analisá-lo. Pode continuar.',
        aceito: true,
      });
      expect(anexos.receberDoWeb).toHaveBeenCalledWith(
        {
          sessaoRef: consulta.sessao,
          origemId: consulta.mensagem,
          categoria: 'IMAGEM',
        },
        expect.anything(),
        50 * 1024 * 1024,
      );
      expect(conversa.conciliarAnexo).toHaveBeenCalled();
    });

    it.each(['sem_coleta', 'responder_antes', 'denuncia'])(
      'recusa fora da coleta ou em denúncia (%s) sem ler o arquivo',
      async (situacao) => {
        const { controller, anexos, conversa } = montar();
        conversa.situacaoParaAnexo.mockResolvedValue(situacao);
        const saida = await controller.receberAnexo(consulta, arquivo());
        expect(saida.aceito).toBe(false);
        expect(anexos.receberDoWeb).not.toHaveBeenCalled();
      },
    );

    it('recusa acima de 50 MB pelo tamanho declarado, antes de ler', async () => {
      const { controller, anexos } = montar();
      const saida = await controller.receberAnexo(
        consulta,
        arquivo(51 * 1024 * 1024),
      );
      expect(saida).toEqual({
        resposta: expect.stringContaining('50 MB'),
        aceito: false,
      });
      expect(anexos.receberDoWeb).not.toHaveBeenCalled();
    });

    it('recusa acima do teto durante a leitura e tipo inválido na consulta', async () => {
      const { controller, anexos } = montar();
      anexos.receberDoWeb.mockResolvedValue({ ok: false, motivo: 'GRANDE' });
      expect((await controller.receberAnexo(consulta, arquivo())).aceito).toBe(
        false,
      );
      await expect(
        controller.receberAnexo({ ...consulta, tipo: 'PDF' }, arquivo()),
      ).rejects.toThrow('Entrada inválida.');
    });
  });

  describe('áudio', () => {
    const consulta = { sessao: randomUUID(), mensagem: randomUUID() };
    const corpo = (tamanho?: number) =>
      pedido(
        '172.18.0.9',
        tamanho ? { 'content-length': String(tamanho) } : {},
      );

    it('transcreve e devolve a resposta e o que foi entendido', async () => {
      const { controller, audio, anexos } = montar();
      await expect(controller.receberAudio(consulta, corpo())).resolves.toEqual(
        {
          resposta: 'resposta ao áudio',
          transcricao: 'quero uma consulta',
          aceito: true,
          minuta: false,
        },
      );
      expect(anexos.baixarDoWeb).toHaveBeenCalledWith(
        expect.anything(),
        50 * 1024 * 1024,
      );
      expect(audio.atender).toHaveBeenCalledWith(
        expect.objectContaining({
          sessaoRef: consulta.sessao,
          origemId: consulta.mensagem,
          canal: 'WEB',
          temporario: '/tmp/x',
        }),
      );
    });

    it('o texto transcrito segue o fluxo do texto digitado, como web', async () => {
      const { controller, audio, conversa } = montar();
      await controller.receberAudio(consulta, corpo());
      const { responder } = audio.atender.mock.calls[0]![0] as {
        responder: (texto: string) => Promise<string>;
      };
      await responder('quero uma consulta');
      expect(conversa.responder).toHaveBeenCalledWith(
        consulta.sessao,
        consulta.mensagem,
        'quero uma consulta',
        expect.any(Function),
        expect.any(Function),
        undefined,
        { web: true },
      );
    });

    it('recusa acima de 50 MB pelo tamanho declarado, sem ler', async () => {
      const { controller, anexos } = montar();
      const saida = await controller.receberAudio(
        consulta,
        corpo(51 * 1024 * 1024),
      );
      expect(saida.aceito).toBe(false);
      expect(anexos.baixarDoWeb).not.toHaveBeenCalled();
    });

    it('avisa e pede para repetir quando o corpo passa do teto ou falha', async () => {
      const { controller, anexos, audio } = montar();
      anexos.baixarDoWeb.mockResolvedValue({ ok: false, motivo: 'GRANDE' });
      expect((await controller.receberAudio(consulta, corpo())).aceito).toBe(
        false,
      );
      anexos.baixarDoWeb.mockResolvedValue({ ok: false, motivo: 'DOWNLOAD' });
      expect(await controller.receberAudio(consulta, corpo())).toMatchObject({
        aceito: false,
        resposta: expect.stringContaining('repetir'),
      });
      expect(audio.atender).not.toHaveBeenCalled();
    });

    it('respeita o limite por IP e a entrada inválida', async () => {
      const { controller, conversa } = montar();
      conversa.dentroDoLimiteDoIp.mockResolvedValue(false);
      await expect(
        controller.receberAudio(consulta, corpo()),
      ).rejects.toMatchObject({ status: 429 });
      await expect(
        controller.receberAudio({ sessao: 'x' }, corpo()),
      ).rejects.toThrow('Entrada inválida.');
    });

    it('devolve 502 se o atendimento falhar', async () => {
      const { controller, audio } = montar();
      audio.atender.mockRejectedValueOnce(new Error('falha'));
      await expect(
        controller.receberAudio(consulta, corpo()),
      ).rejects.toMatchObject({ status: 502 });
    });
  });
});
