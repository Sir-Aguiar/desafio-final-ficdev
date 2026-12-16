import { Inject, Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { z } from 'zod';
import { EnvService } from '../../../config/env.service.js';
import { UserRepository } from '../../user/repositories/user.repository.js';
import { type AuthUser, sessaoInvalida } from '../auth-user.js';

const jwtPayload = z.object({
  id: z.uuid(),
  exp: z.number().int().positive(),
  versaoSessao: z.number().int().nonnegative().default(0),
});

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject(EnvService) env: EnvService,
    @Inject(UserRepository) private readonly users: UserRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: env.get('JWT_SECRET'),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: unknown): Promise<AuthUser> {
    const parsed = jwtPayload.safeParse(payload);
    if (!parsed.success) throw sessaoInvalida();

    const gestor = await this.users.buscar(parsed.data.id);
    if (!gestor?.ativo || gestor.versaoSessao !== parsed.data.versaoSessao) {
      throw sessaoInvalida();
    }

    const { id, email, nome } = gestor;
    return { id, email, nome };
  }
}
