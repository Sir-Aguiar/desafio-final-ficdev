import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/infra/prisma/prisma.service.js';
import { RedisService } from './../src/infra/redis/redis.service.js';

process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.DATABASE_URL ??= 'postgresql://localhost/teste';

describe('Painel sem sessão (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(RedisService)
      .useValue({ client: { get: async () => null } })
      .compile();
    app = modulo.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  const id = '00000000-0000-4000-8000-000000000000';

  it.each([
    ['get', '/painel/itens'],
    ['get', `/painel/itens/${id}`],
    ['put', `/painel/itens/${id}/texto`],
    ['post', `/painel/itens/${id}/decisao`],
  ] as const)('%s %s responde 401', async (metodo, rota) => {
    await request(app.getHttpServer())[metodo](rota).expect(401);
    await request(app.getHttpServer())
      [metodo](rota)
      .set('Cookie', `painel_sessao=${'a'.repeat(64)}`)
      .expect(401);
  });
});
