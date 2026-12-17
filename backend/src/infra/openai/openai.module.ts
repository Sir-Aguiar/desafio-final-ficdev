import { Module } from '@nestjs/common';
import { EmbeddingService } from './embedding.service.js';
import { GeracaoService } from './geracao.service.js';

@Module({
  providers: [EmbeddingService, GeracaoService],
  exports: [EmbeddingService, GeracaoService],
})
export class OpenaiModule {}
