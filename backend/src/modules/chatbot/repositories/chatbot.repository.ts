import type {
  Canal,
  CodigoCategoria,
  Prisma,
} from '../../../generated/prisma/client.js';

/** Atendimento de orientação lido pelas views do painel (`analitico`). */
export type OrientacaoRegistrada = { canal: Canal };

export type RecebimentoChatbot = {
  id: string;
  tipo: string;
  atendimentoId: string;
  resumo: Prisma.JsonValue;
};

export abstract class ChatbotRepository {
  abstract buscarRecebimento(id: string): Promise<RecebimentoChatbot | null>;
  abstract buscarVinculo(
    servico: string,
    categoria: CodigoCategoria,
  ): Promise<{ id: string } | null>;
  abstract inserirSeAusente(dados: {
    id: string;
    atendimentoId: string;
    tipo: string;
    servicoCategoriaId?: string;
    resumo: Prisma.InputJsonObject;
    /** Só na primeira gravação do recebimento: reentrega não duplica. */
    orientacao?: OrientacaoRegistrada;
  }): Promise<RecebimentoChatbot>;
}
