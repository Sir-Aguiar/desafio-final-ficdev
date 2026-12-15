import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginate } from '../../common/pagination/pagination.types.js';
import { CatalogoService } from './catalogo.service.js';
import {
  CategoriaParamsDto,
  ConfigurarCategoriaDto,
} from './dto/configurar-categoria.dto.js';
import { CreateRequisitoDto } from './dto/create-requisito.dto.js';
import { CreateServicoDto } from './dto/create-servico.dto.js';
import { GetRequisitosQueryDto } from './dto/get-requisitos-query.dto.js';
import { GetServicosQueryDto } from './dto/get-servicos-query.dto.js';
import {
  RequisitoParamsDto,
  ServicoRequisitoParamsDto,
} from './dto/requisito-params.dto.js';
import { ServicoParamsDto } from './dto/servico-params.dto.js';
import { UpdateRequisitoDto } from './dto/update-requisito.dto.js';
import { UpdateServicoDto } from './dto/update-servico.dto.js';

@ApiTags('catalogo')
@Controller('catalogo')
export class CatalogoController {
  constructor(private readonly catalogoService: CatalogoService) {}

  @Get('servicos')
  @ApiOperation({
    summary: 'Lista serviços',
    description:
      'Filtra por texto e situação, ordena e devolve a página pedida.',
  })
  async listar(@Query() query: GetServicosQueryDto) {
    const { servicos, total } = await this.catalogoService.listar(query);
    return paginate(servicos, total, query);
  }

  @Post('servicos')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Cadastra um serviço',
    description: 'Cria um serviço com código único.',
  })
  criar(@Body() dados: CreateServicoDto) {
    return this.catalogoService.criar(dados);
  }

  @Get('servicos/:id')
  @ApiOperation({
    summary: 'Busca um serviço',
    description: 'Devolve o serviço e os vínculos de categoria.',
  })
  buscar(@Param() params: ServicoParamsDto) {
    return this.catalogoService.buscar(params.id);
  }

  @Patch('servicos/:id')
  @ApiOperation({
    summary: 'Edita um serviço',
    description: 'Altera nome, descrição ou situação. O código não muda.',
  })
  editar(@Param() params: ServicoParamsDto, @Body() dados: UpdateServicoDto) {
    return this.catalogoService.editar(params.id, dados);
  }

  @Put('servicos/:id/categorias/:codigo')
  @ApiOperation({
    summary: 'Configura o vínculo de categoria',
    description:
      'Cria ou atualiza as ações habilitadas. A categoria fixa nasce junto do vínculo.',
  })
  configurarCategoria(
    @Param() params: CategoriaParamsDto,
    @Body() dados: ConfigurarCategoriaDto,
  ) {
    return this.catalogoService.configurarCategoria(
      params.id,
      params.codigo,
      dados,
    );
  }

  @Get('servicos/:servicoId/requisitos')
  @ApiOperation({ summary: 'Lista os requisitos documentais do serviço' })
  async listarRequisitos(
    @Param() params: ServicoRequisitoParamsDto,
    @Query() query: GetRequisitosQueryDto,
  ) {
    const { requisitos, total } = await this.catalogoService.listarRequisitos(
      params.servicoId,
      query,
    );
    return paginate(requisitos, total, query);
  }

  @Post('servicos/:servicoId/requisitos')
  @HttpCode(201)
  @ApiOperation({ summary: 'Cadastra um requisito documental' })
  criarRequisito(
    @Param() params: ServicoRequisitoParamsDto,
    @Body() dados: CreateRequisitoDto,
  ) {
    return this.catalogoService.criarRequisito(params.servicoId, dados);
  }

  @Get('servicos/:servicoId/requisitos/:id')
  @ApiOperation({ summary: 'Busca um requisito documental' })
  buscarRequisito(@Param() params: RequisitoParamsDto) {
    return this.catalogoService.buscarRequisito(params.servicoId, params.id);
  }

  @Patch('servicos/:servicoId/requisitos/:id')
  @ApiOperation({
    summary: 'Edita um requisito documental',
    description: 'Altera nome, obrigatoriedade ou situação. O código não muda.',
  })
  editarRequisito(
    @Param() params: RequisitoParamsDto,
    @Body() dados: UpdateRequisitoDto,
  ) {
    return this.catalogoService.editarRequisito(
      params.servicoId,
      params.id,
      dados,
    );
  }
}
