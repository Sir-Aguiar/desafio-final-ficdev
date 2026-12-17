import { randomUUID } from 'node:crypto';
import type { EnvService } from '../../config/env.service.js';
import type { ConversaService } from './conversa.service.js';
import { WebController } from './web.controller.js';

function montar(chave: string | undefined = 'chave') {
  const conversa = {
    responder: vi.fn(async () => 'oi, como posso ajudar?'),
    lerMinuta: vi.fn(async () => null),
    coletaAtiva: vi.fn(async () => true),
    apagar: vi.fn(async () => {}),
  };
  const env = {
    get: (nome: string) => (nome === 'WA_N8N_HEADER_KEY' ? chave : undefined),
  } as unknown as EnvService;
  return {
    conversa,
    controller: new WebController(env, conversa as unknown as ConversaService),
  };
}

describe('chat web', () => {
  it('envia o texto à mesma conversa do WhatsApp, sem destino e como web', async () => {
    const { controller, conversa } = montar();
    const sessao = randomUUID();
    const mensagem = randomUUID();

    await expect(
      controller.enviar({ sessao, mensagem, texto: 'oi' }),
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
    await expect(controller.enviar(corpo)).rejects.toThrow('Entrada inválida.');
    expect(conversa.responder).not.toHaveBeenCalled();
  });

  it('não vaza o erro interno', async () => {
    const { controller, conversa } = montar();
    conversa.responder.mockRejectedValue(new Error('segredo interno'));
    await expect(
      controller.enviar({
        sessao: randomUUID(),
        mensagem: randomUUID(),
        texto: 'oi',
      }),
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
});
