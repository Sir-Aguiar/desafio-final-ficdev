import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule } from './config/config.module.js';
import { FilaModule } from './infra/fila/fila.module.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { CatalogoModule } from './modules/catalogo/catalogo.module.js';
import { AtendimentoModule } from './modules/atendimento/atendimento.module.js';
import { ProcessoModule } from './modules/processo/processo.module.js';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    FilaModule,
    CatalogoModule,
    AtendimentoModule,
    ProcessoModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
