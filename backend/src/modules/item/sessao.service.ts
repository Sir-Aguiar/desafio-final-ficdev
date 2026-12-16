import { randomBytes } from 'node:crypto';
import {
  HttpException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { conferirSenha, gerarHash } from './senha.js';

export const COOKIE = 'painel_sessao';
export const DURACAO_SEGUNDOS = 8 * 60 * 60;

const LIMITE_TENTATIVAS = 5;
const JANELA_SEGUNDOS = 15 * 60;

// Iguala o tempo de resposta quando o e-mail não existe.
const hashInexistente = gerarHash(randomBytes(16).toString('hex'));

export function tokenDoCookie(cabecalho: string | undefined) {
  return cabecalho?.match(
    new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`),
  )?.[1];
}

@Injectable()
export class SessaoService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  async entrar(email: string, senha: string) {
    const conta = email.trim().toLowerCase();
    const tentativas = `painel:tentativas:${conta}`;
    // Conta antes de conferir: tentativas em paralelo não passam do limite.
    await this.redis.client.set(tentativas, 0, 'EX', JANELA_SEGUNDOS, 'NX');
    const total = await this.redis.client.incr(tentativas);
    if (total > LIMITE_TENTATIVAS)
      throw new HttpException(
        'Muitas tentativas. Aguarde 15 minutos e tente de novo.',
        429,
      );
    // O bloqueio dura a janela inteira a partir da quinta tentativa.
    if (total === LIMITE_TENTATIVAS)
      await this.redis.client.expire(tentativas, JANELA_SEGUNDOS);
    const user = await this.prisma.user.findUnique({
      where: { email: conta },
    });
    const confere = conferirSenha(senha, user?.senhaHash ?? hashInexistente);
    if (!user?.ativo || !confere)
      throw new UnauthorizedException('E-mail ou senha incorretos.');
    await this.redis.client.del(tentativas);
    const token = randomBytes(32).toString('hex');
    await this.redis.client.set(
      `painel:sessao:${token}`,
      user.id,
      'EX',
      DURACAO_SEGUNDOS,
    );
    return token;
  }

  async usuario(token: string | undefined) {
    if (!token) return null;
    const id = await this.redis.client.get(`painel:sessao:${token}`);
    if (!id) return null;
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, nome: true, ativo: true },
    });
    return user?.ativo ? user : null;
  }

  async sair(token: string | undefined) {
    if (token) await this.redis.client.del(`painel:sessao:${token}`);
  }
}
