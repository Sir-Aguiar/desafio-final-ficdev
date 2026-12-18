import { AuditoriaModule } from './modules/auditoria/auditoria.module.js';
import { TrilhaModule } from './modules/trilha/trilha.module.js';
import { RelatorioModule } from './modules/relatorio/relatorio.module.js';
import { Module } from '@nestjs/common';
import { ZodValidationPipe } from 'nestjs-zod';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule } from './config/config.module.js';
import { FilaModule } from './infra/fila/fila.module.js';
import { PrismaModule } from './infra/prisma/prisma.module.js';
import { CatalogoModule } from './modules/catalogo/catalogo.module.js';
import { AtendimentoModule } from './modules/atendimento/atendimento.module.js';
import { ProcessoModule } from './modules/processo/processo.module.js';
import { UserModule } from './modules/user/user.module.js';
import { ChatbotModule } from './modules/chatbot/chatbot.module.js';
import { DocumentoModule } from './modules/documento/documento.module.js';
import { ItemModule } from './modules/item/item.module.js';
import { AnexoModule } from './modules/anexo/anexo.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ApplicationErrorFilter } from './common/filters/application-error.filter.js';
import { ZodValidationPipe as LoginValidationPipe } from './common/http/zod-validation.pipe.js';

@Module({
  imports: [
    AuditoriaModule,
    TrilhaModule,
    RelatorioModule,
    ConfigModule,
    PrismaModule,
    FilaModule,
    CatalogoModule,
    AtendimentoModule,
    ProcessoModule,
    UserModule,
    DocumentoModule,
    ChatbotModule,
    ItemModule,
    AnexoModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_PIPE, useClass: LoginValidationPipe },
    { provide: APP_FILTER, useClass: ApplicationErrorFilter },
  ],
})
export class AppModule {}
