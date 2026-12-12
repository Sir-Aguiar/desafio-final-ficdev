import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule } from './config/config.module.js';
import { FilaModule } from './infra/fila/fila.module.js';

@Module({
  imports: [ConfigModule, FilaModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
