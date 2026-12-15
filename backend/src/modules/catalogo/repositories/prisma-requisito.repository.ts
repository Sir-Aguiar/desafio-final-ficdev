import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import {
  RequisitoRepository,
  type AtualizacaoRequisito,
  type CadastroRequisito,
  type FiltroRequisito,
} from './requisito.repository.js';

const requisitoGravado = {
  id: true,
  servicoId: true,
  codigo: true,
  nome: true,
  obrigatorio: true,
  ativo: true,
} satisfies Prisma.RequisitoDocumentalSelect;

@Injectable()
export class PrismaRequisitoRepository implements RequisitoRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  criar({ servicoId, codigo, nome, obrigatorio }: CadastroRequisito) {
    return persistir(() =>
      this.prisma.requisitoDocumental.create({
        data: { servicoId, codigo, nome, obrigatorio },
        select: requisitoGravado,
      }),
    );
  }

  listar(servicoId: string, { page, limit, ativo }: FiltroRequisito) {
    const where: Prisma.RequisitoDocumentalWhereInput = {
      servicoId,
      ...(ativo === undefined ? {} : { ativo }),
    };
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const [requisitos, total] = await Promise.all([
          tx.requisitoDocumental.findMany({
            where,
            select: requisitoGravado,
            orderBy: [{ codigo: 'asc' }, { id: 'asc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          tx.requisitoDocumental.count({ where }),
        ]);
        return { requisitos, total };
      }),
    );
  }

  buscar(servicoId: string, id: string) {
    return persistir(() =>
      this.prisma.requisitoDocumental.findFirst({
        where: { id, servicoId },
        select: requisitoGravado,
      }),
    );
  }

  async editar(
    servicoId: string,
    id: string,
    { nome, obrigatorio, ativo }: AtualizacaoRequisito,
  ) {
    const atual = await this.buscar(servicoId, id);
    if (!atual) return null;
    return persistir(() =>
      this.prisma.requisitoDocumental.update({
        where: { id },
        data: { nome, obrigatorio, ativo },
        select: requisitoGravado,
      }),
    );
  }
}
