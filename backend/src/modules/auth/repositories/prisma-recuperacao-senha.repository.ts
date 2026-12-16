import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { RecuperacaoSenhaRepository } from './recuperacao-senha.repository.js';

// Todas as escritas bloqueiam primeiro o gestor, inclusive a substituição do pedido.
async function bloquearGestor(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "operacao"."User" WHERE "id" = ${id}::uuid FOR UPDATE`;
}
async function agora(tx: Prisma.TransactionClient) {
  const [registro] = await tx.$queryRaw<
    { agora: Date }[]
  >`SELECT clock_timestamp() AS agora`;
  return registro.agora;
}

@Injectable()
export class PrismaRecuperacaoSenhaRepository implements RecuperacaoSenhaRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async registrar(email: string, pedidoId: string) {
    await persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const candidatos = await tx.user.findMany({
          where: { email: { equals: email, mode: 'insensitive' } },
          select: { id: true },
          take: 2,
        });
        if (candidatos.length !== 1) return;
        const userId = candidatos[0].id;
        await bloquearGestor(tx, userId);
        const gestor = await tx.user.findUnique({ where: { id: userId } });
        if (!gestor?.ativo || gestor.email.toLowerCase() !== email) return;
        const solicitadoEm = await agora(tx);
        const dados = {
          pedidoId,
          solicitadoEm,
          expiraEm: new Date(solicitadoEm.getTime() + 30 * 60_000),
          tokenHash: null,
          utilizadoEm: null,
        };
        await tx.recuperacaoSenha.upsert({
          where: { userId },
          create: { userId, ...dados },
          update: dados,
        });
      }),
    );
  }

  prepararEntrega(pedidoId: string, tokenHash: string) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const pedido = await tx.recuperacaoSenha.findUnique({
          where: { pedidoId },
        });
        if (!pedido) return null;
        await bloquearGestor(tx, pedido.userId);
        const instante = await agora(tx);
        const alterado = await tx.recuperacaoSenha.updateMany({
          where: {
            pedidoId,
            utilizadoEm: null,
            expiraEm: { gt: instante },
            user: { ativo: true },
          },
          data: { tokenHash },
        });
        if (!alterado.count) return null;
        const gestor = await tx.user.findUniqueOrThrow({
          where: { id: pedido.userId },
          select: { email: true },
        });
        return { email: gestor.email, expiraEm: pedido.expiraEm };
      }),
    );
  }

  async tokenValido(tokenHash: string) {
    return persistir(async () => {
      const registros = await this.prisma.$queryRaw<{ userId: string }[]>`
        SELECT r."userId" FROM "operacao"."RecuperacaoSenha" r
        JOIN "operacao"."User" u ON u."id" = r."userId"
        WHERE r."tokenHash" = ${tokenHash} AND r."utilizadoEm" IS NULL
          AND r."expiraEm" > clock_timestamp() AND u."ativo" = true`;
      return registros.length === 1;
    });
  }

  consumir(tokenHash: string, senhaHash: string) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const pedido = await tx.recuperacaoSenha.findUnique({
          where: { tokenHash },
        });
        if (!pedido) return false;
        await bloquearGestor(tx, pedido.userId);
        const instante = await agora(tx);
        const consumido = await tx.recuperacaoSenha.updateMany({
          where: {
            pedidoId: pedido.pedidoId,
            tokenHash,
            utilizadoEm: null,
            expiraEm: { gt: instante },
            user: { ativo: true },
          },
          data: { utilizadoEm: instante, tokenHash: null },
        });
        if (!consumido.count) return false;
        await tx.user.update({
          where: { id: pedido.userId },
          data: { senhaHash, versaoSessao: { increment: 1 } },
        });
        return true;
      }),
    );
  }
}
