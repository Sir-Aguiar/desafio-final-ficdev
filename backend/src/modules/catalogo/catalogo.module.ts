import { Module } from '@nestjs/common';
import { CatalogoController } from './catalogo.controller.js';
import { CatalogoService } from './catalogo.service.js';
import { CatalogoRepository } from './repositories/catalogo.repository.js';
import { PrismaCatalogoRepository } from './repositories/prisma-catalogo.repository.js';

@Module({
  controllers: [CatalogoController],
  providers: [
    { provide: CatalogoRepository, useClass: PrismaCatalogoRepository },
    CatalogoService,
  ],
  exports: [CatalogoRepository],
})
export class CatalogoModule {}
