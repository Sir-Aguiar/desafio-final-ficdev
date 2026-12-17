import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/auth-user.js';
import { AnexoService } from './anexo.service.js';

/** Protegido pelo guard JWT global. Não há endereço público para os arquivos. */
@ApiBearerAuth('bearer')
@Controller('painel')
export class AnexoController {
  constructor(@Inject(AnexoService) private readonly anexos: AnexoService) {}

  @ApiOperation({ summary: 'Anexos de um item' })
  @Get('itens/:id/anexos')
  @Header('Cache-Control', 'no-store')
  listar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() gestor: AuthUser,
  ) {
    return this.anexos.listar(id, gestor.id);
  }

  @ApiOperation({ summary: 'Contagem de anexos e uso de disco' })
  @Get('anexos/resumo')
  @Header('Cache-Control', 'no-store')
  resumo() {
    return this.anexos.resumo();
  }

  @ApiOperation({ summary: 'Vê ou baixa o original' })
  @Get('anexos/:id/arquivo')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async arquivo(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('baixar') baixar: string | undefined,
    @CurrentUser() gestor: AuthUser,
  ) {
    const { fluxo, mime, nome } = await this.anexos.abrir(
      id,
      gestor.id,
      baixar === '1',
    );
    return new StreamableFile(fluxo, {
      type: mime,
      disposition: `${baixar === '1' ? 'attachment' : 'inline'}; filename="${nome}"`,
    });
  }

  @ApiOperation({ summary: 'Reprocessa o anexo' })
  @Post('anexos/:id/reprocessar')
  @HttpCode(204)
  async reprocessar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() gestor: AuthUser,
  ) {
    await this.anexos.reprocessar(id, gestor.id);
  }

  @ApiOperation({ summary: 'Apaga o arquivo e o texto extraído' })
  @Delete('anexos/:id')
  @HttpCode(204)
  async excluir(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() gestor: AuthUser,
  ) {
    await this.anexos.excluir(id, gestor.id);
  }
}
