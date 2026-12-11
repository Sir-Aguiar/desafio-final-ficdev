import { Module } from '@nestjs/common';
import { RedisModule } from '../redis/redis.module.js';
import { FilaService } from './fila.service.js';

@Module({
  imports: [RedisModule],
  providers: [FilaService],
  exports: [FilaService],
})
export class FilaModule {}
