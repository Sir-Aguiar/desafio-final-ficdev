import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RedisModule } from '../src/infra/redis/redis.module.js';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { CatalogoModule } from '../src/modules/catalogo/catalogo.module.js';
import { CatalogoRepository } from '../src/modules/catalogo/repositories/catalogo.repository.js';
import { ItemModule } from '../src/modules/item/item.module.js';
import { ItemService } from '../src/modules/item/item.service.js';
import { ProcessoModule } from '../src/modules/processo/processo.module.js';
import { UserModule } from '../src/modules/user/user.module.js';
import { UserRepository } from '../src/modules/user/repositories/user.repository.js';

const nomeBanco = 'trilhab_' + randomBytes(8).toString('hex');
let admin: Client;
let modulo: TestingModule;
let prisma: PrismaService;
let itens: ItemService;
let users: UserRepository;
let bancoCriado = false;

async function novoItem() {
  const dados = {
    operacaoId: randomUUID(),
    sessaoRef: randomUUID(),
    fluxo: 'manifestacao' as const,
    tipo: 'Reclamação',
    municipio: 'Sinop',
    relato: 'Relato sintético',
    medicamento: 'Dado sintético',
    contatoNome: 'Pessoa Fictícia',
    contatoTelefone: '65999990000',
  };
  const protocolo = await itens.registrar(dados);
  const { processoId: id } = await prisma.conteudoProcesso.findFirstOrThrow({
    where: { sessaoRef: dados.sessaoRef },
  });
  const autor = await users.criar({
    nome: 'Gestor fictício',
    email: randomUUID() + '@example.test',
    senhaHash: 'hash-ficticio',
  });
  return { id, protocolo, dados, autor: autor.id };
}

describe('Minuta com versões (F-55, F-57) e pré-veredito (F-59 a F-62)', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const redis = process.env.TEST_REDIS_URL;
    if (!base || !node || !redis)
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL, _NODE_URL e TEST_REDIS_URL.',
      );
    admin = new Client({ connectionString: base });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nomeBanco} OWNER ficdev_app_owner`);
    bancoCriado = true;
    await admin.query(`REVOKE CONNECT ON DATABASE ${nomeBanco} FROM PUBLIC`);
    await admin.query(
      `GRANT CONNECT ON DATABASE ${nomeBanco} TO ficdev_node, ficdev_python`,
    );
    const url = new URL(base);
    url.pathname = '/' + nomeBanco;
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      { env: { ...process.env, DATABASE_URL: url.href }, stdio: 'inherit' },
    );
    const nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
    process.env.DATABASE_URL = nodeUrl.href;
    process.env.REDIS_URL = redis;
    delete process.env.REDIS_PASSWORD;
    process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-de-integracao';
    process.env.JWT_EXPIRES_IN = '8h';
    modulo = await Test.createTestingModule({
      imports: [
        PrismaModule,
        RedisModule,
        CatalogoModule,
        ProcessoModule,
        UserModule,
        ItemModule,
      ],
    }).compile();
    await modulo.init();
    prisma = modulo.get(PrismaService);
    itens = modulo.get(ItemService);
    users = modulo.get(UserRepository);
    const catalogo = modulo.get(CatalogoRepository);
    const servico = await catalogo.criar({
      codigo: 'SES09',
      nome: 'SES09',
      descricao: 'Dados sintéticos',
    });
    await catalogo.configurarCategoria({
      servicoId: servico.id,
      categoria: 'MANIFESTACOES',
      ativo: true,
      acoes: ['ABRIR'],
    });
  });

  afterAll(async () => {
    try {
      await modulo?.close();
    } finally {
      try {
        if (bancoCriado)
          await admin.query(`DROP DATABASE ${nomeBanco} WITH (FORCE)`);
      } finally {
        await admin?.end();
      }
    }
  });

  it('grava versão com autor e origem, sanitiza e ignora texto igual', async () => {
    const { id, autor } = await novoItem();
    const v1 = await itens.salvarMinuta(
      id,
      1,
      '<h1>Título</h1><p onclick="x()">Olá <b>mundo</b><script>alert(1)</script></p><img src=x onerror=alert(1)>',
      autor,
    );
    expect(v1.conteudo).toBe(
      '<h2>Título</h2><p>Olá <strong>mundo</strong></p>',
    );
    expect(v1).toMatchObject({
      origem: 'GESTOR',
      autor: 'Gestor fictício',
      itemVersao: 2,
    });
    const igual = await itens.salvarMinuta(id, 2, v1.conteudo, autor);
    expect(igual.numero).toBe(v1.numero);
    expect(await itens.versoesMinuta(id)).toHaveLength(2);
    await expect(
      itens.salvarMinuta(id, 1, 'Outro texto', autor),
    ).rejects.toMatchObject({ status: 409 });
    const lista = await itens.versoesMinuta(id);
    expect(lista[0]).not.toHaveProperty('conteudo');
    expect((await itens.versaoMinuta(id, v1.numero)).conteudo).toBe(
      v1.conteudo,
    );
    await expect(itens.versaoMinuta(id, 99)).rejects.toMatchObject({
      status: 404,
    });
    const eventos = await prisma.eventoAuditoria.findMany({
      where: { referenciaId: id },
    });
    const edicao = eventos.find((e) => e.decisao?.startsWith('MINUTA_EDITADA'));
    expect(edicao).toMatchObject({ executorRef: autor });
    expect(JSON.stringify(edicao)).not.toContain('mundo');
  });

  it('recusa texto longo e texto fora da regra do RF10, sem gravar', async () => {
    const { id, autor } = await novoItem();
    await expect(
      itens.salvarMinuta(id, 1, 'a'.repeat(20_001), autor),
    ).rejects.toMatchObject({ status: 422 });
    await itens.salvarMinuta(id, 1, 'a'.repeat(20_000), autor);
    const atual = (
      await prisma.conteudoProcesso.findUniqueOrThrow({
        where: { processoId: id },
      })
    ).versao;
    for (const ruim of [
      'Fale em contato@example.test',
      'Ligue 65 99999-0000',
      'Seu atendimento garantido',
    ]) {
      await expect(
        itens.salvarMinuta(id, atual, ruim, autor),
      ).rejects.toMatchObject({ status: 422 });
    }
    expect(await itens.versoesMinuta(id)).toHaveLength(2);
  });

  it('volta ao original da IA em nova versão e usa o texto editado na consulta', async () => {
    const { id, protocolo, dados, autor } = await novoItem();
    await expect(itens.restaurarOriginal(id, 1, autor)).rejects.toMatchObject({
      status: 422,
    });
    await prisma.versaoRespostaProcesso.create({
      data: {
        processoId: id,
        numero: 2,
        conteudo: 'Texto da IA.',
        origem: 'IA',
      },
    });
    await prisma.conteudoProcesso.update({
      where: { processoId: id },
      data: { textoResposta: 'Texto da IA.' },
    });
    const editada = await itens.salvarMinuta(
      id,
      1,
      '<h2>Resposta</h2><ul><li>Item um</li><li>Item dois</li></ul>',
      autor,
    );
    expect(editada.numero).toBe(3);
    const volta = await itens.restaurarOriginal(id, editada.itemVersao, autor);
    expect(volta).toMatchObject({ numero: 4, conteudo: 'Texto da IA.' });
    const todas = await itens.versoesMinuta(id);
    expect(todas.map((v) => [v.numero, v.origem])).toEqual([
      [4, 'GESTOR'],
      [3, 'GESTOR'],
      [2, 'IA'],
      [1, null],
    ]);
    expect((await itens.versaoMinuta(id, 3)).conteudo).toContain(
      '<li>Item um</li>',
    );
    // Aprova o texto editado: a consulta pública usa o texto editado, com título e lista simples.
    const re = await itens.salvarMinuta(
      id,
      volta.itemVersao,
      '<h2>Resposta</h2><ul><li>Item um</li><li>Item dois</li></ul>',
      autor,
    );
    const aprovado = await itens.decidir(
      id,
      { versao: re.itemVersao, texto: re.conteudo, decisao: 'APROVADA' },
      autor,
    );
    expect(aprovado.situacao).toBe('Aprovado');
    const consulta = await itens.consultar(protocolo, dados.sessaoRef);
    expect(consulta?.minuta_resposta).toBe(
      '*Resposta*\n\n- Item um\n- Item dois',
    );
    // Item encerrado não aceita edição.
    await prisma.processo.update({
      where: { id },
      data: { situacao: 'ENCERRADO' },
    });
    await expect(
      itens.salvarMinuta(id, aprovado.versao, 'Nova', autor),
    ).rejects.toMatchObject({ status: 422 });
  });
});
