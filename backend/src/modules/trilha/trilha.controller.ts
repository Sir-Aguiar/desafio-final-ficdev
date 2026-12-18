import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/auth-user.js';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { ChatbotGuard } from '../chatbot/chatbot.guard.js';
import {
  CatalogoReplayDto,
  DetalheReplayDto,
  ListaReplayDto,
  PassoDto,
} from './dto/trilha.dto.js';
import { TrilhaService } from './trilha.service.js';

/** Gravação para o n8n e o backend. Nenhuma rota pública lê a trilha. */
@Public()
@UseGuards(ChatbotGuard)
@Controller('v1/trilha')
export class TrilhaGravacaoController {
  constructor(@Inject(TrilhaService) private readonly service: TrilhaService) {}

  @Post('passos')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Grava um passo do atendimento (idempotente pela chave)' })
  gravar(@Body() passo: PassoDto) {
    return this.service.gravar(passo);
  }
}

/** Leitura para qualquer gestor logado (guard JWT global). Só leitura. */
@ApiBearerAuth('bearer')
@Controller('painel/replay')
export class ReplayController {
  constructor(@Inject(TrilhaService) private readonly service: TrilhaService) {}

  @Get('atendimentos')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Lista atendimentos para o replay' })
  listar(@Query() filtros: ListaReplayDto) {
    return this.service.listar(filtros);
  }

  @Get('atendimentos/:ref')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Passos, resumo e custo de um atendimento' })
  detalhe(
    @Param('ref', ParseUUIDPipe) ref: string,
    @Query() consulta: DetalheReplayDto,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.service.detalhe(ref, consulta, gestor.id);
  }

  @Get('catalogo')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Esqueleto do fluxo: nós e ligações' })
  catalogo(@Query() consulta: CatalogoReplayDto) {
    return this.service.catalogo(consulta.versao);
  }
}
