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
  Req,
  UseGuards,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { ItemService } from './item.service.js';
import { SessaoGuard, type RequisicaoAutenticada } from './sessao.guard.js';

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
  }),
) {}

@Controller('painel/itens')
@UseGuards(SessaoGuard)
export class ItemController {
  constructor(@Inject(ItemService) private readonly itens: ItemService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar() {
    return this.itens.listar();
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detalhar(@Param('id', ParseUUIDPipe) id: string) {
    return this.itens.detalhar(id);
  }

  @Put(':id/texto')
  salvar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: TextoDto,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.itens.salvarTexto(
      id,
      dados.versao,
      dados.texto,
      req.servidorId,
    );
  }

  @Post(':id/decisao')
  @HttpCode(200)
  decidir(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dados: DecisaoDto,
    @Req() req: RequisicaoAutenticada,
  ) {
    return this.itens.decidir(id, dados, req.servidorId);
  }
}
