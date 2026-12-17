import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { paginate } from '../../common/pagination/pagination.types.js';
import { limiteArquivo } from '../../infra/arquivos/limites.js';
import { CurrentUser, type AuthUser } from '../auth/auth-user.js';
import { DocumentoService, type ArquivoRecebido } from './documento.service.js';
import { CreateDocumentoDto } from './dto/create-documento.dto.js';
import { DocumentoParamsDto } from './dto/documento-params.dto.js';
import { GetDocumentosQueryDto } from './dto/get-documentos-query.dto.js';
import { GetIngestaoQueryDto } from './dto/get-ingestao-query.dto.js';
import { GetTrechosQueryDto } from './dto/get-trechos-query.dto.js';
import { UpdateDocumentoDto } from './dto/update-documento.dto.js';

@ApiTags('acervo')
@ApiBearerAuth('bearer')
@Controller('acervo')
export class DocumentoController {
  constructor(private readonly documentoService: DocumentoService) {}

  @Get('tipos')
  @ApiOperation({ summary: 'Lista os tipos de documento do acervo' })
  listarTipos() {
    return this.documentoService.listarTipos();
  }

  @Get('servicos')
  @ApiOperation({
    summary: 'Lista os serviços ativos para o acervo',
    description: 'Inclui serviços que ainda não têm categoria configurada.',
  })
  listarServicos() {
    return this.documentoService.listarServicos();
  }

  @Get('ingestao')
  @ApiOperation({
    summary: 'Lista as indexações do acervo',
    description:
      'Mostra versão, situação, parâmetros e erro. Não devolve o arquivo nem a chave de armazenamento.',
  })
  async listarIngestao(@Query() query: GetIngestaoQueryDto) {
    const { jobs, total } = await this.documentoService.listarIngestao(query);
    return paginate(jobs, total, query);
  }

  @Get('documentos')
  @ApiOperation({ summary: 'Lista os documentos do acervo' })
  async listar(@Query() query: GetDocumentosQueryDto) {
    const { documentos, total } = await this.documentoService.listar(query);
    return paginate(documentos, total, query);
  }

  @Post('documentos')
  @HttpCode(201)
  @UseInterceptors(
    FileInterceptor('arquivo', { limits: { fileSize: limiteArquivo } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Cadastra um documento do acervo',
    description: 'Recebe o arquivo e grava os metadados. Não gera embeddings.',
  })
  criar(
    @Body() dados: CreateDocumentoDto,
    @CurrentUser() gestor: AuthUser,
    @UploadedFile() arquivo?: ArquivoRecebido,
  ) {
    return this.documentoService.criar(dados, gestor.id, arquivo);
  }

  @Get('documentos/:id')
  @ApiOperation({
    summary: 'Busca um documento do acervo',
    description: 'Inclui o nome do serviço e se o texto foi indexado.',
  })
  buscar(@Param() params: DocumentoParamsDto) {
    return this.documentoService.buscar(params.id);
  }

  @Get('documentos/:id/trechos')
  @ApiOperation({
    summary: 'Lista os trechos indexados do documento',
    description: 'Não devolve os vetores de embedding.',
  })
  async listarTrechos(
    @Param() params: DocumentoParamsDto,
    @Query() query: GetTrechosQueryDto,
  ) {
    const { trechos, total } = await this.documentoService.listarTrechos(
      params.id,
      query,
    );
    return paginate(trechos, total, query);
  }

  @Get('documentos/:id/arquivo')
  @ApiOperation({ summary: 'Baixa o arquivo do documento' })
  async baixar(@Param() params: DocumentoParamsDto) {
    const { documento, stream } = await this.documentoService.abrir(params.id);
    const nome = documento.nomeArquivo.replace(/["\r\n]/g, '');
    return new StreamableFile(stream, {
      type: documento.mimeType,
      disposition: `attachment; filename="${nome}"`,
    });
  }

  @Patch('documentos/:id')
  @ApiOperation({
    summary: 'Edita os metadados do documento',
    description: 'Não troca o arquivo nem o modelo de embedding.',
  })
  editar(
    @Param() params: DocumentoParamsDto,
    @Body() dados: UpdateDocumentoDto,
  ) {
    return this.documentoService.editar(params.id, dados);
  }

  @Post('documentos/:id/reindexar')
  @HttpCode(202)
  @ApiOperation({
    summary: 'Enfileira novamente o original do acervo',
    description:
      'Se já houver indexação na fila ou em processamento, devolve a mesma tentativa e não publica outra mensagem.',
  })
  reindexar(@Param() params: DocumentoParamsDto) {
    return this.documentoService.reindexar(params.id);
  }
}
