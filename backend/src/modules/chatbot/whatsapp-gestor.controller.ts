import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { WhatsappGestorService } from './whatsapp-gestor.service.js';

@ApiTags('Configuração do WhatsApp')
@ApiBearerAuth('bearer')
@Controller('gestor/whatsapp')
export class WhatsappGestorController {
  constructor(
    @Inject(WhatsappGestorService)
    private readonly gestor: WhatsappGestorService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Consulta a configuração do WhatsApp' })
  @Header('Cache-Control', 'no-store')
  status() {
    return this.gestor.status();
  }

  @Post('conectar')
  @ApiOperation({ summary: 'Conecta ou sincroniza o WhatsApp' })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  conectar() {
    return this.gestor.conectar();
  }

  @Post('apagar')
  @ApiOperation({ summary: 'Apaga a conexão do WhatsApp' })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  apagar() {
    return this.gestor.apagar();
  }

  @Post('cadastro-meta')
  @ApiOperation({ summary: 'Conclui o cadastro integrado da Meta' })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  cadastroMeta(@Body() dados: unknown) {
    return this.gestor.cadastrarMeta(dados);
  }
}
