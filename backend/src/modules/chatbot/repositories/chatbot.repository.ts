import type {
  CodigoCategoria,
  Prisma,
} from '../../../generated/prisma/client.js';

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
  }): Promise<RecebimentoChatbot>;
}
