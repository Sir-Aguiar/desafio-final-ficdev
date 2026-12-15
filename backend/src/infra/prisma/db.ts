import { Prisma } from '../../generated/prisma/client.js';
import { ApplicationError } from '../../common/errors/application-error.js';
import type { PrismaService } from './prisma.service.js';

export function dbOf(prisma: PrismaService, tx?: Prisma.TransactionClient) {
  return tx ?? prisma;
}

export async function persistir<T>(executar: () => Promise<T>): Promise<T> {
  try {
    return await executar();
  } catch (erro) {
    if (!(erro instanceof Prisma.PrismaClientKnownRequestError)) throw erro;
    const mensagens: Record<string, string> = {
      P2002: 'Registro duplicado.',
      P2003: 'Referência inválida para a operação.',
      P2025: 'Registro não encontrado.',
      P2034: 'Conflito de atualização. Repita a operação.',
    };
    throw new ApplicationError(
      ApplicationError.prismaErrorToHttpStatus(erro.code),
      mensagens[erro.code] ?? 'Falha de persistência.',
      erro,
    );
  }
}
