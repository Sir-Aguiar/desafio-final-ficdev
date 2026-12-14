import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import { persistir, dbOf } from '../../../infra/prisma/db.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CatalogoRepository } from '../../catalogo/repositories/catalogo.repository.js';
import {
  AtendimentoRepository,
  type RegistrarAtendimento,
} from './atendimento.repository.js';

@Injectable()
export class PrismaAtendimentoRepository implements AtendimentoRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CatalogoRepository) private readonly catalogo: CatalogoRepository,
  ) {}

  buscar(id: string, tx?: Prisma.TransactionClient) {
    return persistir(() =>
      dbOf(this.prisma, tx).atendimento.findUnique({ where: { id } }),
    );
  }

  registrar({
    acao,
    canal,
    processoId,
    servicoCategoriaId,
  }: RegistrarAtendimento) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        if (canal === 'ANONIMO') {
          throw new ApplicationError(
            422,
            'Atendimento anônimo requer confirmação de abertura.',
          );
        }
        await this.catalogo.exigirAcaoHabilitada(servicoCategoriaId, acao, tx);
        if (processoId) {
          const processo = await tx.processo.findUniqueOrThrow({
            where: { id: processoId },
            select: {
              modalidade: true,
              servicoCategoria: { select: { categoriaCodigo: true } },
            },
          });
          if (processo.modalidade === 'ANONIMA') {
            throw new ApplicationError(
              409,
              'Manifestação anônima admite somente o registro final.',
            );
          }
          if (
            acao === 'ACOMPANHAR' &&
            processo.servicoCategoria.categoriaCodigo !== 'MANIFESTACOES'
          ) {
            throw new ApplicationError(
              422,
              'Acompanhamento requer uma manifestação.',
            );
          }
          if (
            acao === 'CONFERIR' &&
            processo.servicoCategoria.categoriaCodigo !== 'SOLICITACOES'
          ) {
            throw new ApplicationError(
              422,
              'Conferência requer uma solicitação.',
            );
          }
        }
        const desfechos = {
          ORIENTAR: 'ORIENTADO',
          CONFERIR: 'DOCUMENTOS_CONFERIDOS',
          ACOMPANHAR: processoId
            ? 'ACOMPANHAMENTO_LOCAL'
            : 'ENCAMINHADO_CANAL_EXTERNO',
        } as const;
        return tx.atendimento.create({
          data: {
            acao,
            canal,
            processoId,
            servicoCategoriaId,
            desfecho: desfechos[acao],
          },
        });
      }),
    );
  }
}
