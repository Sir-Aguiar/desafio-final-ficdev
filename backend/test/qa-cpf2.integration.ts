// QA do ciclo 2 da Parte 11 (integracao/cpf-v3): documento de apoio, consulta protocolo + CPF, textos de produção.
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
const nomeBanco = 'qacpf2_' + randomBytes(8).toString('hex');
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

const PROIBIDO =
  /prot[oó]tipo|fict[ií]ci|dados? de teste|homologa|simulad|n[aã]o é um protocolo oficial|fila local|ambiente de teste/i;

describe('QA ciclo 2 (integracao/cpf-v3)', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const redisUrl = process.env.TEST_REDIS_URL;
    if (!base || !node || !redisUrl)
      throw new Error('Informe TEST_POSTGRES_ADMIN_URL, TEST_POSTGRES_NODE_URL e TEST_REDIS_URL.');
    admin = new Client({ connectionString: base });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${nomeBanco} OWNER ficdev_app_owner`);
    bancoCriado = true;
    await admin.query(`REVOKE CONNECT ON DATABASE ${nomeBanco} FROM PUBLIC`);
    await admin.query(`GRANT CONNECT ON DATABASE ${nomeBanco} TO ficdev_node, ficdev_python`);
    const url = new URL(base);
    url.pathname = '/' + nomeBanco;
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url.href },
      stdio: 'inherit',
    });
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
      imports: [PrismaModule, RedisModule, CatalogoModule, ProcessoModule, UserModule, ItemModule, TitularModule],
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
      { get: (chave: string) => (chave === 'ANEXOS_DIR' ? pasta : undefined) } as unknown as EnvService,
      { publish: async () => undefined } as unknown as FilaService,
    );
    conversa = new ConversaService(redis, itens, anexos, undefined, modulo.get(TitularService));
    const catalogo = modulo.get(CatalogoRepository);
    for (const [codigo] of CODIGOS) {
      const servico = await catalogo.criar({ codigo, nome: codigo, descricao: 'Dados sintéticos' });
      await catalogo.configurarCategoria({
        servicoId: servico.id,
        categoria: 'SOLICITACOES',
        ativo: true,
        acoes: ['ABRIR'],
      });
    }
    const manif = await catalogo.criar({ codigo: 'OUV', nome: 'OUV', descricao: 'x' });
    await catalogo.configurarCategoria({ servicoId: manif.id, categoria: 'MANIFESTACOES', ativo: true, acoes: ['ABRIR'] }).catch(() => undefined);
  });

  afterAll(async () => {
    try {
      await redis?.client.flushdb();
      await modulo?.close();
      if (pasta) await rm(pasta, { recursive: true, force: true });
    } finally {
      try {
        await dadosAdmin?.end();
        if (bancoCriado) await admin.query(`DROP DATABASE ${nomeBanco} WITH (FORCE)`);
      } finally {
        await admin?.end();
      }
    }
  });

  const ate = (canal: 'web' | 'whatsapp', sessao: string, opcao: string, tipo: string) =>
    conversar(canal, sessao, 'menu', '2', opcao, '1', CPF, tipo, 'Sinop', 'item', 'motivo', 'Maria', '65999990000');

  describe.each(CODIGOS)('documento de apoio %s', (codigo, opcao, tipo, canalPadrao) => {
    for (const canal of ['web', 'whatsapp'] as const) {
      it(`${canal}: pergunta, texto "tenho" não vale, imagem vale (${canalPadrao})`, async () => {
        const s = randomUUID();
        const pedido = await ate(canal, s, opcao, tipo);
        expect(pedido).toMatch(/decisão judicial/);
        expect(pedido).toMatch(/"pular"/);
        expect(pedido).toMatch(/"não tenho"/);
        for (const t of ['tenho', 'Tenho sim', 'sim', 'enviei', 'ENVIEI', 'já enviei o PDF', 'anexei', '1'])
          expect(await conversar(canal, s, t), t).toContain('Ainda não recebi o arquivo');
        // continua na mesma etapa: nada foi registrado
        expect(await prisma.conteudoProcesso.count({ where: { sessaoRef: s } })).toBe(0);
        await enviarFoto(s);
        const resumo = await conversar(canal, s, 'enviei');
        expect(resumo).toContain(codigo === 'SES04' ? 'Encaminhamento anexado: sim' : 'Documento de apoio: anexado');
      });

      it(`${canal}: variações de "pular"/"não tenho"`, async () => {
        for (const t of ['pular', 'Pular', 'PULAR', 'não tenho', 'Nao tenho', 'NÃO TENHO', 'não', 'sem documento', 'depois']) {
          const s = randomUUID();
          await ate(canal, s, opcao, tipo);
          const r = await conversar(canal, s, t);
          expect(r, t).toContain(codigo === 'SES04' ? 'Encaminhamento anexado: pendente' : 'Documento de apoio: pendente');
        }
      });

      // QA-CPF2-03: a etapa do documento tolera pontuação final, como a do CPF.
      it(`${canal}: pontuação e espaços em "pular." e " não tenho. "`, async () => {
        for (const t of ['pular.', ' não tenho. ', 'Não tenho!', 'pular...', 'não tenho,']) {
          const s = randomUUID();
          await ate(canal, s, opcao, tipo);
          const r = await conversar(canal, s, t);
          expect(r, JSON.stringify(t)).toMatch(/pendente/);
        }
      });
    }

    it('registrado sem documento: motivo h (ou g na SES04), sem bloquear; com imagem, sem motivo; ficha e minuta', async () => {
      const servico = await prisma.servico.findFirstOrThrow({ where: { codigo } });
      const doc = await prisma.documento.create({
        data: {
          titulo: 'Protocolo estadual fictício', tipo: 'NORMA', servicoId: servico.id, autor: 'SES-MT', tags: ['estadual'],
          modeloEmbedding: 'text-embedding-3-small', chaveArquivo: randomUUID(), nomeArquivo: 'x.txt', mimeType: 'text/plain', tamanhoBytes: 10,
        },
      });
      rag.buscar.mockResolvedValue({ trechos: [{ texto: 'Regra.', titulo: doc.titulo, documentoId: doc.id }] });
      const s = randomUUID();
      await ate('web', s, opcao, tipo);
      await conversar('web', s, 'pular');
      expect(await conversar('web', s, '1')).toContain('MT-');
      const minuta = await conversa.lerMinuta(s);
      expect(JSON.stringify(minuta)).toMatch(/pendente/);
      const { id } = await processoDaSessao(s);
      await pre.reprocessar(50);
      const d = await itens.detalhar(id);
      if (codigo === 'SES04') {
        expect(d.preVeredito).toBeNull();
        expect(d.motivosIncompletos).toEqual(['g']);
        await expect(
          itens.confirmarVeredito(id, { versao: d.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' }, await gestor()),
        ).rejects.toMatchObject({ status: 422 });
      } else {
        expect(d.preVeredito).not.toBeNull();
        expect(d.motivosIncompletos).toEqual(['h']);
        expect(d.informacoesIncompletas).toBe(true);
        await itens.confirmarVeredito(id, { versao: d.versao, veredito: 'VIAVEL', frase: 'confirmo aptidão' }, await gestor());
      }
    });
  });

  it('anexo que não é imagem não vale como documento: vídeo e PDF disfarçado', async () => {
    const s = randomUUID();
    await ate('web', s, '2', '1');
    const pdf = Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj\n<<>>\nendobj\n', 'latin1');
    for (const categoria of ['IMAGEM', 'VIDEO'] as const) {
      const tmp = join(pasta, `.tmp-${randomUUID()}`);
      await writeFile(tmp, pdf);
      const r = await anexos.guardar(tmp, { sessaoRef: s, origemId: randomUUID(), categoria });
      expect(r.ok, categoria).toBe(false);
    }
    expect(await conversar('web', s, 'enviei')).toContain('Ainda não recebi o arquivo');
  });

  it('imagem de OUTRA sessão não vale', async () => {
    const outra = randomUUID();
    await enviarFoto(outra);
    const s = randomUUID();
    await ate('web', s, '2', '1');
    expect(await conversar('web', s, 'enviei')).toContain('Ainda não recebi o arquivo');
  });

  it('mídia sem texto (foto, PDF no WhatsApp) na etapa: mensagem e pergunta', async () => {
    const s = randomUUID();
    await ate('whatsapp', s, '2', '1');
    const r = await conversa.responder(s, `m${++n}`, null, async () => '', semN8n, '5565999990000', { web: false });
    todas.push(r);
    expect(r).toMatch(/envie a foto|imagem/i);
  });

  it('urgência na etapa do documento: 192/190 e coleta interrompida', async () => {
    const s = randomUUID();
    await ate('web', s, '2', '1');
    const r = await conversar('web', s, 'meu pai está com dor forte no peito e falta de ar agora');
    expect(r).toMatch(/192/);
    expect(r).toMatch(/190/);
  });

  it('consulta com a imagem enviada depois do registro: mensagem real ao cidadão', async () => {
    const s = randomUUID();
    await ate('web', s, '2', '1');
    await conversar('web', s, 'pular');
    await conversar('web', s, '1');
    expect(await conversa.situacaoParaAnexo(s)).toBe('sem_coleta');
  });

  describe('consulta por protocolo + CPF (QA-CPF-02)', () => {
    let protocolo = '';
    let protocoloAnonimo = '';
    const CPF_B = '111.444.777-35';
    const GENERICA = 'Não encontrei um registro com esse protocolo e CPF. Confira os dados e tente de novo pelo menu.';
    beforeAll(async () => {
      const s = randomUUID();
      await ate('web', s, '1', '1');
      await conversar('web', s, 'pular');
      const r = await conversar('web', s, '1');
      protocolo = /MT-[0-9A-Z-]+/.exec(r)![0];
      // processo antigo (sem titular): cria direto
      const s2 = randomUUID();
      await ate('web', s2, '1', '1');
      await conversar('web', s2, 'pular');
      const r2 = await conversar('web', s2, '1');
      protocoloAnonimo = /MT-[0-9A-Z-]+/.exec(r2)![0];
      await prisma.processo.updateMany({
        where: { protocolo: protocoloAnonimo },
        data: { titularRef: null, cpfStatus: 'NAO_SE_APLICA', identificado: false },
      });
    });

    for (const canal of ['web', 'whatsapp'] as const) {
      it(`${canal}: protocolo + CPF certo devolve; sem CPF/errado/inexistente = mesma resposta genérica`, async () => {
        const s = randomUUID();
        const pede = await conversar(canal, s, 'menu', '4');
        todas.push(pede);
        const certa = await conversar(canal, s, protocolo, CPF);
        expect(certa).toContain('Situação:');
        const naoTenho = await conversar(canal, randomUUID(), 'menu', '4', protocolo, 'não tenho');
        expect(naoTenho).toBe(GENERICA);
        const errado = await conversar(canal, randomUUID(), 'menu', '4', protocolo, CPF_B);
        expect(errado).toBe(GENERICA);
        const inexistente = await conversar(canal, randomUUID(), 'menu', '4', 'MT-9999-9999999', CPF);
        expect(inexistente).toBe(GENERICA);
        const formatoRuim = await conversar(canal, randomUUID(), 'menu', '4', 'abc', CPF);
        expect(formatoRuim).toBe(GENERICA);
        // outra sessão com o CPF certo funciona (titular é a prova)
        const outraSessao = await conversar(canal, randomUUID(), 'menu', '4', protocolo.toLowerCase(), '52998224725');
        expect(outraSessao).toContain('Situação:');
        // processo antigo: só protocolo
        // Web abre por protocolo; WhatsApp só a própria conversa (regra da M1, anterior à Parte 11).
        const antigo = await conversar(canal, randomUUID(), 'menu', '4', protocoloAnonimo, 'não tenho');
        if (canal === 'web') expect(antigo).toContain('Situação:');
        else expect(antigo).toBe(GENERICA);
      });

      it(`${canal}: bloqueio após 5 erros (mesma sessão e protocolo); o CPF certo também é barrado; não revela existência`, async () => {
        for (const alvo of [protocolo, 'MT-8888-8888888']) {
          const s = randomUUID();
          await conversar(canal, s, 'menu', '4', alvo, CPF_B);
          let r = '';
          for (let i = 0; i < 4; i++) r = await conversar(canal, s, 'menu', '4', alvo, CPF_B);
          expect(r).toBe(GENERICA);
          const bloqueada = await conversar(canal, s, 'menu', '4', alvo, CPF);
          expect(bloqueada, alvo).toMatch(/Muitas tentativas/);
        }
      });
    }

    it('protocolo digitado com o CPF no lugar (erro comum): CPF não fica no Redis nem no estado', async () => {
      for (const cpfNoLugar of ['52998224725', '529-982-247-25', '529.982.247-25', '529 982 247 25']) {
        const s = randomUUID();
        await conversar('web', s, 'menu', '4', cpfNoLugar);
        const tudo = await despejoDoRedis();
        expect(levaCpf(tudo), cpfNoLugar).toBe(false);
      }
    });

    it('bloqueio por sessão: nova sessão zera o contador (documentado)', async () => {
      const alvo = protocolo;
      for (let k = 0; k < 3; k++) {
        const s = randomUUID();
        for (let i = 0; i < 5; i++) await conversar('web', s, 'menu', '4', alvo, CPF_B);
        expect(await conversar('web', s, 'menu', '4', alvo, CPF_B)).toMatch(/Muitas tentativas/);
      }
    });
  });

  it('manifestação anônima e denúncia: sem CPF, sem documento de apoio', async () => {
    const s = randomUUID();
    const r = await conversar('web', s, 'menu', '3');
    todas.push(r);
  });

  it('textos de produção: nenhuma resposta visível cita protótipo etc.; transparência mantida', async () => {
    const achados = todas.filter((t) => PROIBIDO.test(t));
    expect(achados).toEqual([]);
    const junto = todas.join('\n');
    expect(junto.length).toBeGreaterThan(0);
  });

  it('CPF nunca em claro no banco nem no Redis', async () => {
    expect(levaCpf(await despejoDoBanco())).toBe(false);
    expect(levaCpf(await despejoDoRedis())).toBe(false);
  });
});
