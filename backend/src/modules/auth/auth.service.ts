import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcrypt';
import { ApplicationError } from '../../common/errors/application-error.js';
import { UserRepository } from '../user/repositories/user.repository.js';
import type { AuthUser } from './auth-user.js';
import type { LoginDto } from './dto/login.dto.js';

@Injectable()
export class AuthService {
  constructor(
    @Inject(UserRepository) private readonly users: UserRepository,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async login({ email, senha }: LoginDto) {
    const gestor = await this.users.buscarCredenciais(email);
    if (!gestor?.ativo || !(await compare(senha, gestor.senhaHash))) {
      throw new ApplicationError(401, 'E-mail ou senha inválidos.');
    }

    const { id, email: emailGestor, nome } = gestor;
    const payload: AuthUser = { id, email: emailGestor, nome };
    return { accessToken: await this.jwt.signAsync(payload) };
  }
}
