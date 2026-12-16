import { Header } from '@nestjs/common';
import { Body, Post, Query, UseGuards } from '@nestjs/common';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { ChatbotGuard } from '../chatbot/chatbot.guard.js';
import { EventoDto, GetAuditoriaDto } from './dto/auditoria.dto.js';
import { Controller, Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuditoriaService } from './auditoria.service.js';
@Controller('painel/auditoria')
@ApiBearerAuth('bearer')
export class AuditoriaController {
  constructor(
    @Inject(AuditoriaService) private readonly service: AuditoriaService,
  ) {}
  @Header('Cache-Control', 'no-store')
  @Get()
  @ApiOperation({ summary: 'Consulta auditoria' })
  listar(@Query() query: GetAuditoriaDto) {
    return this.service.listar(query);
  }
}
@Public()
@UseGuards(ChatbotGuard)
@Controller('v1/auditoria/eventos')
export class EventoController {
  constructor(
    @Inject(AuditoriaService) private readonly service: AuditoriaService,
  ) {}
  @Post() @ApiOperation({ summary: 'Registra evento tecnico' }) receber(
    @Body() dados: EventoDto,
  ) {
    return this.service.receber(dados);
  }
}
