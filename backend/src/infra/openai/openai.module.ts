import { Module } from '@nestjs/common';
import { IaModule } from '../../modules/ia/ia.module.js';
import { EmbeddingService } from './embedding.service.js';
import { GeracaoService } from './geracao.service.js';
import { TranscricaoOpenAiService } from './transcricao.service.js';

@Module({
  imports: [IaModule],
  providers: [EmbeddingService, GeracaoService, TranscricaoOpenAiService],
  exports: [EmbeddingService, GeracaoService, TranscricaoOpenAiService],
})
export class OpenaiModule {}
