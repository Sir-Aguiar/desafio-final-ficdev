import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CatalogoService } from './catalogo.service.js';
import { CreateServicoDto } from './dto/create-servico.dto.js';

@ApiTags('catalogo')
@Controller('catalogo')
export class CatalogoController {
  constructor(private readonly catalogoService: CatalogoService) {}

  @Post('servicos')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Cadastra um serviço',
    description: 'Cria um serviço com código único.',
  })
  criar(@Body() dados: CreateServicoDto) {
    return this.catalogoService.criar(dados);
  }
}
