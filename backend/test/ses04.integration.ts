// Parte 11, fatia 1B (F-121): SES04 com encaminhamento ANEXADO antes do pré-veredito,
// contra PostgreSQL e Redis reais. Só dados e CPF fictícios.
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { EnvService } from '../src/config/env.service.js';
import type { FilaService } from '../src/infra/fila/fila.service.js';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisModule } from '../src/infra/redis/redis.module.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { AnexoService } from '../src/modules/anexo/anexo.service.js';
import { CatalogoModule } from '../src/modules/catalogo/catalogo.module.js';
import { CatalogoRepository } from '../src/modules/catalogo/repositories/catalogo.repository.js';
import { ConversaService } from '../src/modules/chatbot/conversa.service.js';
import type { Orquestrar } from '../src/modules/chatbot/orquestracao.js';
import { IaService } from '../src/modules/ia/ia.service.js';
import { ItemModule } from '../src/modules/item/item.module.js';
import { ItemService } from '../src/modules/item/item.service.js';
import { PreVereditoService } from '../src/modules/item/pre-veredito.service.js';
import { ProcessoModule } from '../src/modules/processo/processo.module.js';
import { RagService } from '../src/modules/rag/rag.service.js';
import { TitularModule } from '../src/modules/titular/titular.module.js';
import { TitularService } from '../src/modules/titular/titular.service.js';
import { UserModule } from '../src/modules/user/user.module.js';
import { UserRepository } from '../src/modules/user/repositories/user.repository.js';

const CPF = '529.982.247-25';
const DIGITOS = '52998224725';
const nomeBanco = 'cpft7_' + randomBytes(8).toString('hex');
// Cabeçalho de um PNG válido: o serviço confere o tipo pelo conteúdo.
const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48,
  0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0,
]);

let admin: Client;
let dadosAdmin: Client;
let bancoCriado = false;
let modulo: TestingModule;
let prisma: PrismaService;
let redis: RedisService;
let itens: ItemService;
let pre: PreVereditoService;
let conversa: ConversaService;
let anexos: AnexoService;
let users: UserRepository;
let pasta = '';
let servicoId = '';
const rag = { buscar: vi.fn() };
const ia = { disponivel: false, preVeredito: vi.fn() };

const levaCpf = (texto: string) =>
  texto.replace(/\D/g, '').includes(DIGITOS) || texto.includes('529.982.247');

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
  const valores: string[] = [];
  for (const chave of await redis.client.keys('*')) {
    valores.push(chave);
    if ((await redis.client.type(chave)) === 'string')
      valores.push((await redis.client.get(chave)) ?? '');
  }
  return valores.join('\n');
}

const semN8n: Orquestrar = async () => {
  throw new Error('fora do ar');
};
let n = 0;
async function conversar(
  canal: 'web' | 'whatsapp',
  sessao: string,
  ...textos: string[]
) {
  let resposta = '';
  for (const texto of textos)
    resposta = await conversa.responder(
      sessao,
      `m${++n}`,
      texto,
      async () => '',
      semN8n,
      canal === 'web' ? undefined : '5565999990000',
      { web: canal === 'web' },
    );
  return resposta;
}

/** O cidadão envia a foto do encaminhamento: grava o arquivo como o canal de anexos grava. */
async function enviarFoto(sessaoRef: string) {
  const temporario = join(pasta, `.tmp-${randomUUID()}`);
  await writeFile(temporario, PNG);
  const r = await anexos.guardar(temporario, {
    sessaoRef,
    origemId: randomUUID(),
    categoria: 'IMAGEM',
  });
  expect(r).toEqual({ ok: true, duplicado: false });
}

// menu, solicitação, SES04, ciência, CPF, tipo Inicial, município, especialidade, motivo, nome, telefone.
const ATE_O_TELEFONE = [
  'menu',
  '2',
  '2',
  '1',
  CPF,
  '1',
  'Sinop',
  'cardiologia',
  'consulta de rotina pendente',
  'Maria Fictícia',
  '65999990000',
];

async function processoDaSessao(sessao: string) {
  const p = await prisma.processo.findFirstOrThrow({
    where: { conteudo: { sessaoRef: sessao } },
    include: { conteudo: true },
  });
  return { processo: p, id: p.id };
}

async function gestor() {
  return (
    await users.criar({
      nome: 'Gestor fictício',
      email: randomUUID() + '@example.test',
      senhaHash: 'hash-ficticio',
    })
  ).id;
}

describe('SES04: encaminhamento anexado antes do pré-veredito (F-121)', () => {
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
    dadosAdmin = new Client({ connectionString: url.href });
    await dadosAdmin.connect();
    const nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
    process.env.DATABASE_URL = nodeUrl.href;
    // Banco Redis próprio: outras suítes de integração limpam o dele em paralelo.
    const redisPropria = new URL(redisUrl);
    redisPropria.pathname = '/12';
    process.env.REDIS_URL = redisPropria.href;
    delete process.env.REDIS_PASSWORD;
    process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-de-integracao';
    process.env.JWT_EXPIRES_IN = '8h';
    process.env.CPF_CHAVE = randomBytes(32).toString('hex');
    process.env.CPF_HMAC_CHAVE = randomBytes(32).toString('hex');
    modulo = await Test.createTestingModule({
      imports: [
        PrismaModule,
        RedisModule,
        CatalogoModule,
        ProcessoModule,
        UserModule,
        ItemModule,
        TitularModule,
      ],
    })
      .overrideProvider(RagService)
      .useValue(rag)
      .overrideProvider(IaService)
      .useValue(ia)
      .compile();
    await modulo.init();
    prisma = modulo.get(PrismaService);
    redis = modulo.get(RedisService);
    itens = modulo.get(ItemService);
    pre = modulo.get(PreVereditoService);
    users = modulo.get(UserRepository);
    pasta = await mkdtemp(join(tmpdir(), 'cpft7-anexos-'));
    anexos = new AnexoService(
      prisma,
      {
        get: (chave: string) => (chave === 'ANEXOS_DIR' ? pasta : undefined),
      } as unknown as EnvService,
      { publish: async () => undefined } as unknown as FilaService,
    );
    conversa = new ConversaService(
      redis,
      itens,
      anexos,
      undefined,
      modulo.get(TitularService),
    );
    const catalogo = modulo.get(CatalogoRepository);
    const servico = await catalogo.criar({
      codigo: 'SES04',
      nome: 'SES04',
      descricao: 'Dados sintéticos',
    });
    servicoId = servico.id;
    await catalogo.configurarCategoria({
      servicoId: servico.id,
      categoria: 'SOLICITACOES',
      ativo: true,
      acoes: ['ABRIR'],
    });
  });

  afterAll(async () => {
    try {
      await redis?.client.flushdb();
      await modulo?.close();
      if (pasta) await rm(pasta, { recursive: true, force: true });
    } finally {
      try {
        await dadosAdmin?.end();
        if (bancoCriado)
          await admin.query(`DROP DATABASE ${nomeBanco} WITH (FORCE)`);
      } finally {
        await admin?.end();
      }
    }
  });

  async function acervoEstadual() {
    const doc = await prisma.documento.create({
      data: {
        titulo: 'Protocolo estadual fictício',
        tipo: 'NORMA',
        servicoId,
        autor: 'SES-MT',
        tags: ['estadual'],
        modeloEmbedding: 'text-embedding-3-small',
        chaveArquivo: randomUUID(),
        nomeArquivo: 'x.txt',
        mimeType: 'text/plain',
        tamanhoBytes: 10,
      },
    });
    rag.buscar.mockResolvedValue({
      trechos: [{ texto: 'Regra.', titulo: doc.titulo, documentoId: doc.id }],
    });
  }

  it('sem anexo (WhatsApp): "tenho encaminhamento" não vale, o pré-veredito fica RETIDO e o item não vira Viável (CA-CR-05)', async () => {
    await acervoEstadual();
    rag.buscar.mockClear();
    const sessao = randomUUID();
    const pedido = await conversar('whatsapp', sessao, ...ATE_O_TELEFONE);
    expect(pedido).toContain('documento de encaminhamento');
    expect(
      await conversar('whatsapp', sessao, 'tenho encaminhamento'),
    ).toContain('Ainda não recebi o arquivo');
    const resumo = await conversar('whatsapp', sessao, 'não tenho');
    expect(resumo).toContain('Encaminhamento anexado: pendente');
    const registro = await conversar('whatsapp', sessao, '1');
    expect(registro).toContain('MT-');

    const { processo, id } = await processoDaSessao(sessao);
    expect(processo).toMatchObject({
      identificado: true,
      cpfStatus: 'INFORMADO',
    });
    expect(processo.titularRef).not.toBeNull();

    await pre.reprocessar(50);
    let d = await itens.detalhar(id);
    expect(rag.buscar).not.toHaveBeenCalled();
    expect(d).toMatchObject({
      preVeredito: null,
      informacoesIncompletas: true,
      motivosIncompletos: ['g'],
      encaminhamentoAnexado: false,
      avisoSemEncaminhamento: expect.stringContaining('Sem encaminhamento'),
    });
    expect(d.analise).toContain('aguardando documento de encaminhamento');

    // Retido não é falha: a fila não o pega de novo nem gasta tentativa.
    rag.buscar.mockClear();
    await pre.reprocessar(50);
    expect(rag.buscar).not.toHaveBeenCalled();
    const conteudo = await prisma.conteudoProcesso.findUniqueOrThrow({
      where: { processoId: id },
    });
    expect(conteudo.preVereditoTentativas).toBe(0);

    // O gestor não confirma "confirmo aptidão" sem o anexo (422), nem aprova como Viável.
    const autor = await gestor();
    d = await itens.detalhar(id);
    await expect(
      itens.confirmarVeredito(
        id,
        { versao: d.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' },
        autor,
      ),
    ).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining('encaminhamento'),
    });
    await expect(
      itens.decidir(
        id,
        {
          versao: d.versao,
          decisao: 'APROVADA',
          texto: 'Resposta pública.',
          resultadoTriagem: 'VIAVEL',
        },
        autor,
      ),
    ).rejects.toMatchObject({ status: 422 });
    // Não viável, com justificativa, continua possível.
    await expect(
      itens.confirmarVeredito(
        id,
        {
          versao: d.versao,
          veredito: 'NAO_VIAVEL',
          justificativa: 'Sem encaminhamento.',
          frase: 'confirmo inaptidão',
        },
        autor,
      ),
    ).resolves.toBeDefined();
  });

  it('o documento anexado depois do registro (complemento) libera o pré-veredito', async () => {
    await acervoEstadual();
    const sessao = randomUUID();
    await conversar('whatsapp', sessao, ...ATE_O_TELEFONE, 'não tenho', '1');
    const { id, processo } = await processoDaSessao(sessao);
    await pre.reprocessar(50);
    expect((await itens.detalhar(id)).motivosIncompletos).toEqual(['g']);

    // O arquivo chega e fica ligado ao processo (o complemento por anexo é pendência do canal).
    await enviarFoto(sessao);
    await anexos.vincular(sessao, processo.operacaoAberturaId!);
    expect((await itens.detalhar(id)).encaminhamentoAnexado).toBe(true);
    await pre.reprocessar(50);
    const d = await itens.detalhar(id);
    expect(d).toMatchObject({
      preVeredito: 'VIAVEL',
      informacoesIncompletas: false,
      motivosIncompletos: [],
      avisoSemEncaminhamento: null,
    });
    const autor = await gestor();
    await expect(
      itens.confirmarVeredito(
        id,
        { versao: d.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' },
        autor,
      ),
    ).resolves.toBeDefined();
  });

  it('com anexo (chat web): o pré-veredito é gerado, a ficha diz "sim" e o anexo apagado depois barra a aprovação (CA-CR-06)', async () => {
    await acervoEstadual();
    const sessao = randomUUID();
    await conversar('web', sessao, ...ATE_O_TELEFONE);
    // A foto vem pelo botão do web, depois do CPF e dos dados.
    await enviarFoto(sessao);
    const resumo = await conversar('web', sessao, 'enviei');
    expect(resumo).toContain('Encaminhamento anexado: sim');
    expect(await conversar('web', sessao, '1')).toContain('MT-');
    expect(await conversa.lerMinuta(sessao)).toMatchObject({
      indicacao: 'Inicial; sim',
    });

    const { id } = await processoDaSessao(sessao);
    const ligados = await prisma.anexo.findMany({
      where: { processoId: id },
    });
    expect(ligados).toHaveLength(1);
    await pre.reprocessar(50);
    let d = await itens.detalhar(id);
    expect(d).toMatchObject({
      preVeredito: 'VIAVEL',
      informacoesIncompletas: false,
      encaminhamentoAnexado: true,
      avisoSemEncaminhamento: null,
    });

    const autor = await gestor();
    d = await itens.detalhar(id);
    await itens.confirmarVeredito(
      id,
      { versao: d.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' },
      autor,
    );
    // O anexo some (retenção ou exclusão do gestor): aprovar como Viável deixa de valer.
    await prisma.anexo.update({
      where: { id: ligados[0]!.id },
      data: { excluidoEm: new Date(), motivoExclusao: 'GESTOR' },
    });
    d = await itens.detalhar(id);
    await expect(
      itens.decidir(
        id,
        {
          versao: d.versao,
          decisao: 'APROVADA',
          texto: 'Resposta pública.',
          resultadoTriagem: 'VIAVEL',
        },
        autor,
      ),
    ).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining('encaminhamento'),
    });
  });

  describe.each([
    ['SES01', '1', '1', 'whatsapp'],
    ['SES05', '3', 'sim', 'web'],
    ['SES06', '4', 'sim', 'whatsapp'],
    ['SES08', '5', 'sim', 'web'],
  ] as const)('documento de apoio na %s (%s)', (codigo, opcao, tipo, canal) => {
    beforeAll(async () => {
      const catalogo = modulo.get(CatalogoRepository);
      const servico = await catalogo.criar({
        codigo,
        nome: codigo,
        descricao: 'Dados sintéticos',
      });
      await catalogo.configurarCategoria({
        servicoId: servico.id,
        categoria: 'SOLICITACOES',
        ativo: true,
        acoes: ['ABRIR'],
      });
    });

    const ate = (sessao: string) =>
      conversar(
        canal,
        sessao,
        'menu',
        '2',
        opcao,
        '1',
        CPF,
        tipo,
        'Sinop',
        'item fictício',
        'motivo fictício',
        'Maria Fictícia',
        '65999990000',
      );

    it('"pular": registra, o pré-veredito sai com o motivo h e a confirmação do gestor não é bloqueada', async () => {
      const doc = await prisma.documento.create({
        data: {
          titulo: 'Protocolo estadual fictício',
          tipo: 'NORMA',
          servicoId: (
            await prisma.servico.findFirstOrThrow({ where: { codigo } })
          ).id,
          autor: 'SES-MT',
          tags: ['estadual'],
          modeloEmbedding: 'text-embedding-3-small',
          chaveArquivo: randomUUID(),
          nomeArquivo: 'x.txt',
          mimeType: 'text/plain',
          tamanhoBytes: 10,
        },
      });
      rag.buscar.mockResolvedValue({
        trechos: [{ texto: 'Regra.', titulo: doc.titulo, documentoId: doc.id }],
      });
      const sessao = randomUUID();
      const pedido = await ate(sessao);
      expect(pedido).toContain('decisão judicial');
      const resumo = await conversar(canal, sessao, 'pular');
      expect(resumo).toContain('Documento de apoio: pendente');
      expect(await conversar(canal, sessao, '1')).toContain('MT-');
      expect(await conversa.lerMinuta(sessao)).toMatchObject({
        indicacao: expect.stringContaining('pendente'),
      });
      const { id } = await processoDaSessao(sessao);
      await pre.reprocessar(50);
      const d = await itens.detalhar(id);
      expect(d).toMatchObject({
        informacoesIncompletas: true,
        motivosIncompletos: ['h'],
        documentoApoioAnexado: false,
        encaminhamentoAnexado: null,
        avisoSemEncaminhamento: null,
      });
      expect(d.preVeredito).not.toBeNull();
      await itens.confirmarVeredito(
        id,
        { versao: d.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' },
        await gestor(),
      );
    });

    it('com a imagem: a ficha diz anexado e o motivo h não aparece', async () => {
      const sessao = randomUUID();
      await ate(sessao);
      await enviarFoto(sessao);
      const resumo = await conversar(canal, sessao, 'enviei');
      expect(resumo).toContain('Documento de apoio: anexado');
      expect(await conversar(canal, sessao, '1')).toContain('MT-');
      const { id } = await processoDaSessao(sessao);
      await pre.reprocessar(50);
      const d = await itens.detalhar(id);
      expect(d.motivosIncompletos).not.toContain('h');
      expect(d).toMatchObject({ documentoApoioAnexado: true });
    });
  });

  it('o CPF não fica no banco (fora do Titular cifrado) nem no Redis, e o titular é achado só pelo hash', async () => {
    expect(levaCpf(await despejoDoBanco())).toBe(false);
    expect(levaCpf(await despejoDoRedis())).toBe(false);
    expect(
      (await modulo.get(TitularService).buscarPorCpf(CPF))?.ref,
    ).toBeDefined();
  });
});
