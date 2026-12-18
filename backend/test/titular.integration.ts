// Parte 11, fatia 1A: CPF cifrado de ponta a ponta contra PostgreSQL e Redis reais.
// Só CPF fictício. Usa a infraestrutura descartável (TEST_POSTGRES_*, TEST_REDIS_URL).
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisModule } from '../src/infra/redis/redis.module.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { CifraCpf } from '../src/modules/titular/cifra-cpf.js';
import { TitularModule } from '../src/modules/titular/titular.module.js';
import { TitularService } from '../src/modules/titular/titular.service.js';
import { CatalogoModule } from '../src/modules/catalogo/catalogo.module.js';
import { CatalogoRepository } from '../src/modules/catalogo/repositories/catalogo.repository.js';
import { ConversaService } from '../src/modules/chatbot/conversa.service.js';
import type { Orquestrar } from '../src/modules/chatbot/orquestracao.js';
import { ItemModule } from '../src/modules/item/item.module.js';
import { ItemService } from '../src/modules/item/item.service.js';
import { ProcessoModule } from '../src/modules/processo/processo.module.js';
import { ProcessoRepository } from '../src/modules/processo/repositories/processo.repository.js';

const CPF = '529.982.247-25';
const DIGITOS = '52998224725';
const nomeBanco = 'cpft1_' + randomBytes(8).toString('hex');
let admin: Client;
let dadosAdmin: Client;
let bancoCriado = false;
let modulo: TestingModule;
let prisma: PrismaService;
let redis: RedisService;
let titulares: TitularService;
let conversa: ConversaService;
let processos: ProcessoRepository;

/** Tudo que o banco da operação guarda, em texto: tabela a tabela, linha a linha. */
async function despejoDoBanco() {
  const tabelas = await dadosAdmin.query<{ nome: string }>(
    "SELECT tablename AS nome FROM pg_tables WHERE schemaname = 'operacao'",
  );
  const partes: string[] = [];
  for (const { nome } of tabelas.rows) {
    const linhas = await dadosAdmin.query<{ t: string }>(
      `SELECT t::text AS t FROM operacao."${nome}" t`,
    );
    partes.push(...linhas.rows.map((l) => l.t));
  }
  return partes.join('\n');
}

async function despejoDoRedis() {
  const chaves = await redis.client.keys('*');
  const valores: string[] = [...chaves];
  for (const chave of chaves) {
    const tipo = await redis.client.type(chave);
    if (tipo === 'string') valores.push((await redis.client.get(chave)) ?? '');
    if (tipo === 'set') valores.push(...(await redis.client.smembers(chave)));
    if (tipo === 'zset')
      valores.push(...(await redis.client.zrange(chave, 0, -1)));
  }
  return valores.join('\n');
}

const levaCpf = (texto: string) =>
  texto.replace(/\D/g, '').includes(DIGITOS) || texto.includes('529.982.247');

describe('Titular com CPF cifrado no PostgreSQL e no Redis', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const redisUrl = process.env.TEST_REDIS_URL;
    if (!base || !node || !redisUrl)
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL, TEST_POSTGRES_NODE_URL e TEST_REDIS_URL da infraestrutura descartável.',
      );
    admin = new Client({ connectionString: base });
    await admin.connect();
    await admin.query(
      'CREATE DATABASE ' + nomeBanco + ' OWNER ficdev_app_owner',
    );
    bancoCriado = true;
    await admin.query(
      'REVOKE CONNECT ON DATABASE ' + nomeBanco + ' FROM PUBLIC',
    );
    await admin.query(
      'GRANT CONNECT ON DATABASE ' +
        nomeBanco +
        ' TO ficdev_node, ficdev_python',
    );
    const url = new URL(base);
    url.pathname = '/' + nomeBanco;
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      { env: { ...process.env, DATABASE_URL: url.href }, stdio: 'inherit' },
    );
    dadosAdmin = new Client({ connectionString: url.href });
    await dadosAdmin.connect();

    const nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
    process.env.DATABASE_URL = nodeUrl.href;
    process.env.REDIS_URL = redisUrl;
    delete process.env.REDIS_PASSWORD;
    process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-de-integracao';
    process.env.JWT_EXPIRES_IN = '8h';
    // Chaves só deste teste: nada real.
    process.env.CPF_CHAVE = randomBytes(32).toString('hex');
    process.env.CPF_HMAC_CHAVE = randomBytes(32).toString('hex');
    modulo = await Test.createTestingModule({
      imports: [
        PrismaModule,
        RedisModule,
        CatalogoModule,
        ProcessoModule,
        ItemModule,
        TitularModule,
      ],
    }).compile();
    await modulo.init();
    prisma = modulo.get(PrismaService);
    redis = modulo.get(RedisService);
    titulares = modulo.get(TitularService);
    processos = modulo.get(ProcessoRepository);
    conversa = new ConversaService(
      redis,
      modulo.get(ItemService),
      undefined,
      undefined,
      titulares,
    );

    const catalogo = modulo.get(CatalogoRepository);
    for (const [codigo, categoria, acoes] of [
      ['SES01', 'SOLICITACOES', ['ABRIR']],
      ['SES09', 'MANIFESTACOES', ['ABRIR']],
    ] as const) {
      const servico = await catalogo.criar({
        codigo,
        nome: codigo,
        descricao: 'Dados sintéticos',
      });
      await catalogo.configurarCategoria({
        servicoId: servico.id,
        categoria,
        ativo: true,
        acoes: [...acoes],
      });
    }
  });

  afterAll(async () => {
    try {
      await redis?.client.flushdb();
      await modulo?.close();
    } finally {
      try {
        await dadosAdmin?.end();
        if (bancoCriado)
          await admin.query('DROP DATABASE ' + nomeBanco + ' WITH (FORCE)');
      } finally {
        await admin?.end();
      }
    }
  });

  const semN8n: Orquestrar = async () => {
    throw new Error('fora do ar');
  };
  let n = 0;
  async function conversar(sessao: string, ...textos: string[]) {
    let resposta = '';
    for (const texto of textos)
      resposta = await conversa.responder(
        sessao,
        `m${++n}`,
        texto,
        async () => '',
        semN8n,
        '5565999990000',
      );
    return resposta;
  }

  it('o mesmo CPF (com e sem pontuação, em paralelo) é um só titular; hash determinístico, cifrado não', async () => {
    const refs = await Promise.all(
      [CPF, DIGITOS, '529 982 247 25', CPF, DIGITOS].map((c) =>
        titulares.obterOuCriar(c),
      ),
    );
    expect(new Set(refs.map((r) => r.ref)).size).toBe(1);
    const linhas = await dadosAdmin.query<{
      cpfHash: string;
      chaveVersao: number;
      tamanho: number;
    }>(
      'SELECT "cpfHash", "chaveVersao", length("cpfCifrado") AS tamanho FROM operacao."Titular"',
    );
    expect(linhas.rows).toHaveLength(1);
    const cifra = modulo.select(TitularModule).get(CifraCpf, { strict: false });
    expect(linhas.rows[0]!.cpfHash).toBe(cifra.hash(DIGITOS));
    expect(linhas.rows[0]!.chaveVersao).toBe(1);
    expect(linhas.rows[0]!.tamanho).toBe(12 + 16 + 11);
    // Nada de CPF em claro na linha inteira do titular.
    const bruto = await dadosAdmin.query<{ t: string }>(
      'SELECT t::text AS t FROM operacao."Titular" t',
    );
    expect(levaCpf(bruto.rows[0]!.t)).toBe(false);
    expect(await titulares.mascaraDe(refs[0]!.ref)).toBe('***.***.***-25');
    expect((await titulares.buscarPorCpf(CPF))?.ref).toBe(refs[0]!.ref);
  });

  it('solicitação pelo chat: CPF na etapa, outro CPF no relato, registro com titularRef e nada em claro (CA-CR-11)', async () => {
    const sessao = randomUUID();
    const antes = await prisma.processo.count();
    const resposta = await conversar(
      sessao,
      'menu',
      '2',
      '1',
      '1',
      CPF,
      '1',
      'Sinop',
      'Exemplol',
      `motivo, meu cpf é ${DIGITOS}`,
      'Maria Fictícia',
      '1',
      'pular',
      '1',
    );
    expect(resposta).toContain('MT-');
    expect(await prisma.processo.count()).toBe(antes + 1);
    const titular = await titulares.buscarPorCpf(DIGITOS);
    const processo = await prisma.processo.findFirstOrThrow({
      where: { conteudo: { sessaoRef: sessao } },
      include: { conteudo: true },
    });
    expect(processo).toMatchObject({
      identificado: true,
      titularRef: titular!.ref,
      cpfStatus: 'INFORMADO',
    });
    expect(processo.conteudo?.relato).toBe('motivo, meu cpf é [CPF]');
    const despejo = await despejoDoBanco();
    expect(levaCpf(despejo)).toBe(false);
    expect(levaCpf(await despejoDoRedis())).toBe(false);
    // O titular continua achável só pelo hash.
    expect(titular).not.toBeNull();
  });

  it('manifestação identificada pelo chat registra com titularRef', async () => {
    const sessao = randomUUID();
    await conversar(
      sessao,
      'menu',
      '3',
      '1',
      '1',
      DIGITOS,
      'Cuiabá',
      'Demora no posto',
      '1',
    );
    const processo = await prisma.processo.findFirstOrThrow({
      where: { conteudo: { sessaoRef: sessao } },
    });
    expect(processo).toMatchObject({
      identificado: true,
      cpfStatus: 'INFORMADO',
      modalidade: 'IDENTIFICADA',
    });
    expect(processo.titularRef).not.toBeNull();
  });

  it('denúncia nunca pede CPF e fica sem titular, NAO_SE_APLICA, identificado false (CA-CR-04)', async () => {
    const sessao = randomUUID();
    const respostas: string[] = [];
    for (const t of [
      'menu',
      '3',
      '1',
      '5',
      '1',
      'Cuiabá',
      'relato qualquer',
      '1',
    ])
      respostas.push(await conversar(sessao, t));
    expect(respostas.join('\n')).not.toMatch(/CPF/);
    const processo = await prisma.processo.findFirstOrThrow({
      where: { conteudo: { sessaoRef: sessao } },
    });
    expect(processo).toMatchObject({
      identificado: false,
      titularRef: null,
      cpfStatus: 'NAO_SE_APLICA',
      modalidade: 'SIGILOSA',
    });
  });

  it('recusa do CPF: nada é registrado e a conversa segue só informativa', async () => {
    const sessao = randomUUID();
    const antes = await prisma.processo.count();
    const resposta = await conversar(
      sessao,
      'menu',
      '2',
      '1',
      '1',
      'prefiro não informar',
    );
    expect(resposta).toContain('Como posso ajudar?');
    expect(await prisma.processo.count()).toBe(antes);
    const salvo = JSON.parse(
      (await redis.client.get(`chatbot:wa:conversa:${sessao}`))!,
    ) as { conversa: { cpfStatus?: string } };
    expect(salvo.conversa.cpfStatus).toBe('RECUSADO');
  });

  it('a abertura recusa titular em denúncia (422) e o banco recusa titular sem INFORMADO', async () => {
    const { ref } = (await titulares.buscarPorCpf(DIGITOS))!;
    const vinculo = await prisma.servicoCategoria.findFirstOrThrow({
      where: { categoriaCodigo: 'MANIFESTACOES' },
    });
    await expect(
      processos.abrir({
        operacaoId: randomUUID(),
        servicoCategoriaId: vinculo.id,
        canal: 'CHATBOT',
        modalidade: 'SIGILOSA',
        identificado: false,
        titularRef: ref,
        cpfStatus: 'INFORMADO',
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      dadosAdmin.query(
        `UPDATE operacao."Processo" SET "titularRef" = $1, "cpfStatus" = 'RECUSADO' WHERE id = (SELECT id FROM operacao."Processo" LIMIT 1)`,
        [ref],
      ),
    ).rejects.toThrow(/Processo_titularRef_status/);
  });

  it('o usuário da aplicação (ficdev_node) não vê CPF: só lê o cifrado e o hash', async () => {
    const linha = await prisma.titular.findFirstOrThrow();
    expect(
      levaCpf(
        JSON.stringify(linha, (_, v) =>
          v instanceof Uint8Array ? Buffer.from(v).toString('latin1') : v,
        ),
      ),
    ).toBe(false);
  });
});
