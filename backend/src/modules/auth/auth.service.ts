import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcrypt';
import { ApplicationError } from '../../common/errors/application-error.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { UserRepository } from '../user/repositories/user.repository.js';
import type { AuthUser } from './auth-user.js';
import type { LoginDto } from './dto/login.dto.js';

const LIMITE_TENTATIVAS = 5;
const JANELA_SEGUNDOS = 15 * 60;

@Injectable()
export class AuthService {
  constructor(
    @Inject(UserRepository) private readonly users: UserRepository,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  async login({ email, senha }: LoginDto) {
    const tentativas = await this.contarTentativa(email);
    const gestor = await this.users.buscarCredenciais(email);
    if (!gestor?.ativo || !(await compare(senha, gestor.senhaHash))) {
      throw new ApplicationError(401, 'E-mail ou senha inválidos.');
    }

    await this.redis.client.del(tentativas);
    const { id, email: emailGestor, nome } = gestor;
    const payload: AuthUser = { id, email: emailGestor, nome };
    return {
      accessToken: await this.jwt.signAsync({
        ...payload,
        versaoSessao: gestor.versaoSessao,
      }),
    };
  }

  /** Conta antes de conferir: tentativas em paralelo não passam do limite. */
  private async contarTentativa(email: string) {
    const chave = `auth:tentativas:${email.toLowerCase()}`;
    await this.redis.client.set(chave, 0, 'EX', JANELA_SEGUNDOS, 'NX');
    const total = await this.redis.client.incr(chave);
    if (total > LIMITE_TENTATIVAS)
      throw new ApplicationError(
        429,
        'Muitas tentativas. Aguarde 15 minutos e tente de novo.',
      );
    // O bloqueio dura a janela inteira a partir da quinta tentativa.
    if (total === LIMITE_TENTATIVAS)
      await this.redis.client.expire(chave, JANELA_SEGUNDOS);
    return chave;
  }
}
