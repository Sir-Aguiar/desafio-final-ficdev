import { Inject, Injectable } from '@nestjs/common';
import type {
  CodigoCategoria,
  Prisma,
} from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import {
  ChatbotRepository,
  type OrientacaoRegistrada,
} from './chatbot.repository.js';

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

  inserirSeAusente({
    orientacao,
    ...dados
  }: Prisma.RecebimentoChatbotUncheckedCreateInput & {
    orientacao?: OrientacaoRegistrada;
  }) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.recebimentoChatbot.createMany({
          data: [dados],
          skipDuplicates: true,
        });
        if (count && orientacao && dados.servicoCategoriaId) {
          await tx.atendimento.create({
            data: {
              servicoCategoriaId: dados.servicoCategoriaId,
              acao: 'ORIENTAR',
              canal: orientacao.canal,
              desfecho: 'ORIENTADO',
            },
          });
        }
        return tx.recebimentoChatbot.findUniqueOrThrow({
          where: { id: dados.id },
          select,
        });
      }),
    );
  }
}
