import { ItemRepository } from './repositories/item.repository.js';
import { PrismaItemRepository } from './repositories/prisma-item.repository.js';
import { Module } from '@nestjs/common';
import { ProcessoModule } from '../processo/processo.module.js';
import {
  SugestaoManifestacaoController,
  ItemController,
} from './item.controller.js';
import { ItemService } from './item.service.js';
import { PreVereditoService } from './pre-veredito.service.js';
import { IaModule } from '../ia/ia.module.js';
import { RagModule } from '../rag/rag.module.js';

@Module({
  imports: [ProcessoModule, RagModule, IaModule],
  controllers: [ItemController, SugestaoManifestacaoController],
  providers: [
    ItemService,
    PreVereditoService,
    { provide: ItemRepository, useClass: PrismaItemRepository },
  ],
  exports: [ItemService, PreVereditoService],
})
export class ItemModule {}
