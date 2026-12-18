import { Module } from '@nestjs/common';
import { ChatbotGuard } from '../chatbot/chatbot.guard.js';
import { PrismaTrilhaRepository } from './repositories/prisma-trilha.repository.js';
import { TrilhaRepository } from './repositories/trilha.repository.js';
import { ReplayController, TrilhaGravacaoController } from './trilha.controller.js';
import { TrilhaService } from './trilha.service.js';

@Module({
  controllers: [TrilhaGravacaoController, ReplayController],
  providers: [
    ChatbotGuard,
    TrilhaService,
    { provide: TrilhaRepository, useClass: PrismaTrilhaRepository },
  ],
  exports: [TrilhaService],
})
export class TrilhaModule {}
