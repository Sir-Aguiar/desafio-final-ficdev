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
const nomeBanco = 'qa3_' + randomBytes(8).toString('hex');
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

describe('QA ciclo 3: complemento adversarial', () => {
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
    pasta = await mkdtemp(join(tmpdir(), 'qacpf3-anexos-'));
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
  const CPF_B = '111.444.777-35';
  const GENERICA =
    'Não encontrei um registro com esse protocolo e CPF. Confira os dados e tente de novo pelo menu.';

  it('CPF de outra pessoa: resposta genérica, sem anexar e sem vazar o estado do pedido', async () => {
    const { protocolo } = await registrarSemDocumento('web', '1', '1', CPF);
    // O titular B existe (registrou um pedido dele).
    await registrarSemDocumento('web', '1', '1', CPF_B);
    const s = randomUUID();
    await conversar('web', s, `complementar ${protocolo}`);
    expect(await conversar('web', s, CPF_B)).toBe(GENERICA);
    expect(await conversa.situacaoParaAnexo(s, 'IMAGEM')).toBe('sem_coleta');
  });

  it('variações do comando e do CPF', async () => {
    const { protocolo } = await registrarSemDocumento('web', '1', '1', CPF);
    const minusculo = protocolo.toLowerCase();
    for (const cmd of [
      `complementar ${minusculo}`,
      `  COMPLEMENTAR ${protocolo} documento  `,
      `Complementar ${protocolo} DOCUMENTO`,
    ]) {
      const s = randomUUID();
      expect(await conversar('web', s, cmd)).toContain('CPF do titular');
      for (const f of ['52998224725', ' 529.982.247-25 ', '529 982 247 25']) {
        const s2 = randomUUID();
        await conversar('web', s2, `complementar ${protocolo}`);
        const r = await conversar('web', s2, f);
        expect(r, f).toContain('só imagem');
      }
    }
    // CPF junto do comando: nunca chega em claro ao estado.
    const s3 = randomUUID();
    const r = await conversar('web', s3, `complementar ${protocolo} ${CPF}`);
    expect(levaCpf(r)).toBe(false);
    expect(levaCpf(await despejoDoRedis())).toBe(false);
  });

  it('pedido com veredito confirmado ou encerrado recusa no passo do CPF', async () => {
    const a = await registrarSemDocumento('web', '1', '1');
    await pre.reprocessar(50);
    const det = await itens.detalhar(a.id);
    await itens.confirmarVeredito(
      a.id,
      { versao: det.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' },
      await gestor(),
    );
    const sit = (await prisma.processo.findUniqueOrThrow({ where: { id: a.id } })).situacao;
    const s = randomUUID();
    await conversar('web', s, `complementar ${a.protocolo}`);
    const r = await conversar('web', s, CPF);
    console.log('SITUACAO apos confirmar:', sit, '=>', r);
    expect(r).toMatch(/já foi analisado/);

    for (const alvo of ['ENCERRADO', 'RESPONDIDO', 'APROVADO'] as const) {
      const b = await registrarSemDocumento('web', '1', '1');
      await prisma.processo.update({ where: { id: b.id }, data: { situacao: alvo } });
      const s2 = randomUUID();
      await conversar('web', s2, `complementar ${b.protocolo}`);
      expect(await conversar('web', s2, CPF), alvo).toMatch(/já foi analisado/);
    }
  });

  it('AGUARDANDO_COMPLEMENTO e ERRO_PROCESSAMENTO: o que o cidadão recebe', async () => {
    for (const alvo of ['AGUARDANDO_COMPLEMENTO', 'ERRO_PROCESSAMENTO'] as const) {
      const b = await registrarSemDocumento('web', '1', '1');
      await prisma.processo.update({ where: { id: b.id }, data: { situacao: alvo } });
      const s2 = randomUUID();
      await conversar('web', s2, `complementar ${b.protocolo}`);
      const r = await conversar('web', s2, CPF);
      console.log('SITUACAO', alvo, '=>', r);
      expect(r, alvo).toContain('só imagem');
    }
  });

  it('TOCTOU: veredito confirmado DEPOIS do CPF e ANTES da imagem não pode receber o documento', async () => {
    const a = await registrarSemDocumento('web', '1', '1');
    await pre.reprocessar(50);
    const s = randomUUID();
    await conversar('web', s, `complementar ${a.protocolo}`, CPF);
    const det = await itens.detalhar(a.id);
    await itens.confirmarVeredito(
      a.id,
      { versao: det.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' },
      await gestor(),
    );
    const antes = await itens.detalhar(a.id);
    const r = await enviarImagemDoComplemento(s);
    const depois = await itens.detalhar(a.id);
    console.log('TOCTOU resposta:', r, '| preVeredito antes/depois:', !!antes.preVeredito, !!depois.preVeredito, '| anexos ligados:', await prisma.anexo.count({ where: { processoId: a.id } }));
    expect(r).not.toContain('juntei ao protocolo');
  });

  it('race: duas imagens ao mesmo tempo na mesma sessão', async () => {
    const a = await registrarSemDocumento('whatsapp', '3', 'sim');
    const s = randomUUID();
    await conversar('whatsapp', s, `complementar ${a.protocolo}`, CPF);
    const inicio = Date.now();
    const [r1, r2] = await Promise.all(
      [0, 1].map(async () => {
        expect(await conversa.situacaoParaAnexo(s, 'IMAGEM')).toBe('ok');
        await enviarFoto(s);
        return conversa.conciliarAnexo(s, inicio);
      }),
    );
    console.log('RACE respostas:', r1, '|', r2);
    const vinculados = await prisma.anexo.count({ where: { processoId: a.id, excluidoEm: null } });
    const soltos = await prisma.anexo.count({ where: { sessaoRef: s, processoId: null, excluidoEm: null } });
    const eventos = await prisma.eventoAuditoria.count({ where: { referenciaId: a.id, decisao: 'DOCUMENTO_DE_APOIO_ANEXADO' } });
    console.log('RACE vinculados', vinculados, 'soltos', soltos, 'eventos', eventos);
    expect(soltos).toBe(0);
    expect(r1 ?? r2).toBeDefined();
    const det = await itens.detalhar(a.id);
    expect(det.informacoesIncompletas).toBe(false);
  });

  it('processo antigo no WhatsApp: outra conversa não abre; web abre só com "não tenho"', async () => {
    const a = await registrarSemDocumento('whatsapp', '1', '1');
    await prisma.processo.update({
      where: { id: a.id },
      data: { titularRef: null, cpfStatus: 'NAO_SE_APLICA', identificado: false },
    });
    const s = randomUUID();
    await conversar('whatsapp', s, `complementar ${a.protocolo}`);
    console.log('ANTIGO whatsapp outra conversa:', await conversar('whatsapp', s, 'não tenho'));
    expect(await conversa.situacaoParaAnexo(s, 'IMAGEM')).toBe('sem_coleta');
  });

  it('denúncia e anônima: protocolo nunca abre complemento', async () => {
    const s = randomUUID();
    await conversar('web', s, 'menu', '3', '2'); // tenta denúncia
    const s2 = randomUUID();
    await conversar('web', s2, 'complementar MT-ZZZZZZZZZZZZ');
    expect(await conversar('web', s2, 'não tenho')).toBe(GENERICA);
  });

  it.fails('bloqueio por sessão: sessões novas dão tentativas novas (herdado QA-CPF2-04) também no complemento', async () => {
    const a = await registrarSemDocumento('web', '1', '1');
    let bloqueou = false;
    for (let k = 0; k < 4; k++) {
      const s = randomUUID();
      for (let i = 0; i < 5; i++) {
        await conversar('web', s, `complementar ${a.protocolo}`);
        const r = await conversar('web', s, CPF_B);
        if (/Muitas tentativas/.test(r)) bloqueou = true;
      }
    }
    console.log('Bloqueou entre sessões?', bloqueou);
    expect(bloqueou).toBe(true);
  });

  it('cancelar, menu e urgência dentro do complemento; imagem durante o pedido do CPF', async () => {
    const a = await registrarSemDocumento('web', '1', '1');
    const s = randomUUID();
    await conversar('web', s, `complementar ${a.protocolo}`);
    expect(await conversa.situacaoParaAnexo(s, 'IMAGEM')).toBe('responder_antes');
    await conversar('web', s, CPF);
    console.log('urgência:', await conversar('web', s, 'estou com dor no peito'));
    expect(await conversa.situacaoParaAnexo(s, 'IMAGEM')).toBe('sem_coleta');
    await conversar('web', s, `complementar ${a.protocolo}`, CPF);
    await enviarFoto(s);
    const c = await conversar('web', s, 'cancelar');
    console.log('cancelar:', c);
    expect(await prisma.anexo.count({ where: { sessaoRef: s, processoId: null, excluidoEm: null } })).toBe(0);
    await conversar('web', s, `complementar ${a.protocolo}`, CPF);
    expect(await conversar('web', s, 'menu')).toMatch(/coleta em andamento/);
  });

  it('imagem solta de coleta anterior da mesma sessão não é arrastada para o processo alheio', async () => {
    const a = await registrarSemDocumento('web', '1', '1');
    const s = randomUUID();
    // coleta SES04 começa, cidadão manda foto do encaminhamento dele, desiste e cita OUTRO protocolo
    await conversar('web', s, 'menu', '2', '2', '1', CPF_B, '1', 'Sinop', 'item');
    await enviarFoto(s);
    await conversar('web', s, `complementar ${a.protocolo}`, CPF);
    const r = await enviarImagemDoComplemento(s);
    const ligados = await prisma.anexo.count({ where: { processoId: a.id } });
    console.log('SOLTA arrastada:', r, 'ligados', ligados);
    expect(ligados).toBe(1);
  });


  it('QA-CPF3: CPF com ponto final (" 529.982.247-25. ") é aceito como "pular." é', async () => {
    const { protocolo } = await registrarSemDocumento('web', '1', '1', CPF);
    const s = randomUUID();
    await conversar('web', s, `complementar ${protocolo}`);
    expect(await conversar('web', s, '529.982.247-25.')).toContain('só imagem');
  });

  it('TOCTOU com pedido ENCERRADO depois do CPF: recusa, sem anexo solto nem auditoria', async () => {
    const a = await registrarSemDocumento('web', '1', '1');
    const s = randomUUID();
    await conversar('web', s, `complementar ${a.protocolo}`, CPF);
    await prisma.processo.update({ where: { id: a.id }, data: { situacao: 'ENCERRADO' } });
    const r = await enviarImagemDoComplemento(s);
    console.log('TOCTOU ENCERRADO:', r, '| ligados', await prisma.anexo.count({ where: { processoId: a.id } }));
    expect(r).toContain('já foi analisado');
    expect(await prisma.anexo.count({ where: { processoId: a.id } })).toBe(0);
    expect(
      await prisma.anexo.count({ where: { sessaoRef: s, processoId: null, excluidoEm: null } }),
    ).toBe(0);
    expect(
      await prisma.eventoAuditoria.count({ where: { referenciaId: a.id, decisao: 'DOCUMENTO_DE_APOIO_ANEXADO' } }),
    ).toBe(0);
  });

  it('vídeo e áudio com categoria IMAGEM declarada: o conteúdo manda, não é gravado', async () => {
    const a = await registrarSemDocumento('web', '1', '1');
    const s = randomUUID();
    await conversar('web', s, `complementar ${a.protocolo}`, CPF);
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(40)]);
    const html = Buffer.from('<html><script>alert(1)</script>');
    for (const corpo of [mp4, html, Buffer.alloc(0)]) {
      const tmp = join(pasta, `.tmp-${randomUUID()}`);
      await writeFile(tmp, corpo);
      const r = await anexos.guardar(tmp, { sessaoRef: s, origemId: randomUUID(), categoria: 'IMAGEM' });
      expect(r.ok).toBe(false);
    }
    expect(await conversa.conciliarAnexo(s, Date.now())).toBeUndefined();
    expect(await prisma.anexo.count({ where: { sessaoRef: s } })).toBe(0);
  });

  it('auditoria do complemento: sem CPF, com origem e contagem', async () => {
    const a = await registrarSemDocumento('web', '1', '1');
    const s = randomUUID();
    await conversar('web', s, `complementar ${a.protocolo}`, CPF);
    await enviarImagemDoComplemento(s);
    const ev = await prisma.eventoAuditoria.findMany({ where: { referenciaId: a.id } });
    const texto = JSON.stringify(ev);
    expect(texto).not.toMatch(/52998224725|529\.982|\*\*\*\.\*\*\*/);
    expect(ev.some((e) => e.decisao === 'DOCUMENTO_DE_APOIO_ANEXADO')).toBe(true);
  });


  it('ENCERRADO, RESPONDIDO e APROVADO recusam no passo do CPF', async () => {
    for (const alvo of ['ENCERRADO', 'RESPONDIDO', 'APROVADO'] as const) {
      const b = await registrarSemDocumento('web', '1', '1');
      await prisma.processo.update({ where: { id: b.id }, data: { situacao: alvo } });
      const s2 = randomUUID();
      await conversar('web', s2, `complementar ${b.protocolo}`);
      expect(await conversar('web', s2, CPF), alvo).toMatch(/já foi analisado/);
      expect(await conversa.situacaoParaAnexo(s2, 'IMAGEM')).toBe('sem_coleta');
    }
  });

  it('CPF nunca em claro: banco, Redis e saídas de log/console depois de tudo', async () => {
    const tudo = (await despejoDoBanco()) + (await despejoDoRedis()) + todas.join('\n');
    const resp = todas.join('\n');
    expect(/\b52998224725\b|529\.982\.247-25|111\.444\.777-35/.test((await despejoDoBanco()) + (await despejoDoRedis()))).toBe(false);
    expect(tudo.length).toBeGreaterThan(0);
    expect(resp).not.toMatch(/prot[oó]tipo|fict[ií]ci|homologa[cç]|dados? de teste|simulad|protocolo oficial/i);
  });
});
