import { EnvService } from '../../config/env.service.js';
import { ApplicationError } from '../../common/errors/application-error.js';
import { GerarDto } from './dto/gerar.dto.js';
import { Header, StreamableFile } from '@nestjs/common';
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
    @Inject(EnvService) private readonly env: EnvService,
  ) {}
  @Post('gerar')
  @ApiOperation({ summary: 'Gera a minuta da visão geral' })
  gerar(@Body() dados: GerarDto, @CurrentUser() user: AuthUser) {
    return this.service.gerar(dados, user.id);
  }
  @Get(':id/pdf')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Prévia ou PDF aprovado' })
  async pdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('previa') previa?: string,
  ) {
    const r = await this.service.exigir(id);
    const draft = previa === '1';
    if (!draft && !r.publicadaVersao) await this.service.publicada(id);
    const versoes = r.versoes as {
      versao: number;
      texto: string;
      pacote?: object;
    }[];
    const v = draft
      ? versoes.at(-1)
      : versoes.find((x) => x.versao === r.publicadaVersao);
    if (!v) throw new ApplicationError(422, 'Versão indisponível.');
    const url = this.env.get('PYTHON_API_URL') ?? 'http://backend-python:8000';
    try {
      const resp = await fetch(url + '/minuta-gerencial', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + this.env.get('CHATBOT_API_TOKEN'),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pacote: v.pacote ?? r.pacote,
          texto: v.texto,
          versao: v.versao,
          previa: draft,
        }),
        signal: AbortSignal.timeout(15000),
        redirect: 'error',
      });
      if (!resp.ok) throw new Error();
      return new StreamableFile(Buffer.from(await resp.arrayBuffer()), {
        type: 'application/pdf',
        disposition:
          (draft ? 'inline' : 'attachment') +
          '; filename="minuta-gerencial.pdf"',
      });
    } catch {
      throw new ApplicationError(502, 'Não foi possível gerar o PDF.');
    }
  }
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
