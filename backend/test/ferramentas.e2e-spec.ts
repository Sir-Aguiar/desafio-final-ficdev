import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/infra/prisma/prisma.service.js';
import { RedisService } from './../src/infra/redis/redis.service.js';

process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.DATABASE_URL ??= 'postgresql://localhost/teste';
process.env.JWT_SECRET ??= 'segredo-exclusivo-dos-testes-das-ferramentas';
process.env.JWT_EXPIRES_IN ??= '8h';
process.env.CHATBOT_API_TOKEN = 't'.repeat(40);

describe('Ferramentas do n8n (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(RedisService)
      .useValue({ client: {} })
      .compile();
    app = modulo.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  it.each(['registrar', 'consultar'])('%s exige o token', async (nome) => {
    const rota = `/chatbot/ferramentas/${nome}`;
    await request(app.getHttpServer()).post(rota).expect(403);
    await request(app.getHttpServer())
      .post(rota)
      .set('Authorization', 'Bearer errado')
      .expect(403);
    await request(app.getHttpServer())
      .post(rota)
      .set('Authorization', `Bearer ${'t'.repeat(40)}`)
      .send({ sessao: 'x' })
      .expect(400);
  });
});
