import { Public } from '../auth/guards/jwt-auth.guard.js';
import { ChatbotGuard } from '../chatbot/chatbot.guard.js';
import { UseGuards } from '@nestjs/common';
import { Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { paginate } from '../../common/pagination/pagination.types.js';
import {
  GetItensDto,
  ClassificacaoDto,
  EncaminhamentoDto,
} from './dto/item.dto.js';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  TextoDto,
  DecisaoDto,
  PedirComplementoDto,
  BuscarFontesDto,
  MinutaDto,
  ConfirmarVereditoDto,
  RestaurarOriginalDto,
} from './dto/revisao.dto.js';
import { ItemService } from './item.service.js';
import { CurrentUser, type AuthUser } from '../auth/auth-user.js';

@ApiBearerAuth('bearer')
@Controller('painel/itens')
// Protegido pelo guard JWT global (`AuthModule`).
export class ItemController {
  constructor(@Inject(ItemService) private readonly itens: ItemService) {}

  @ApiOperation({ summary: 'Lista itens' })
  @Get()
  @Header('Cache-Control', 'no-store')
  async listar(@Query() query: GetItensDto) {
    const { itens, total } = await this.itens.listar(query);
    return paginate(itens, total, query);
  }
  @Put(':id/classificacao')
  @ApiOperation({ summary: 'Confirma classificacao' })
  classificar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: ClassificacaoDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.itens.alterarManifestacao(id, dados.versao, user.id, dados);
  }
  @Post(':id/encaminhamentos')
  @ApiOperation({ summary: 'Encaminhamento simulado' })
  encaminhar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: EncaminhamentoDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.itens.alterarManifestacao(id, dados.versao, user.id, dados);
  }

  @ApiOperation({ summary: 'Detalha item' })
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detalhar(@Param('id', ParseUUIDPipe) id: string) {
    return this.itens.detalhar(id);
  }

  @ApiOperation({ summary: 'Busca trechos vigentes para a revisão' })
  @Get(':id/fontes')
  @Header('Cache-Control', 'no-store')
  fontes(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() dados: BuscarFontesDto,
  ) {
    return this.itens.fontes(id, dados.busca);
  }

  @ApiOperation({ summary: 'Solicita complemento no mesmo protocolo' })
  @Post(':id/complemento')
  @HttpCode(200)
  pedir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: PedirComplementoDto,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.itens.pedirComplemento(
      id,
      dados.versao,
      dados.orientacao,
      gestor.id,
    );
  }

  @ApiOperation({ summary: 'Edita texto' })
  @Put(':id/texto')
  salvar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: TextoDto,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.itens.salvarTexto(
      id,
      dados.versao,
      dados.texto,
      gestor.id,
      dados.trechos,
    );
  }

  @ApiOperation({ summary: 'Salva a minuta como nova versão (texto rico)' })
  @Put(':id/minuta')
  salvarMinuta(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: MinutaDto,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.itens.salvarMinuta(id, dados.versao, dados.texto, gestor.id);
  }

  @ApiOperation({ summary: 'Lista as versões da minuta' })
  @Get(':id/minuta/versoes')
  @Header('Cache-Control', 'no-store')
  versoesMinuta(@Param('id', ParseUUIDPipe) id: string) {
    return this.itens.versoesMinuta(id);
  }

  @ApiOperation({ summary: 'Lê uma versão da minuta' })
  @Get(':id/minuta/versoes/:n')
  @Header('Cache-Control', 'no-store')
  versaoMinuta(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('n', ParseIntPipe) n: number,
  ) {
    return this.itens.versaoMinuta(id, n);
  }

  @ApiOperation({ summary: 'Volta ao texto original da IA em nova versão' })
  @Post(':id/minuta/restaurar-original')
  @HttpCode(200)
  restaurarOriginal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: RestaurarOriginalDto,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.itens.restaurarOriginal(id, dados.versao, gestor.id);
  }

  @ApiOperation({ summary: 'Confirma o veredito digitando a frase' })
  @Post(':id/veredito/confirmar')
  @HttpCode(200)
  confirmarVeredito(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: ConfirmarVereditoDto,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.itens.confirmarVeredito(id, dados, gestor.id);
  }

  @ApiOperation({ summary: 'Registra decisao humana' })
  @Post(':id/decisao')
  @HttpCode(200)
  decidir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: DecisaoDto,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.itens.decidir(id, dados, gestor.id);
  }
}

@Public()
@UseGuards(ChatbotGuard)
@Controller('v1/manifestacoes')
export class SugestaoManifestacaoController {
  constructor(@Inject(ItemService) private readonly itens: ItemService) {}
  @Post(':id/sugestao')
  @ApiOperation({ summary: 'Recebe sugestao de classificacao' })
  async sugerir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: ClassificacaoDto,
  ) {
    const item = await this.itens.alterarManifestacao(id, dados.versao, null, {
      classificacao: dados.classificacao,
      orgaoSugerido: dados.orgaoSugerido,
      justificativa: dados.justificativa,
      sugestao: true,
    });
    return {
      id: item.id,
      versao: item.versao,
      classificacaoSugerida: item.classificacaoSugerida,
    };
  }
}
