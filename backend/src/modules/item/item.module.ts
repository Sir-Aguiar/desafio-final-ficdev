import { ItemRepository } from './repositories/item.repository.js';
import { PrismaItemRepository } from './repositories/prisma-item.repository.js';
import { Module } from '@nestjs/common';
import { ProcessoModule } from '../processo/processo.module.js';
import {
  SugestaoManifestacaoController,
  ItemController,
} from './item.controller.js';
import { ItemService } from './item.service.js';

@Module({
  imports: [ProcessoModule],
  controllers: [ItemController, SugestaoManifestacaoController],
  providers: [
    ItemService,
    { provide: ItemRepository, useClass: PrismaItemRepository },
  ],
  exports: [ItemService],
})
export class ItemModule {}
