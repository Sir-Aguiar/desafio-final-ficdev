import type { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import { gerarHash } from './senha.js';
import { SessaoService } from './sessao.service.js';

const senhaHash = gerarHash('certa');

function montar() {
  const dados = new Map<string, number | string>();
  const redis = {
    client: {
      set: async (chave: string, valor: number | string, ...op: unknown[]) => {
        if (!op.includes('NX') || !dados.has(chave)) dados.set(chave, valor);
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
  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { email: string } }) =>
        where.email === 'a@b.co' ? { id: 'u', ativo: true, senhaHash } : null,
    },
  };
  return new SessaoService(
    prisma as unknown as PrismaService,
    redis as unknown as RedisService,
  );
}

const status = (promessa: Promise<unknown>) =>
  promessa.then(
    () => 200,
    (erro: { getStatus(): number }) => erro.getStatus(),
  );

describe('limite de login', () => {
  it.each(['a@b.co', 'ninguem@b.co'])(
    'bloqueia %s depois de 5 erros em paralelo',
    async (email) => {
      const sessao = montar();
      const respostas = await Promise.all(
        Array.from({ length: 8 }, () => status(sessao.entrar(email, 'errada'))),
      );
      expect(respostas.filter((s) => s === 401)).toHaveLength(5);
      expect(respostas.filter((s) => s === 429)).toHaveLength(3);
      expect(await status(sessao.entrar(email, 'certa'))).toBe(429);
    },
  );

  it('zera a contagem no login correto', async () => {
    const sessao = montar();
    for (let ciclo = 0; ciclo < 2; ciclo++) {
      for (let i = 0; i < 4; i++)
        expect(await status(sessao.entrar('a@b.co', 'errada'))).toBe(401);
      expect(await status(sessao.entrar('A@B.co', 'certa'))).toBe(200);
    }
  });
});
