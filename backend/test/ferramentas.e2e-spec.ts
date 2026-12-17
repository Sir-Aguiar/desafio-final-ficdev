import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/infra/prisma/prisma.service.js';
import { RedisService } from './../src/infra/redis/redis.service.js';
import { RespostaService } from './../src/modules/rag/resposta.service.js';
import { RagService } from './../src/modules/rag/rag.service.js';

process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.DATABASE_URL ??= 'postgresql://localhost/teste';
process.env.JWT_SECRET ??= 'segredo-exclusivo-dos-testes-das-ferramentas';
process.env.JWT_EXPIRES_IN ??= '8h';
process.env.CHATBOT_API_TOKEN = 't'.repeat(40);

describe('Ferramentas do n8n (e2e)', () => {
  let app: INestApplication<App>;
  const buscar = vi.fn();
  const responder = vi.fn();

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(RedisService)
      .useValue({ client: {} })
      .overrideProvider(RagService)
      .useValue({ buscar })
      .overrideProvider(RespostaService)
      .useValue({ responder })
      .compile();
    app = modulo.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  it.each(['registrar', 'consultar', 'buscar-trechos', 'responder'])(
    '%s exige o token',
    async (nome) => {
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
    },
  );

  it('devolve os trechos no contrato da busca', async () => {
    const documentoId = '6f1c2b3a-1111-4222-8333-444455556666';
    buscar.mockResolvedValue({
      trechos: [
        {
          texto: 'Apresente a receita.',
          titulo: 'Nota técnica',
          documentoId,
          nomeArquivo: 'nota.md',
          indice: 0,
          distancia: 0.21,
        },
      ],
    });

    const resposta = await request(app.getHttpServer())
      .post('/chatbot/ferramentas/buscar-trechos')
      .set('Authorization', `Bearer ${'t'.repeat(40)}`)
      .send({ pergunta: 'Como pedir insulina?', servicoCodigo: 'SES04' })
      .expect(200);

    expect(resposta.body).toEqual({
      trechos: [
        {
          texto: 'Apresente a receita.',
          titulo: 'Nota técnica',
          documentoId,
          nomeArquivo: 'nota.md',
          indice: 0,
          distancia: 0.21,
        },
      ],
    });
    expect(resposta.text).not.toMatch(/[^ -~]/);
    expect(JSON.stringify(resposta.body)).not.toContain('embedding');
    expect(buscar).toHaveBeenCalledWith(
      expect.objectContaining({
        pergunta: 'Como pedir insulina?',
        servicoCodigo: 'SES04',
        limite: 4,
      }),
    );
  });

  it('envia terapêutica como JSON ASCII e preserva o canal Web', async () => {
    const resultado = {
      resposta: 'Confira a orientação terapêutica.',
      fontes: [{ titulo: 'Guia de orientação', documentoId: 'ficticio' }],
      servicoCodigo: 'SES04',
      servicoNome: 'Consulta',
    };
    responder.mockResolvedValue(resultado);
    const entrada = {
      pergunta: 'Onde encontro orientação terapêutica?',
      servicoCodigo: 'SES04',
      canal: 'WEB',
      limite: 5,
    };
    const resposta = await request(app.getHttpServer())
      .post('/chatbot/ferramentas/responder')
      .set('Authorization', `Bearer ${'t'.repeat(40)}`)
      .send(entrada)
      .expect(200);

    expect(resposta.text).not.toMatch(/[^ -~]/);
    expect(resposta.body).toEqual(resultado);
    expect(responder).toHaveBeenCalledWith(entrada);
  });

  it('retira a rota duplicada de geração', async () => {
    await request(app.getHttpServer())
      .post('/chatbot/ferramentas/responder-duvida')
      .set('Authorization', `Bearer ${'t'.repeat(40)}`)
      .expect(404);
  });

  it.each([
    { pergunta: '   ', servicoCodigo: 'SES04' },
    { pergunta: 'insulina', servicoCodigo: 'SES04', limite: 50 },
    { servicoCodigo: 'SES04' },
  ])('recusa a busca inválida %j', async (corpo) => {
    await request(app.getHttpServer())
      .post('/chatbot/ferramentas/buscar-trechos')
      .set('Authorization', `Bearer ${'t'.repeat(40)}`)
      .send(corpo)
      .expect(400);
  });
});
