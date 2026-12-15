import { Module } from '@nestjs/common';
import { CatalogoRepository } from './repositories/catalogo.repository.js';
import { PrismaCatalogoRepository } from './repositories/prisma-catalogo.repository.js';

@Module({
  providers: [
    { provide: CatalogoRepository, useClass: PrismaCatalogoRepository },
  ],
  exports: [CatalogoRepository],
})
export class CatalogoModule {}
