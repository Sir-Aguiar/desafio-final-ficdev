import { ChatbotService } from './chatbot.service.js';
import type { ChatbotRepository } from './repositories/chatbot.repository.js';

function montar() {
  const inserirSeAusente = vi.fn(async (dados: { resumo: object }) => ({
    id: 'r1',
    atendimentoId: 'a1',
    tipo: 'ATENDIMENTO',
    resumo: dados.resumo,
  }));
  const repositorio = {
    buscarRecebimento: vi.fn().mockResolvedValue(null),
    buscarVinculo: vi.fn().mockResolvedValue({ id: 'vinculo-orientacao' }),
    inserirSeAusente,
  };
  return {
    service: new ChatbotService(repositorio as unknown as ChatbotRepository),
    inserirSeAusente,
  };
}

const atendimento = (desfecho: string, servico = 'SES01') => ({
  atendimentoId: 'a1',
  servico,
  macrofluxo: 'ORIENTACAO' as const,
  tipo: 'ATENDIMENTO' as const,
  resumo: { desfecho },
  canal: 'WEB' as const,
  desfecho,
});

describe('ChatbotService: orientação no painel', () => {
  it.each(['ORIENTACAO_COM_FONTE', 'ORIENTACAO_SEM_TRECHO_HOMOLOGADO'])(
    'dúvida com desfecho %s vira atendimento de orientação',
    async (desfecho) => {
      const { service, inserirSeAusente } = montar();

      await service.registrar('r1', atendimento(desfecho));

      expect(inserirSeAusente).toHaveBeenCalledWith(
        expect.objectContaining({
          servicoCategoriaId: 'vinculo-orientacao',
          orientacao: { canal: 'PORTAL' },
        }),
      );
    },
  );

  it('distingue WhatsApp do portal no filtro de canal', async () => {
    const { service, inserirSeAusente } = montar();
    await service.registrar('r1', {
      ...atendimento('ORIENTACAO_COM_FONTE'),
      canal: 'WHATSAPP',
    });
    expect(inserirSeAusente).toHaveBeenCalledWith(
      expect.objectContaining({ orientacao: { canal: 'CHATBOT' } }),
    );
  });

  it.each(['CONFIRMAR_ASSUNTO', 'CANCELADO'])(
    'turno sem orientação (%s) não conta no painel',
    async (desfecho) => {
      const { service, inserirSeAusente } = montar();

      await service.registrar('r1', atendimento(desfecho));

      expect(inserirSeAusente.mock.calls[0][0]).toMatchObject({
        orientacao: undefined,
      });
    },
  );

  it('solicitação não é contada como orientação', async () => {
    const { service, inserirSeAusente } = montar();

    await service.registrar('r1', {
      ...atendimento('ORIENTACAO_COM_FONTE'),
      macrofluxo: 'SOLICITACAO',
    });

    expect(inserirSeAusente.mock.calls[0][0]).toMatchObject({
      orientacao: undefined,
    });
  });
});
