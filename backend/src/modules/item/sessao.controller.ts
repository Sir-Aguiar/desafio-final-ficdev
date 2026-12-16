import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  COOKIE,
  DURACAO_SEGUNDOS,
  SessaoService,
  tokenDoCookie,
} from './sessao.service.js';

class EntrarDto extends createZodDto(
  z.strictObject({
    email: z.email().max(254),
    senha: z.string().min(1).max(200),
  }),
) {}

@Controller('painel/sessao')
export class SessaoController {
  constructor(@Inject(SessaoService) private readonly sessao: SessaoService) {}

  @Post()
  @HttpCode(204)
  async entrar(
    @Body() dados: EntrarDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = await this.sessao.entrar(dados.email, dados.senha);
    res.cookie(COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: req.get('x-forwarded-proto')?.startsWith('https') ?? false,
      maxAge: DURACAO_SEGUNDOS * 1000,
      path: '/',
    });
  }

  @Delete()
  @HttpCode(204)
  async sair(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.sessao.sair(tokenDoCookie(req.headers.cookie));
    res.clearCookie(COOKIE, { path: '/' });
  }
}
