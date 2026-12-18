import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/infra/prisma/prisma.service.js';
import { RedisService } from './../src/infra/redis/redis.service.js';
import { TrilhaRepository } from './../src/modules/trilha/repositories/trilha.repository.js';
import { RepoTrilhaMemoria } from './repo-trilha-memoria.js';

process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.DATABASE_URL ??= 'postgresql://localhost/teste';
process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-da-trilha';
process.env.JWT_EXPIRES_IN = '8h';
const TOKEN = 'token-de-teste-da-trilha-com-32-caracteres-ou-mais';
process.env.CHATBOT_API_TOKEN = TOKEN;

const passo = {
  chave: 'n8n.123.WF06.REGRAS.0',
  atendimentoRef: '0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  canal: 'WEB',
  origem: 'WF-06',
  no: 'WF06.REGRAS',
  macroetapa: 'ROTEAMENTO',
  motor: 'REGRA',
  resultado: 'CONCLUIDA',
  versaoFluxo: '1',
};

describe('Trilha do atendimento (e2e)', () => {
  let app: INestApplication<App>;
  const repo = new RepoTrilhaMemoria();

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(RedisService)
      .useValue({ client: {} })
      .overrideProvider(TrilhaRepository)
      .useValue(repo)
      .compile();
    app = modulo.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  const gravar = () => request(app.getHttpServer()).post('/v1/trilha/passos');

  it('gravação sem credencial do chatbot não grava (401/403)', async () => {
    await gravar().send(passo).expect(403);
    await gravar().set('Authorization', 'Bearer errado').send(passo).expect(403);
    expect(repo.gravados).toHaveLength(0);
  });

  it('grava com a credencial e é idempotente', async () => {
    const r = await gravar().set('Authorization', `Bearer ${TOKEN}`).send(passo).expect(200);
    expect(r.body).toEqual({ status: 'GRAVADO' });
    const dup = await gravar().set('Authorization', `Bearer ${TOKEN}`).send(passo).expect(200);
    expect(dup.body).toEqual({ status: 'DUPLICADO' });
    expect(repo.gravados).toHaveLength(1);
  });

  it.each([
    ['campo fora do esquema', { ...passo, chave: 'n8n.123.x.1', texto: 'olá' }],
    ['texto livre no nó', { ...passo, chave: 'n8n.123.x.2', no: 'quero consulta' }],
    ['ocorridoEm no corpo', { ...passo, chave: 'n8n.123.x.3', ocorridoEm: '2026-01-01T00:00:00Z' }],
  ])('rejeita com 400: %s', async (_nome, corpo) => {
    await gravar().set('Authorization', `Bearer ${TOKEN}`).send(corpo).expect(400);
  });

  it.each([
    ['/painel/replay/atendimentos'],
    ['/painel/replay/atendimentos/0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'],
    ['/painel/replay/catalogo'],
  ])('GET %s sem login responde 401', async (rota) => {
    await request(app.getHttpServer()).get(rota).expect(401);
    await request(app.getHttpServer())
      .get(rota)
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(401);
  });

  it('não há rota pública de leitura nem de edição/exclusão', async () => {
    for (const metodo of ['put', 'patch', 'delete'] as const)
      await request(app.getHttpServer())
        [metodo]('/painel/replay/atendimentos/0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d')
        .expect((r) => expect([401, 404]).toContain(r.status));
    await request(app.getHttpServer()).get('/v1/trilha/passos').expect((r) => expect([401, 403, 404]).toContain(r.status));
  });
});
