import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import { SessaoService, tokenDoCookie } from './sessao.service.js';

export type RequisicaoAutenticada = Request & { servidorId: string };

@Injectable()
export class SessaoGuard implements CanActivate {
  constructor(@Inject(SessaoService) private readonly sessao: SessaoService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequisicaoAutenticada>();
    const user = await this.sessao.usuario(tokenDoCookie(req.headers.cookie));
    if (!user) throw new UnauthorizedException();
    req.servidorId = user.id;
    return true;
  }
}
