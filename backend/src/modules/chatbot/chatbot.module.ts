import { RedisModule } from '../../infra/redis/redis.module.js';
import { WhatsappController } from './whatsapp.controller.js';
import { Module } from '@nestjs/common';
import { ChatbotController } from './chatbot.controller.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ChatbotService } from './chatbot.service.js';
import { ChatbotRepository } from './repositories/chatbot.repository.js';
import { PrismaChatbotRepository } from './repositories/prisma-chatbot.repository.js';

@Module({
  imports: [RedisModule],
  controllers: [ChatbotController, WhatsappController],
  providers: [
    ChatbotGuard,
    ChatbotService,
    { provide: ChatbotRepository, useClass: PrismaChatbotRepository },
  ],
})
export class ChatbotModule {}
