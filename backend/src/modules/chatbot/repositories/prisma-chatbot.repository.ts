import { Inject, Injectable } from '@nestjs/common';
import type {
  CodigoCategoria,
  Prisma,
} from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { ChatbotRepository } from './chatbot.repository.js';

const select = {
  id: true,
  atendimentoId: true,
  tipo: true,
  resumo: true,
} as const;

@Injectable()
export class PrismaChatbotRepository implements ChatbotRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  buscarRecebimento(id: string) {
    return persistir(() =>
      this.prisma.recebimentoChatbot.findUnique({ where: { id }, select }),
    );
  }

  buscarVinculo(servico: string, categoria: CodigoCategoria) {
    return persistir(() =>
      this.prisma.servicoCategoria.findFirst({
        where: {
          ativo: true,
          categoriaCodigo: categoria,
          servico: { codigo: servico, ativo: true },
        },
        select: { id: true },
      }),
    );
  }

  inserirSeAusente(dados: Prisma.RecebimentoChatbotUncheckedCreateInput) {
    return persistir(() =>
      this.prisma.recebimentoChatbot.upsert({
        where: { id: dados.id },
        create: dados,
        update: { id: dados.id },
        select,
      }),
    );
  }
}
