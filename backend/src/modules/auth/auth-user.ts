import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ApplicationError } from '../../common/errors/application-error.js';

export type AuthUser = { id: string; email: string; nome: string };

export function sessaoInvalida() {
  return new ApplicationError(401, 'Sessão inválida. Entre de novo.');
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<Request & { user: AuthUser }>().user,
);
