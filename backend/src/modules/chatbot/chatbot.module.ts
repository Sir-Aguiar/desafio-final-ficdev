import { WhatsappCanalService } from './whatsapp-canal.service.js';
import { RedisModule } from '../../infra/redis/redis.module.js';
import { WhatsappGestorController } from './whatsapp-gestor.controller.js';
import { WhatsappGestorGuard } from './whatsapp-gestor.guard.js';
import { WhatsappGestorService } from './whatsapp-gestor.service.js';
import { WhatsappController } from './whatsapp.controller.js';
import { Module } from '@nestjs/common';
import { ChatbotController } from './chatbot.controller.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ChatbotService } from './chatbot.service.js';
import { ChatbotRepository } from './repositories/chatbot.repository.js';
import { PrismaChatbotRepository } from './repositories/prisma-chatbot.repository.js';

@Module({
  imports: [RedisModule],
  controllers: [
    ChatbotController,
    WhatsappController,
    WhatsappGestorController,
  ],
  providers: [
    ChatbotGuard,
    ChatbotService,
    WhatsappGestorGuard,
    WhatsappGestorService,
    WhatsappCanalService,
    { provide: ChatbotRepository, useClass: PrismaChatbotRepository },
  ],
})
export class ChatbotModule {}
