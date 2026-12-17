import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { CatalogoModule } from '../src/modules/catalogo/catalogo.module.js';
import { CatalogoRepository } from '../src/modules/catalogo/repositories/catalogo.repository.js';
import { RagModule } from '../src/modules/rag/rag.module.js';
import { RagService } from '../src/modules/rag/rag.service.js';

const DIMENSAO = 1536;
const nomeBanco = 'rag_' + randomBytes(8).toString('hex');
const pergunta = 'como solicitar insulina';

let admin: Client;
let dadosAdmin: Client;
let bancoCriado = false;
let modulo: TestingModule;
let openai: Server;
let catalogo: CatalogoRepository;
let rag: RagService;
let prisma: PrismaService;

function vetor(valores: Record<number, number> = {}, dimensao = DIMENSAO) {
  const resultado = Array.from({ length: dimensao }, () => 0);
  for (const [indice, valor] of Object.entries(valores)) {
    resultado[Number(indice)] = valor;
  }
  return resultado;
}

function literal(valores: number[]) {
  return `[${valores.map((valor) => valor.toFixed(8)).join(',')}]`;
}

describe('Busca RAG no PostgreSQL', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const python = process.env.TEST_POSTGRES_PYTHON_URL;
    const redis = process.env.TEST_REDIS_URL;
    if (!base || !node || !python || !redis) {
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL, TEST_POSTGRES_NODE_URL, TEST_POSTGRES_PYTHON_URL e TEST_REDIS_URL da infraestrutura descartável com o init do Compose.',
      );
    }

    const nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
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

    const urlAdmin = new URL(base);
    urlAdmin.pathname = '/' + nomeBanco;
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      {
        env: { ...process.env, DATABASE_URL: urlAdmin.href },
        stdio: 'inherit',
      },
    );
    dadosAdmin = new Client({ connectionString: urlAdmin.href });
    await dadosAdmin.connect();

    const embeddings = new Map<string, number[]>([[pergunta, vetor({ 0: 1 })]]);
    openai = createServer((req, res) => {
      const partes: Buffer[] = [];
      req.on('data', (parte: Buffer) => partes.push(parte));
      req.on('end', () => {
        let texto = '';
        try {
          const corpo = JSON.parse(Buffer.concat(partes).toString()) as {
            input?: unknown;
          };
          texto = typeof corpo.input === 'string' ? corpo.input : '';
        } catch {
          res.writeHead(400).end();
          return;
        }
        const embedding = embeddings.get(texto);
        if (!embedding) {
          res.writeHead(404).end();
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [{ index: 0, embedding }] }));
      });
    });
    await new Promise<void>((resolve) => {
      openai.listen(0, '127.0.0.1', resolve);
    });
    const porta = (openai.address() as AddressInfo).port;

    process.env.DATABASE_URL = nodeUrl.href;
    process.env.REDIS_URL = redis;
    delete process.env.REDIS_PASSWORD;
    delete process.env.PGPASSWORD;
    process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-de-integracao';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.OPENAI_API_KEY = 'chave-da-busca-de-teste';
    process.env.OPENAI_BASE_URL = `http://127.0.0.1:${porta}/v1`;
    process.env.RAG_DISTANCIA_MAXIMA = '0.5';

    modulo = await Test.createTestingModule({
      imports: [PrismaModule, CatalogoModule, RagModule],
    }).compile();
    await modulo.init();
    catalogo = modulo.get(CatalogoRepository);
    rag = modulo.get(RagService);
    prisma = modulo.get(PrismaService);

    const ses04 = await catalogo.criar({
      codigo: 'SES04',
      nome: 'Medicamentos',
      descricao: 'Dados sintéticos',
    });
    const ses01 = await catalogo.criar({
      codigo: 'SES01',
      nome: 'Outro',
      descricao: 'Dados sintéticos',
    });
    const inativo = await catalogo.criar({
      codigo: 'SES98',
      nome: 'Inativo',
      descricao: 'Dados sintéticos',
    });
    await catalogo.editar(inativo.id, { ativo: false });

    const proximo = await criarDocumento(ses04.id, 'Nota próxima');
    const aceitavel = await criarDocumento(ses04.id, 'Nota aceitável');
    const distante = await criarDocumento(ses04.id, 'Nota distante');
    const outro = await criarDocumento(ses01.id, 'Nota de outro serviço');
    const apagado = await criarDocumento(ses04.id, 'Nota inativa', {
      ativo: false,
    });
    const vencido = await criarDocumento(ses04.id, 'Nota vencida');
    const futuro = await criarDocumento(ses04.id, 'Nota futura', {
      inicio: new Date('2999-01-01T00:00:00.000Z'),
    });
    const grande = await criarDocumento(ses04.id, 'Nota large', {
      modelo: 'text-embedding-3-large',
    });

    await inserirTrecho({
      documentoId: proximo.id,
      servicoId: ses04.id,
      conteudo: 'Orientação próxima.',
      titulo: 'Nota próxima',
      nomeArquivo: proximo.nomeArquivo,
      pequeno: vetor({ 0: 1 }),
    });
    await inserirTrecho({
      documentoId: aceitavel.id,
      servicoId: ses04.id,
      conteudo: 'Orientação aceitável.',
      titulo: 'Nota aceitável',
      nomeArquivo: aceitavel.nomeArquivo,
      pequeno: vetor({ 0: 0.6, 1: 0.8 }),
    });
    await inserirTrecho({
      documentoId: distante.id,
      servicoId: ses04.id,
      conteudo: 'Orientação distante.',
      titulo: 'Nota distante',
      nomeArquivo: distante.nomeArquivo,
      pequeno: vetor({ 1: 1 }),
    });
    await inserirTrecho({
      documentoId: outro.id,
      servicoId: ses01.id,
      conteudo: 'Orientação de outro serviço.',
      titulo: 'Nota de outro serviço',
      nomeArquivo: outro.nomeArquivo,
      pequeno: vetor({ 0: 1 }),
    });
    await inserirTrecho({
      documentoId: apagado.id,
      servicoId: ses04.id,
      conteudo: 'Orientação de documento inativo.',
      titulo: 'Nota inativa',
      nomeArquivo: apagado.nomeArquivo,
      pequeno: vetor({ 0: 1 }),
    });
    await inserirTrecho({
      documentoId: vencido.id,
      servicoId: ses04.id,
      conteudo: 'Orientação vencida.',
      titulo: 'Nota vencida',
      nomeArquivo: vencido.nomeArquivo,
      pequeno: vetor({ 0: 1 }),
      fim: '2000-01-02',
    });
    await inserirTrecho({
      documentoId: futuro.id,
      servicoId: ses04.id,
      conteudo: 'Orientação futura.',
      titulo: 'Nota futura',
      nomeArquivo: futuro.nomeArquivo,
      pequeno: vetor({ 0: 1 }),
    });
    await inserirTrecho({
      documentoId: grande.id,
      servicoId: ses04.id,
      conteudo: 'Orientação do modelo large.',
      titulo: 'Nota large',
      nomeArquivo: grande.nomeArquivo,
      grande: vetor({ 0: 1 }, 3072),
    });
  });

  afterAll(async () => {
    try {
      await modulo?.close();
    } finally {
      openai?.close();
      try {
        await dadosAdmin?.end();
        if (bancoCriado) {
          await admin.query('DROP DATABASE ' + nomeBanco + ' WITH (FORCE)');
        }
      } finally {
        await admin?.end();
      }
    }
  });

  it('consulta como ficdev_node e ordena pelo vizinho mais próximo', async () => {
    const papel = await prisma.$queryRaw<{ papel: string }[]>`
      SELECT current_user AS papel
    `;
    expect(papel).toEqual([{ papel: 'ficdev_node' }]);

    const resposta = await rag.buscar({
      pergunta,
      servicoCodigo: 'SES04',
      limite: 4,
    });

    expect(resposta.trechos.map((trecho) => trecho.texto)).toEqual([
      'Orientação próxima.',
      'Orientação aceitável.',
    ]);
    expect(resposta.trechos[0]).toMatchObject({
      titulo: 'Nota próxima',
      nomeArquivo: 'Nota próxima.md',
      indice: 0,
    });
    expect(resposta.trechos[0].distancia).toBeCloseTo(0, 5);
    expect(resposta.trechos[1].distancia).toBeGreaterThan(0.2);
    expect(resposta.trechos[1].distancia).toBeLessThan(0.5);
    expect(JSON.stringify(resposta)).not.toContain('embedding');
    const evento = await prisma.eventoAuditoria.findFirstOrThrow({
      where: { ferramenta: 'BUSCAR_TRECHOS', resultado: 'CONCLUIDA' },
      orderBy: { ocorridoEm: 'desc' },
    });
    expect(evento.fontes).toEqual(
      resposta.trechos.map((t) => ({
        documentoId: t.documentoId,
        versao: expect.stringMatching(/^SHA256_[A-F0-9]{64}$/),
      })),
    );
    expect(JSON.stringify(evento)).not.toContain(pergunta);
  });

  it('a busca direta não vetoriza um relato apresentado como pergunta', async () => {
    const usos = await prisma.usoOpenAi.count();
    const resposta = await rag.buscar({
      pergunta:
        'Como agendo consulta com esse funcionário que pega dinheiro escondido?',
      servicoCodigo: 'SES04',
      limite: 5,
      canal: 'WEB',
    });
    expect(resposta).toEqual({ trechos: [] });
    expect(await prisma.usoOpenAi.count()).toBe(usos);
  });

  it('respeita o limite pedido', async () => {
    const resposta = await rag.buscar({
      pergunta,
      servicoCodigo: 'SES04',
      limite: 1,
    });
    expect(resposta.trechos.map((trecho) => trecho.texto)).toEqual([
      'Orientação próxima.',
    ]);
  });

  it('não devolve trecho de outro serviço', async () => {
    const resposta = await rag.buscar({
      pergunta,
      servicoCodigo: 'SES01',
      limite: 4,
    });
    expect(resposta.trechos.map((trecho) => trecho.texto)).toEqual([
      'Orientação de outro serviço.',
    ]);
  });

  it('responde 404 para serviço desconhecido ou inativo', async () => {
    await expect(
      rag.buscar({ pergunta, servicoCodigo: 'SES99', limite: 4 }),
    ).rejects.toMatchObject({
      status: 404,
      message: 'Serviço não encontrado.',
    });
    await expect(
      rag.buscar({ pergunta, servicoCodigo: 'SES98', limite: 4 }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

async function criarDocumento(
  servicoId: string,
  titulo: string,
  opcoes: { ativo?: boolean; inicio?: Date; modelo?: string } = {},
) {
  return prisma.documento.create({
    data: {
      titulo,
      tipo: 'MANUAL',
      servicoId,
      modeloEmbedding: opcoes.modelo ?? 'text-embedding-3-small',
      chaveArquivo: `${randomUUID()}.md`,
      nomeArquivo: `${titulo}.md`,
      mimeType: 'text/markdown',
      tamanhoBytes: 12,
      ativo: opcoes.ativo ?? true,
      inicioVigencia: opcoes.inicio ?? null,
    },
    select: { id: true, nomeArquivo: true },
  });
}

async function inserirTrecho(dados: {
  documentoId: string;
  servicoId: string;
  conteudo: string;
  titulo: string;
  nomeArquivo: string;
  pequeno?: number[];
  grande?: number[];
  fim?: string;
}) {
  await dadosAdmin.query(
    `INSERT INTO operacao."TrechoDocumento" (
      id, "documentoId", indice, conteudo, "modeloEmbedding",
      "embeddingPequeno", "embeddingGrande",
      titulo, tipo, "servicoId", tags, "nomeArquivo", "mimeType", metadados,
      "fimVigencia"
    ) VALUES (
      $1, $2, 0, $3, $4,
      $5::public.vector, $6::public.halfvec,
      $7, 'MANUAL', $8, '{}', $9, 'text/markdown', '{}'::jsonb,
      $10::date
    )`,
    [
      randomUUID(),
      dados.documentoId,
      dados.conteudo,
      dados.grande ? 'text-embedding-3-large' : 'text-embedding-3-small',
      dados.pequeno ? literal(dados.pequeno) : null,
      dados.grande ? literal(dados.grande) : null,
      dados.titulo,
      dados.servicoId,
      dados.nomeArquivo,
      dados.fim ?? null,
    ],
  );
}
