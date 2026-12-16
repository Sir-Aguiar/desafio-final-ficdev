import { Module } from '@nestjs/common';
import { ProcessoModule } from '../processo/processo.module.js';
import { ItemController } from './item.controller.js';
import { ItemService } from './item.service.js';

@Module({
  imports: [ProcessoModule],
  controllers: [ItemController],
  providers: [ItemService],
  exports: [ItemService],
})
export class ItemModule {}
