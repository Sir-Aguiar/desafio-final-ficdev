import { Header } from '@nestjs/common';
import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  Param,
  Query,
  Headers,
  UseGuards,
  Inject,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/auth-user.js';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { ChatbotGuard } from '../chatbot/chatbot.guard.js';
import { RelatorioService } from './relatorio.service.js';
import {
  IntegracaoHeadersDto,
  ReceberRelatorioDto,
  TextoRelatorioDto,
  DecidirRelatorioDto,
} from './dto/relatorio.dto.js';
@Controller('painel/relatorios')
@ApiBearerAuth('bearer')
export class RelatorioController {
  constructor(
    @Inject(RelatorioService) private readonly service: RelatorioService,
  ) {}
  @Header('Cache-Control', 'no-store')
  @Get()
  @ApiOperation({ summary: 'Lista relatorios' })
  listar(@Query('situacao') situacao?: string) {
    return this.service.listar(situacao);
  }
  @Header('Cache-Control', 'no-store')
  @Get(':id')
  @ApiOperation({ summary: 'Detalha relatorio' })
  buscar(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.buscar(id);
  }
  @Put(':id/texto') @ApiOperation({ summary: 'Edita minuta' }) editar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: TextoRelatorioDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.editar(id, dados, user.id);
  }
  @Post(':id/decisao') @ApiOperation({ summary: 'Decide revisao' }) decidir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: DecidirRelatorioDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.decidir(id, dados, user.id);
  }
  @Header('Cache-Control', 'no-store')
  @Get(':id/publicacao')
  @ApiOperation({ summary: 'Consulta versao publicada' })
  publicada(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.publicada(id);
  }
}
@Public()
@UseGuards(ChatbotGuard)
@Controller('v1/relatorios/minutas')
export class ReceberRelatorioController {
  constructor(
    @Inject(RelatorioService) private readonly service: RelatorioService,
  ) {}
  @Post() @ApiOperation({ summary: 'Recebe minuta gerencial' }) receber(
    @Headers() headers: IntegracaoHeadersDto,
    @Body() dados: ReceberRelatorioDto,
  ) {
    return this.service.receber(headers['idempotency-key'], dados);
  }
}
