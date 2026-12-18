import { WhatsappCanalService } from './whatsapp-canal.service.js';
import { RedisModule } from '../../infra/redis/redis.module.js';
import { WhatsappGestorController } from './whatsapp-gestor.controller.js';
import { WhatsappGestorService } from './whatsapp-gestor.service.js';
import { WebController } from './web.controller.js';
import { WhatsappController } from './whatsapp.controller.js';
import { Module } from '@nestjs/common';
import { ChatbotController } from './chatbot.controller.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ChatbotService } from './chatbot.service.js';
import { ConversaService } from './conversa.service.js';
import { FerramentasController } from './ferramentas.controller.js';
import { InatividadeService } from './inatividade.service.js';
import { ItemModule } from '../item/item.module.js';
import { AnexoModule } from '../anexo/anexo.module.js';
import { IaModule } from '../ia/ia.module.js';
import { OpenaiModule } from '../../infra/openai/openai.module.js';
import { AudioService } from './audio.service.js';
import { RagModule } from '../rag/rag.module.js';
import { TitularModule } from '../titular/titular.module.js';
import { TrilhaModule } from '../trilha/trilha.module.js';
import { ChatbotRepository } from './repositories/chatbot.repository.js';
import { PrismaChatbotRepository } from './repositories/prisma-chatbot.repository.js';

@Module({
  imports: [
    RedisModule,
    ItemModule,
    RagModule,
    AnexoModule,
    IaModule,
    OpenaiModule,
    TrilhaModule,
    TitularModule,
  ],
  controllers: [
    ChatbotController,
    FerramentasController,
    WebController,
    WhatsappController,
    WhatsappGestorController,
  ],
  providers: [
    ChatbotGuard,
    AudioService,
    ChatbotService,
    ConversaService,
    InatividadeService,
    WhatsappGestorService,
    WhatsappCanalService,
    { provide: ChatbotRepository, useClass: PrismaChatbotRepository },
  ],
})
export class ChatbotModule {}
