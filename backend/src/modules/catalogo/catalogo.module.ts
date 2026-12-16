import { Module } from '@nestjs/common';
import { CatalogoController } from './catalogo.controller.js';
import { CatalogoService } from './catalogo.service.js';
import { CatalogoRepository } from './repositories/catalogo.repository.js';
import { PrismaCatalogoRepository } from './repositories/prisma-catalogo.repository.js';
import { PrismaRequisitoRepository } from './repositories/prisma-requisito.repository.js';
import { RequisitoRepository } from './repositories/requisito.repository.js';

@Module({
  controllers: [CatalogoController],
  providers: [
    { provide: CatalogoRepository, useClass: PrismaCatalogoRepository },
    { provide: RequisitoRepository, useClass: PrismaRequisitoRepository },
    CatalogoService,
  ],
  exports: [CatalogoRepository],
})
export class CatalogoModule {}
