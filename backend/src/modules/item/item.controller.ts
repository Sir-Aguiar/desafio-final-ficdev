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
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { TextoDto, DecisaoDto } from './dto/revisao.dto.js';
import { ItemService } from './item.service.js';
import { CurrentUser, type AuthUser } from '../auth/auth-user.js';

// O PostgreSQL recusa o caractere nulo.
const semNulo = (maximo: number) =>
  z
    .string()
    .max(maximo)
    .refine((v) => !v.includes('\u0000'), 'Caractere inválido.');

const edicao = z.strictObject({
  versao: z.number().int().positive(),
  // Cabe em uma mensagem do WhatsApp junto do cabeçalho.
  texto: semNulo(3000),
});

class TextoDto extends createZodDto(edicao) {}
class DecisaoDto extends createZodDto(
  edicao.extend({
    decisao: z.enum(['APROVADA', 'CORRECAO_SOLICITADA', 'REPROVADA']),
    justificativa: semNulo(500).optional(),
    veredito: z.enum(['VIAVEL', 'NAO_VIAVEL']).optional(),
  }),
) {}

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

  @ApiOperation({ summary: 'Edita texto' })
  @Put(':id/texto')
  salvar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: TextoDto,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.itens.salvarTexto(id, dados.versao, dados.texto, gestor.id);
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
  sugerir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: ClassificacaoDto,
  ) {
    return this.itens.alterarManifestacao(id, dados.versao, null, {
      classificacao: dados.classificacao,
      orgaoSugerido: dados.orgaoSugerido,
      justificativa: dados.justificativa,
      sugestao: true,
    });
  }
}
