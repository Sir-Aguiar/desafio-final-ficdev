import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { WhatsappGestorGuard } from './whatsapp-gestor.guard.js';
import { WhatsappGestorService } from './whatsapp-gestor.service.js';

@UseGuards(WhatsappGestorGuard)
@Controller('gestor/whatsapp')
export class WhatsappGestorController {
  constructor(
    @Inject(WhatsappGestorService)
    private readonly gestor: WhatsappGestorService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  status() {
    return this.gestor.status();
  }

  @Post('conectar')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  conectar() {
    return this.gestor.conectar();
  }

  @Post('cadastro-meta')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  cadastroMeta(@Body() dados: unknown) {
    return this.gestor.cadastrarMeta(dados);
  }
}
