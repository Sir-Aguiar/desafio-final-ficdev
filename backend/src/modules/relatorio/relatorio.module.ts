import { Module } from '@nestjs/common';
import {
  RelatorioController,
  ReceberRelatorioController,
} from './relatorio.controller.js';
import { RelatorioService } from './relatorio.service.js';
import { RelatorioRepository } from './repositories/relatorio.repository.js';
import { PrismaRelatorioRepository } from './repositories/prisma-relatorio.repository.js';
@Module({
  controllers: [RelatorioController, ReceberRelatorioController],
  providers: [
    RelatorioService,
    { provide: RelatorioRepository, useClass: PrismaRelatorioRepository },
  ],
})
export class RelatorioModule {}
