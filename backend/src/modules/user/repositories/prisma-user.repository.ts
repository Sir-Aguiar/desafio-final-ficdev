import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { UserRepository, type CadastroUser } from './user.repository.js';

const selecaoUser = {
  id: true,
  nome: true,
  email: true,
  ativo: true,
  versaoSessao: true,
  criadoEm: true,
  atualizadoEm: true,
} satisfies Prisma.UserSelect;

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async criar({ nome, email, senhaHash }: CadastroUser) {
    if (!senhaHash.trim()) {
      throw new ApplicationError(422, 'Informe o hash da senha.');
    }
    return persistir(() =>
      this.prisma.user.create({
        data: { nome, email: normalizarEmail(email), senhaHash },
        select: selecaoUser,
      }),
    );
  }

  buscar(id: string) {
    return persistir(() =>
      this.prisma.user.findUnique({ where: { id }, select: selecaoUser }),
    );
  }

  buscarPorEmail(email: string) {
    return persistir(() =>
      this.prisma.user.findUnique({
        where: { email: normalizarEmail(email) },
        select: selecaoUser,
      }),
    );
  }

  async buscarCredenciais(email: string) {
    const gestores = await persistir(() =>
      this.prisma.user.findMany({
        where: {
          email: { equals: normalizarEmail(email), mode: 'insensitive' },
        },
        select: {
          id: true,
          nome: true,
          email: true,
          senhaHash: true,
          versaoSessao: true,
          ativo: true,
        },
        take: 2,
      }),
    );
    return gestores.length === 1 ? gestores[0] : null;
  }

  listar() {
    return persistir(() =>
      this.prisma.user.findMany({
        select: selecaoUser,
        orderBy: [{ nome: 'asc' }, { id: 'asc' }],
      }),
    );
  }

  desativar(id: string) {
    return persistir(() =>
      this.prisma.user.update({
        where: { id },
        data: { ativo: false },
        select: selecaoUser,
      }),
    );
  }
}
