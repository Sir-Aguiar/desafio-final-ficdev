import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
} from '@nestjs/common';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { WhatsappGestorService } from './whatsapp-gestor.service.js';

@Public()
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

  @Post('apagar')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  apagar() {
    return this.gestor.apagar();
  }

  @Post('cadastro-meta')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  cadastroMeta(@Body() dados: unknown) {
    return this.gestor.cadastrarMeta(dados);
  }
}
