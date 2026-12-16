import { Module } from '@nestjs/common';
import { ArquivoService } from './arquivo.service.js';

@Module({
  providers: [ArquivoService],
  exports: [ArquivoService],
})
export class ArquivoModule {}
