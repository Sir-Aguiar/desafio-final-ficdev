import { Module } from '@nestjs/common';
import { CatalogoModule } from '../catalogo/catalogo.module.js';
import { ProcessoRepository } from './repositories/processo.repository.js';
import { PrismaProcessoRepository } from './repositories/prisma-processo.repository.js';

@Module({
  imports: [CatalogoModule],
  providers: [
    { provide: ProcessoRepository, useClass: PrismaProcessoRepository },
  ],
  exports: [ProcessoRepository],
})
export class ProcessoModule {}
