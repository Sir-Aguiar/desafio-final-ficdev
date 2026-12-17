import { Module } from '@nestjs/common';
import {
  AuditoriaController,
  EventoController,
} from './auditoria.controller.js';
import { AuditoriaService } from './auditoria.service.js';
import { AuditoriaRepository } from './repositories/auditoria.repository.js';
import { PrismaAuditoriaRepository } from './repositories/prisma-auditoria.repository.js';
@Module({
  controllers: [AuditoriaController, EventoController],
  providers: [
    AuditoriaService,
    { provide: AuditoriaRepository, useClass: PrismaAuditoriaRepository },
  ],
  exports: [AuditoriaService],
})
export class AuditoriaModule {}
