import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { hash } from 'bcrypt';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import {
  RecuperacaoFilaService,
  FILA_RECUPERACAO,
  GRUPO_RECUPERACAO,
} from '../src/infra/fila/recuperacao-fila.service.js';
import { EmailService } from '../src/infra/email/email.service.js';
import { RecuperacaoSenhaRepository } from '../src/modules/auth/repositories/recuperacao-senha.repository.js';
import {
  RecuperacaoSenhaService,
  hashToken,
} from '../src/modules/auth/recuperacao-senha.service.js';
import { RecuperacaoSenhaConsumer } from '../src/modules/auth/recuperacao-senha.consumer.js';

const banco = 'kev04_' + randomUUID().replaceAll('-', '');
let admin: Client;
let dados: Client;
let app: INestApplication;
let prisma: PrismaService;
let redis: RedisService;
let fila: RecuperacaoFilaService;
let pedidos: RecuperacaoSenhaRepository;
let recuperacao: RecuperacaoSenhaService;
let email: EmailService;
let criado = false;
let mailpit: string;
let userId: string;
const credenciais = { email: 'gestora@example.test', senha: 'senha-anterior' };
const novaSenha = { senha: 'nova senha', confirmacaoSenha: 'nova senha' };

async function emitir() {
  const pedidoId = randomUUID();
  const token =
    randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');
  await pedidos.registrar(credenciais.email, pedidoId);
  await pedidos.prepararEntrega(pedidoId, hashToken(token));
  return { pedidoId, token };
}

describe('KEV-04 com PostgreSQL, Redis e SMTP reais', () => {
  beforeAll(async () => {
    const adminUrl = process.env.TEST_POSTGRES_ADMIN_URL;
    const nodeUrl = process.env.TEST_POSTGRES_NODE_URL;
    const redisUrl = process.env.TEST_REDIS_URL;
    const smtpUrl = process.env.TEST_SMTP_URL;
    mailpit = process.env.TEST_MAILPIT_URL ?? '';
    if (!adminUrl || !nodeUrl || !redisUrl || !smtpUrl || !mailpit) {
      throw new Error(
        'Configure TEST_POSTGRES_ADMIN_URL, TEST_POSTGRES_NODE_URL, TEST_REDIS_URL (banco exclusivo), TEST_SMTP_URL e TEST_MAILPIT_URL. Consulte docs/kev-04.md.',
      );
    }
    admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${banco} OWNER ficdev_app_owner`);
    criado = true;
    await admin.query(`GRANT CONNECT ON DATABASE ${banco} TO ficdev_node`);
    const migrateUrl = new URL(adminUrl);
    migrateUrl.pathname = '/' + banco;
    migrateUrl.searchParams.set('schema', 'public');
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      {
        env: { ...process.env, DATABASE_URL: migrateUrl.href },
        stdio: 'pipe',
      },
    );
    dados = new Client({ connectionString: migrateUrl.href });
    await dados.connect();
    const conexao = new URL(nodeUrl);
    conexao.pathname = '/' + banco;
    Object.assign(process.env, {
      DATABASE_URL: conexao.href,
      PGPASSWORD: decodeURIComponent(conexao.password),
      REDIS_URL: redisUrl,
      SMTP_URL: smtpUrl,
      MAIL_FROM: 'no-reply@example.test',
      APP_PUBLIC_URL: 'http://localhost:3000',
      SMTP_REQUIRE_TLS: 'false',
      JWT_SECRET: 'segredo-isolado-dos-testes-de-recuperacao',
      JWT_EXPIRES_IN: '8h',
    });
    delete process.env.REDIS_PASSWORD;
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RecuperacaoSenhaConsumer)
      .useValue({})
      .compile();
    app = modulo.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
    fila = app.get(RecuperacaoFilaService);
    pedidos = app.get(RecuperacaoSenhaRepository);
    recuperacao = app.get(RecuperacaoSenhaService);
    email = app.get(EmailService);
    await fila.iniciar();
  });

  beforeEach(async () => {
    await dados.query('TRUNCATE "operacao"."User" CASCADE');
    await redis.client.flushdb();
    await redis.client.xgroup(
      'CREATE',
      FILA_RECUPERACAO,
      GRUPO_RECUPERACAO,
      '0',
      'MKSTREAM',
    );
    await fetch(`${mailpit}/api/v1/messages`, { method: 'DELETE' });
    const gestor = await prisma.user.create({
      data: {
        nome: 'Gestora de Teste',
        email: credenciais.email,
        senhaHash: await hash(credenciais.senha, 10),
      },
    });
    userId = gestor.id;
  });

  afterAll(async () => {
    await app?.close();
    await dados?.end();
    if (criado) await admin.query(`DROP DATABASE ${banco} WITH (FORCE)`);
    await admin?.end();
  });

  it('envia o link e permite exatamente uma redefinição concorrente, revogando a sessão', async () => {
    const agente = () => request(app.getHttpServer());
    const sessao = await agente()
      .post('/auth/login')
      .send(credenciais)
      .expect(200);
    const consumidor = new RecuperacaoSenhaConsumer(fila, recuperacao, email);
    await consumidor.onModuleInit();
    let token: string;
    try {
      await agente()
        .post('/auth/recuperar-senha')
        .send({ email: ' GESTORA@EXAMPLE.TEST ' })
        .expect(202);
      let mensagens: { messages: { ID: string }[] } = { messages: [] };
      await expect
        .poll(
          async () => {
            mensagens = await (
              await fetch(`${mailpit}/api/v1/messages`)
            ).json();
            return mensagens.messages.length;
          },
          { timeout: 15_000 },
        )
        .toBe(1);
      const mensagem = (await (
        await fetch(`${mailpit}/api/v1/message/${mensagens.messages[0].ID}`)
      ).json()) as { Text: string };
      token = /#token=([a-f0-9]{64})/.exec(mensagem.Text)![1];
      const pedido = await prisma.recuperacaoSenha.findUniqueOrThrow({
        where: { userId },
      });
      expect(pedido.tokenHash).toBe(hashToken(token));
      expect(pedido.expiraEm.getTime() - pedido.solicitadoEm.getTime()).toBe(
        30 * 60_000,
      );
      await expect.poll(() => redis.client.xlen(FILA_RECUPERACAO)).toBe(0);
    } finally {
      await consumidor.onModuleDestroy();
    }
    const respostas = await Promise.all(
      [1, 2].map(() =>
        agente()
          .post('/auth/redefinir-senha')
          .send({ token, ...novaSenha }),
      ),
    );
    expect(
      respostas.map((resposta) => resposta.status).sort((a, b) => a - b),
    ).toEqual([204, 400]);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: userId } }))
        .versaoSessao,
    ).toBe(1);
    await agente()
      .get('/auth/me')
      .auth(sessao.body.accessToken, { type: 'bearer' })
      .expect(401);
    await agente().post('/auth/login').send(credenciais).expect(401);
    const novo = await agente()
      .post('/auth/login')
      .send({ email: credenciais.email, senha: novaSenha.senha })
      .expect(200);
    await agente()
      .get('/auth/me')
      .auth(novo.body.accessToken, { type: 'bearer' })
      .expect(200);
    await agente()
      .post('/auth/redefinir-senha')
      .send({ token, ...novaSenha })
      .expect(400);
    // A espera pelo SMTP pode levar até 15 s, além do hash e das requisições HTTP.
  }, 30_000);

  it('substitui imediatamente o token e impede retentativa de pedido antigo ou consumido', async () => {
    const antigo = await emitir();
    const atual = await emitir();
    expect(await pedidos.tokenValido(hashToken(antigo.token))).toBe(false);
    expect(
      await pedidos.prepararEntrega(antigo.pedidoId, 'a'.repeat(64)),
    ).toBeNull();
    expect(
      await pedidos.consumir(
        hashToken(atual.token),
        await hash(novaSenha.senha, 10),
      ),
    ).toBe(true);
    expect(
      await pedidos.prepararEntrega(atual.pedidoId, 'b'.repeat(64)),
    ).toBeNull();
  });

  it('recusa token expirado no limite e não estende a validade nas retentativas', async () => {
    const { pedidoId, token } = await emitir();
    const antes = await prisma.recuperacaoSenha.findUniqueOrThrow({
      where: { userId },
    });
    await pedidos.prepararEntrega(pedidoId, hashToken(token));
    expect(
      (await prisma.recuperacaoSenha.findUniqueOrThrow({ where: { userId } }))
        .expiraEm,
    ).toEqual(antes.expiraEm);
    await dados.query(
      'UPDATE "operacao"."RecuperacaoSenha" SET "solicitadoEm" = clock_timestamp() - interval \'30 minutes\', "expiraEm" = clock_timestamp() WHERE "userId" = $1',
      [userId],
    );
    expect(await pedidos.tokenValido(hashToken(token))).toBe(false);
    expect(await pedidos.consumir(hashToken(token), 'nao-deve-persistir')).toBe(
      false,
    );
    expect(await pedidos.prepararEntrega(pedidoId, 'c'.repeat(64))).toBeNull();
  });

  it('não emite para e-mail inexistente, ambíguo ou conta inativa; revalida atividade no consumo', async () => {
    await pedidos.registrar('desconhecido@example.test', randomUUID());
    expect(await prisma.recuperacaoSenha.count()).toBe(0);
    await prisma.user.create({
      data: {
        nome: 'Duplicado',
        email: credenciais.email.toUpperCase(),
        senhaHash: 'inutilizado',
      },
    });
    await pedidos.registrar(credenciais.email, randomUUID());
    expect(await prisma.recuperacaoSenha.count()).toBe(0);
    await dados.query('DELETE FROM "operacao"."User" WHERE "id" <> $1', [
      userId,
    ]);
    const { token, pedidoId } = await emitir();
    await prisma.user.update({ where: { id: userId }, data: { ativo: false } });
    expect(await pedidos.tokenValido(hashToken(token))).toBe(false);
    expect(await pedidos.consumir(hashToken(token), 'inutilizado')).toBe(false);
    expect(await pedidos.prepararEntrega(pedidoId, 'd'.repeat(64))).toBeNull();
    await pedidos.registrar(credenciais.email, randomUUID());
    expect(
      (await prisma.recuperacaoSenha.findUniqueOrThrow({ where: { userId } }))
        .pedidoId,
    ).toBe(pedidoId);
  });

  it('reverte o consumo do token quando a atualização da senha falha', async () => {
    const { token } = await emitir();
    await dados.query(
      'ALTER TABLE "operacao"."User" ADD CONSTRAINT kev04_falha CHECK ("senhaHash" <> \'falha-proposital\')',
    );
    try {
      await expect(
        pedidos.consumir(hashToken(token), 'falha-proposital'),
      ).rejects.toThrow();
      expect(await pedidos.tokenValido(hashToken(token))).toBe(true);
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: userId } }))
          .versaoSessao,
      ).toBe(0);
    } finally {
      await dados.query(
        'ALTER TABLE "operacao"."User" DROP CONSTRAINT kev04_falha',
      );
    }
  });

  it('retoma mensagem pendente em outro leitor sem gravar segredo no Redis', async () => {
    const pedidoId = randomUUID();
    await fila.publicar(pedidoId);
    const primeira = await fila.ler('antes-do-reinicio');
    expect(primeira?.tentativas).toBe(1);
    const entradas = await redis.client.xrange(FILA_RECUPERACAO, '-', '+');
    expect(entradas[0][1]).toEqual(['pedidoId', pedidoId]);
    await redis.client.xclaim(
      FILA_RECUPERACAO,
      GRUPO_RECUPERACAO,
      'antes-do-reinicio',
      0,
      primeira!.id,
      'IDLE',
      60_001,
      'JUSTID',
    );
    const reiniciada = new RecuperacaoFilaService(redis);
    await reiniciada.iniciar();
    try {
      const retomada = await reiniciada.ler('apos-o-reinicio');
      expect(retomada?.pedidoId).toBe(pedidoId);
      expect(retomada?.tentativas).toBe(2);
      await reiniciada.confirmar(retomada!.id);
      expect(await redis.client.xlen(FILA_RECUPERACAO)).toBe(0);
    } finally {
      reiniciada.onModuleDestroy();
    }
  });

  it('aplica limites atômicos por e-mail e token, com expiração', async () => {
    for (let i = 0; i < 3; i++) await fila.verificarLimite('email', 'teste', 3);
    await expect(
      fila.verificarLimite('email', 'teste', 3),
    ).rejects.toMatchObject({ status: 429 });
    for (let i = 0; i < 5; i++) await fila.verificarLimite('token', 'teste', 5);
    await expect(
      fila.verificarLimite('token', 'teste', 5),
    ).rejects.toMatchObject({ status: 429 });
    expect(await redis.client.ttl('auth:limite:email:teste')).toBeGreaterThan(
      0,
    );
  });
});
