import { Module } from '@nestjs/common';
import { FilaModule } from '../../infra/fila/fila.module.js';
import { AnexoController } from './anexo.controller.js';
import { AnexoService } from './anexo.service.js';

@Module({
  imports: [FilaModule],
  controllers: [AnexoController],
  providers: [AnexoService],
  exports: [AnexoService],
})
export class AnexoModule {}
