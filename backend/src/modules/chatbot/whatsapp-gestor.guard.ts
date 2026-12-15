import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';

@Injectable()
export class WhatsappGestorGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    // O autenticador da aplicação popula o principal após validar a sessão.
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: { role?: string } }>();
    if (!request.user)
      throw new UnauthorizedException('Entre na área do gestor.');
    if (request.user.role !== 'GESTOR') {
      throw new ForbiddenException(
        'Somente gestores podem administrar o WhatsApp.',
      );
    }
    return true;
  }
}
