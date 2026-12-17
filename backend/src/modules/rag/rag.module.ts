import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module.js';
import { OpenaiModule } from '../../infra/openai/openai.module.js';
import { PrismaTrechoRepository } from './repositories/prisma-trecho.repository.js';
import { TrechoRepository } from './repositories/trecho.repository.js';
import { RagService } from './rag.service.js';
import { RespostaService } from './resposta.service.js';

@Module({
  imports: [OpenaiModule, AuditoriaModule],
  providers: [
    { provide: TrechoRepository, useClass: PrismaTrechoRepository },
    RagService,
    RespostaService,
  ],
  exports: [RagService, RespostaService],
})
export class RagModule {}
