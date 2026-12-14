import { Module } from '@nestjs/common';
import { CatalogoModule } from '../catalogo/catalogo.module.js';
import { AtendimentoRepository } from './repositories/atendimento.repository.js';
import { PrismaAtendimentoRepository } from './repositories/prisma-atendimento.repository.js';

@Module({
  imports: [CatalogoModule],
  providers: [
    { provide: AtendimentoRepository, useClass: PrismaAtendimentoRepository },
  ],
  exports: [AtendimentoRepository],
})
export class AtendimentoModule {}
