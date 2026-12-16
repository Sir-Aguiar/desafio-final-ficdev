import type { JwtService } from '@nestjs/jwt';
import { hash } from 'bcrypt';
import type { RedisService } from '../../infra/redis/redis.service.js';
import type { UserRepository } from '../user/repositories/user.repository.js';
import { AuthService } from './auth.service.js';

async function montar() {
  const senhaHash = await hash('certa', 4);
  const dados = new Map<string, number | string>();
  const redis = {
    client: {
      set: async (chave: string, valor: number | string) => {
        if (!dados.has(chave)) dados.set(chave, valor);
        return 'OK';
      },
      incr: async (chave: string) => {
        const total = Number(dados.get(chave) ?? 0) + 1;
        dados.set(chave, total);
        return total;
      },
      expire: async () => 1,
      del: async (chave: string) => Number(dados.delete(chave)),
    },
  };
  const users = {
    buscarCredenciais: async (email: string) =>
      email.toLowerCase() === 'a@b.co'
        ? { id: 'u', nome: 'A', email, ativo: true, senhaHash }
        : null,
  };
  return new AuthService(
    users as unknown as UserRepository,
    { signAsync: async () => 'token' } as unknown as JwtService,
    redis as unknown as RedisService,
  );
}

const status = (promessa: Promise<unknown>) =>
  promessa.then(
    () => 200,
    (erro: { status: number }) => erro.status,
  );

describe('limite de login', () => {
  it.each(['a@b.co', 'ninguem@b.co'])(
    'bloqueia %s depois de 5 erros em paralelo',
    async (email) => {
      const auth = await montar();
      const entrar = (senha: string) => status(auth.login({ email, senha }));
      const respostas = await Promise.all(
        Array.from({ length: 8 }, () => entrar('errada')),
      );
      expect(respostas.filter((s) => s === 401)).toHaveLength(5);
      expect(respostas.filter((s) => s === 429)).toHaveLength(3);
      expect(await entrar('certa')).toBe(429);
    },
  );

  it('zera a contagem no login correto', async () => {
    const auth = await montar();
    for (let ciclo = 0; ciclo < 2; ciclo++) {
      for (let i = 0; i < 4; i++)
        expect(
          await status(auth.login({ email: 'a@b.co', senha: 'errada' })),
        ).toBe(401);
      expect(
        await status(auth.login({ email: 'A@B.co', senha: 'certa' })),
      ).toBe(200);
    }
  });
});
