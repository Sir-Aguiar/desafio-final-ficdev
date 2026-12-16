import { Module } from '@nestjs/common';
import { RedisModule } from '../../infra/redis/redis.module.js';
import { ProcessoModule } from '../processo/processo.module.js';
import { ItemController } from './item.controller.js';
import { ItemService } from './item.service.js';
import { SessaoController } from './sessao.controller.js';
import { SessaoGuard } from './sessao.guard.js';
import { SessaoService } from './sessao.service.js';

@Module({
  imports: [ProcessoModule, RedisModule],
  controllers: [ItemController, SessaoController],
  providers: [ItemService, SessaoService, SessaoGuard],
  exports: [ItemService],
})
export class ItemModule {}
