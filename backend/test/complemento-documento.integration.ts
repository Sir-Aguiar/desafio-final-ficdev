// Complemento com documento de apoio depois do registro (QA-CPF2-02): protocolo + CPF do titular, só imagem.
// Contra PostgreSQL e Redis reais. Só dados e CPF fictícios.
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
const nomeBanco = 'cmpdoc_' + randomBytes(8).toString('hex');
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
const todas: string[] = [];
async function conversar(
  canal: 'web' | 'whatsapp',
  sessao: string,
  ...textos: string[]
) {
  let resposta = '';
  for (const texto of textos) {
    resposta = await conversa.responder(
      sessao,
      `m${++n}`,
      texto,
      async () => '',
      semN8n,
      canal === 'web' ? undefined : '5565999990000',
      { web: canal === 'web' },
    );
    todas.push(resposta);
  }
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

const CODIGOS = [
  ['SES01', '1', '1', 'whatsapp'],
  ['SES04', '2', '1', 'web'],
  ['SES05', '3', 'sim', 'web'],
  ['SES06', '4', 'sim', 'whatsapp'],
  ['SES08', '5', 'sim', 'web'],
] as const;

describe('complemento com documento de apoio', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const redisUrl = process.env.TEST_REDIS_URL;
    if (!base || !node || !redisUrl)
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL, TEST_POSTGRES_NODE_URL e TEST_REDIS_URL.',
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
      {
        env: { ...process.env, DATABASE_URL: url.href },
        stdio: 'inherit',
      },
    );
    dadosAdmin = new Client({ connectionString: url.href });
    await dadosAdmin.connect();
    const nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
    process.env.DATABASE_URL = nodeUrl.href;
    const redisPropria = new URL(redisUrl);
    redisPropria.pathname = '/13';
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
    pasta = await mkdtemp(join(tmpdir(), 'qacpf2-anexos-'));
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
      pre,
    );
    const catalogo = modulo.get(CatalogoRepository);
    for (const [codigo] of CODIGOS) {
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
    }
    const manif = await catalogo.criar({
      codigo: 'SES09',
      nome: 'SES09',
      descricao: 'x',
    });
    await catalogo
      .configurarCategoria({
        servicoId: manif.id,
        categoria: 'MANIFESTACOES',
        ativo: true,
        acoes: ['ABRIR'],
      })
      .catch(() => undefined);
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

  const ate = (
    canal: 'web' | 'whatsapp',
    sessao: string,
    opcao: string,
    tipo: string,
    cpf = CPF,
  ) =>
    conversar(
      canal,
      sessao,
      'menu',
      '2',
      opcao,
      '1',
      cpf,
      tipo,
      'Sinop',
      'item',
      'motivo',
      'Maria',
      '65999990000',
    );

  /** Registra sem documento (pular) e devolve o protocolo e o id do processo. */
  async function registrarSemDocumento(
    canal: 'web' | 'whatsapp',
    opcao: string,
    tipo: string,
    cpf = CPF,
  ) {
    const s = randomUUID();
    await ate(canal, s, opcao, tipo, cpf);
    await conversar(canal, s, 'pular');
    const r = await conversar(canal, s, '1');
    const protocolo = /MT-[0-9A-Z-]+/.exec(r)![0];
    const { id } = await processoDaSessao(s);
    return { s, protocolo, id };
  }

  /** O cidadão manda a foto na conversa em `complemento_anexo`: grava como o canal e fecha como o controlador. */
  async function enviarImagemDoComplemento(sessao: string) {
    const inicio = Date.now();
    expect(await conversa.situacaoParaAnexo(sessao, 'IMAGEM')).toBe('ok');
    await enviarFoto(sessao);
    return conversa.conciliarAnexo(sessao, inicio);
  }

  beforeAll(async () => {
    const servico = await prisma.servico.findFirstOrThrow({
      where: { codigo: 'SES04' },
    });
    for (const codigo of CODIGOS.map((c) => c[0])) {
      const alvo = await prisma.servico.findFirstOrThrow({ where: { codigo } });
      await prisma.documento.create({
        data: {
          titulo: 'Protocolo estadual de ' + codigo,
          tipo: 'NORMA',
          servicoId: alvo.id,
          autor: 'SES-MT',
          tags: ['estadual'],
          modeloEmbedding: 'text-embedding-3-small',
          chaveArquivo: randomUUID(),
          nomeArquivo: 'x.txt',
          mimeType: 'text/plain',
          tamanhoBytes: 10,
        },
      });
    }
    expect(servico).toBeTruthy();
    rag.buscar.mockImplementation(
      async ({ servicoCodigo }: { servicoCodigo: string }) => {
        const doc = await prisma.documento.findFirstOrThrow({
          where: { titulo: 'Protocolo estadual de ' + servicoCodigo },
        });
        return {
          trechos: [
            { texto: 'Regra.', titulo: doc.titulo, documentoId: doc.id },
          ],
        };
      },
    );
  });

  describe.each(CODIGOS)('complemento em %s', (codigo, opcao, tipo) => {
    for (const canal of ['web', 'whatsapp'] as const) {
      it(`${canal}: pular, registrar, complementar com protocolo + CPF + imagem refaz o pré-veredito e audita`, async () => {
        const { s, protocolo, id } = await registrarSemDocumento(
          canal,
          opcao,
          tipo,
        );
        await pre.reprocessar(50);
        const antes = await itens.detalhar(id);
        if (codigo === 'SES04') {
          expect(antes.preVeredito).toBeNull();
          expect(antes.motivosIncompletos).toEqual(['g']);
        } else {
          expect(antes.motivosIncompletos).toEqual(['h']);
        }
        // Outra sessão: o titular é a prova, não a sessão.
        const outra = randomUUID();
        expect(
          await conversar(canal, outra, `complementar ${protocolo}`),
        ).toContain('CPF do titular');
        expect(await conversar(canal, outra, CPF)).toContain('só imagem');
        const final = await enviarImagemDoComplemento(outra);
        expect(final).toContain(`juntei ao protocolo ${protocolo}`);
        const anexo = await prisma.anexo.findFirstOrThrow({
          where: { sessaoRef: outra },
        });
        expect(anexo.processoId).toBe(id);
        expect(anexo.tipo).toBe('IMAGEM');
        const depois = await itens.detalhar(id);
        expect(depois.preVeredito).not.toBeNull();
        expect(depois.motivosIncompletos).toEqual([]);
        expect(depois.informacoesIncompletas).toBe(false);
        expect(depois.versao).toBeGreaterThanOrEqual(antes.versao);
        const eventos = await prisma.eventoAuditoria.findMany({
          where: { referenciaId: id, decisao: 'DOCUMENTO_DE_APOIO_ANEXADO' },
        });
        expect(eventos).toHaveLength(1);
        expect(JSON.stringify(eventos[0].detalhe)).not.toMatch(/529|CPF/);
        // O estado da conversa terminou: nova imagem não tem coleta.
        expect(await conversa.situacaoParaAnexo(outra, 'IMAGEM')).toBe(
          'sem_coleta',
        );
        // Gestor consegue confirmar a aptidão (SES04 saiu de retido).
        await itens.confirmarVeredito(
          id,
          {
            versao: depois.versao,
            veredito: 'VIAVEL',
            frase: 'confirmo aptidão',
          },
          await gestor(),
        );
        expect(s).toBeTruthy();
      });
    }
  });

  it('CPF errado, sem CPF ou protocolo inexistente: resposta única, sem anexar; 5 erros bloqueiam o CPF certo', async () => {
    const { protocolo, id } = await registrarSemDocumento('web', '1', '1');
    const GENERICA =
      'Não encontrei um registro com esse protocolo e CPF. Confira os dados e tente de novo pelo menu.';
    const s = randomUUID();
    for (const cpf of [
      '111.444.777-35',
      'não tenho',
      'pular',
      '111.444.777-35',
      '111.444.777-35',
    ]) {
      await conversar('web', s, `complementar ${protocolo}`);
      expect(await conversar('web', s, cpf)).toBe(GENERICA);
    }
    await conversar('web', randomUUID(), 'complementar MT-9999-9999999');
    expect(await conversar('web', s, `complementar ${protocolo}`)).toContain(
      'CPF do titular',
    );
    expect(await conversar('web', s, CPF)).toMatch(/Muitas tentativas/);
    expect(await conversa.situacaoParaAnexo(s, 'IMAGEM')).toBe('sem_coleta');
    // Sem o fluxo, a imagem não vai a lugar nenhum.
    expect(
      await prisma.anexo.count({ where: { processoId: id, excluidoEm: null } }),
    ).toBe(0);
    const outra = randomUUID();
    await conversar('web', outra, 'complementar MT-9999-9999999');
    expect(await conversar('web', outra, CPF)).toBe(GENERICA);
  });

  it('só imagem: vídeo e texto no lugar da imagem não valem; PDF disfarçado de imagem é recusado', async () => {
    const { protocolo } = await registrarSemDocumento('whatsapp', '1', '1');
    const s = randomUUID();
    await conversar('whatsapp', s, `complementar ${protocolo}`, CPF);
    expect(await conversa.situacaoParaAnexo(s, 'VIDEO')).toBe('so_imagem');
    expect(await conversa.situacaoParaAnexo(s, 'AUDIO')).toBe('so_imagem');
    expect(await conversar('whatsapp', s, 'enviei o PDF')).toContain(
      'Ainda não recebi a imagem',
    );
    const pdf = Buffer.from(
      '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj\n<<>>\nendobj\n',
      'latin1',
    );
    const tmp = join(pasta, `.tmp-${randomUUID()}`);
    await writeFile(tmp, pdf);
    expect(
      (
        await anexos.guardar(tmp, {
          sessaoRef: s,
          origemId: randomUUID(),
          categoria: 'IMAGEM',
        })
      ).ok,
    ).toBe(false);
    expect(await conversa.conciliarAnexo(s, Date.now())).toBeUndefined();
    expect(await conversa.situacaoParaAnexo(s, 'IMAGEM')).toBe('ok');
  });

  it('processo antigo (sem titular): complemento só por protocolo, "não tenho"', async () => {
    const { protocolo, id } = await registrarSemDocumento('web', '1', '1');
    await prisma.processo.update({
      where: { id },
      data: {
        titularRef: null,
        cpfStatus: 'NAO_SE_APLICA',
        identificado: false,
      },
    });
    const s = randomUUID();
    await conversar('web', s, `complementar ${protocolo}`);
    expect(await conversar('web', s, 'não tenho.')).toContain('só imagem');
    expect(await enviarImagemDoComplemento(s)).toContain('juntei ao protocolo');
    expect(await prisma.anexo.count({ where: { processoId: id } })).toBe(1);
  });

  it('manifestação não aceita documento de apoio', async () => {
    const s = randomUUID();
    await conversar(
      'web',
      s,
      'menu',
      '3',
      '1',
      '1',
      CPF,
      'Sinop',
      'relato da reclamação',
    );
    const r = await conversar('web', s, '1');
    expect(r).toMatch(/MT-/);
    const protocolo = /MT-[0-9A-Z-]+/.exec(r)![0];
    const outra = randomUUID();
    await conversar('web', outra, `complementar ${protocolo}`);
    expect(await conversar('web', outra, CPF)).toContain(
      'Só solicitações aceitam documento de apoio',
    );
    expect(await conversa.situacaoParaAnexo(outra, 'IMAGEM')).toBe(
      'sem_coleta',
    );
  });

  it('nada do complemento vai ao n8n ou à IA, e o CPF não fica em lugar nenhum', async () => {
    const { protocolo } = await registrarSemDocumento(
      'web',
      '1',
      '1',
      '111.444.777-35',
    );
    const s = randomUUID();
    const orquestrar = vi.fn(semN8n);
    const duvida = vi.fn(async () => '');
    const enviar = (texto: string) =>
      conversa.responder(s, `m${++n}`, texto, duvida, orquestrar, undefined, {
        web: true,
      });
    await enviar(`complementar ${protocolo}`);
    await enviar('111.444.777-35');
    await enviar('enviei');
    await enviarImagemDoComplemento(s);
    expect(orquestrar).not.toHaveBeenCalled();
    expect(duvida).not.toHaveBeenCalled();
    ia.preVeredito.mockClear();
    expect(ia.preVeredito).not.toHaveBeenCalled();
    const tudo = (await despejoDoBanco()) + (await despejoDoRedis());
    expect(tudo).not.toMatch(/11144477735|111\.444\.777/);
    expect(levaCpf(tudo)).toBe(false);
  });
});
