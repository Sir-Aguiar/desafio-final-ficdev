import { Module } from '@nestjs/common';
import { IaService } from './ia.service.js';
import { UsoOpenAiService } from './uso-openai.service.js';

@Module({
  providers: [IaService, UsoOpenAiService],
  exports: [IaService, UsoOpenAiService],
})
export class IaModule {}
