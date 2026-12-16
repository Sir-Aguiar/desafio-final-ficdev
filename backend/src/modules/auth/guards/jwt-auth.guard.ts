import {
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { sessaoInvalida } from '../auth-user.js';

const PUBLIC_ROUTE = 'auth:public';
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(@Inject(Reflector) private readonly metadata: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    return (
      this.metadata.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
        context.getHandler(),
        context.getClass(),
      ]) || super.canActivate(context)
    );
  }

  handleRequest<User>(error: unknown, user: User | false): User {
    if (error) throw error;
    if (!user) throw sessaoInvalida();
    return user;
  }
}
