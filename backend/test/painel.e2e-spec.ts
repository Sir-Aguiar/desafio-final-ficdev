import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/infra/prisma/prisma.service.js';
import { RedisService } from './../src/infra/redis/redis.service.js';

process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.DATABASE_URL ??= 'postgresql://localhost/teste';
process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-do-painel';
process.env.JWT_EXPIRES_IN = '8h';

describe('Painel sem sessão (e2e)', () => {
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

  const id = '00000000-0000-4000-8000-000000000000';

  it.each([
    ['get', '/user'],
    ['post', `/acervo/documentos/${id}/reindexar`],
    ['get', '/painel/auditoria'],
    ['get', '/painel/relatorios'],
    ['get', `/painel/relatorios/${id}`],
    ['post', `/painel/relatorios/${id}/decisao`],
    ['put', `/painel/itens/${id}/classificacao`],
    ['post', `/painel/itens/${id}/encaminhamentos`],
    ['get', '/gestor/whatsapp'],
    ['post', '/gestor/whatsapp/conectar'],
    ['post', '/gestor/whatsapp/apagar'],
    ['post', '/gestor/whatsapp/cadastro-meta'],
    ['get', '/painel/itens'],
    ['get', `/painel/itens/${id}`],
    ['get', `/painel/itens/${id}/fontes`],
    ['post', `/painel/itens/${id}/complemento`],
    ['put', `/painel/itens/${id}/texto`],
    ['post', `/painel/itens/${id}/decisao`],
  ] as const)('%s %s responde 401', async (metodo, rota) => {
    await request(app.getHttpServer())[metodo](rota).expect(401);
    await request(app.getHttpServer())
      [metodo](rota)
      .set('Authorization', 'Bearer invalido')
      .expect(401);
  });
});
