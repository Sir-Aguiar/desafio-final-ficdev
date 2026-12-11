import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { EnvService } from '../../config/env.service.js';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis;

  constructor(env: EnvService) {
    this.client = new Redis(env.get('REDIS_URL'), {
      maxRetriesPerRequest: 3,
      retryStrategy(times: number) {
        return Math.min(times * 200, 2000);
      },
    });
    this.client.on('error', (error: Error) => {
      this.logger.error(error.message);
    });
  }

  async onModuleDestroy() {
    await this.client.quit();
  }
}
