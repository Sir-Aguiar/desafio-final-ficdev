import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { TitularRepository } from './titular.repository.js';

@Injectable()
export class PrismaTitularRepository extends TitularRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    super();
  }

  obterOuCriar(dados: {
    cpfHash: string;
    cpfCifrado: Buffer;
    chaveVersao: number;
  }) {
    return this.prisma.titular.upsert({
      where: { cpfHash: dados.cpfHash },
      // Titular já existente fica como está: nada é reescrito.
      update: {},
      create: {
        cpfHash: dados.cpfHash,
        cpfCifrado: new Uint8Array(dados.cpfCifrado),
        chaveVersao: dados.chaveVersao,
        atualizadoEm: new Date(),
      },
      select: { id: true },
    });
  }

  buscarPorHash(cpfHash: string) {
    return this.prisma.titular.findUnique({
      where: { cpfHash },
      select: { id: true },
    });
  }

  buscarPorId(id: string) {
    return this.prisma.titular.findUnique({
      where: { id },
      select: { id: true, cpfCifrado: true, chaveVersao: true },
    });
  }
}
