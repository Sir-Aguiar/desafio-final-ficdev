import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { RedisModule } from '../src/infra/redis/redis.module.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { CatalogoModule } from '../src/modules/catalogo/catalogo.module.js';
import { CatalogoRepository } from '../src/modules/catalogo/repositories/catalogo.repository.js';
import {
  JANELA_MS,
  chaveDaJanela,
} from '../src/modules/chatbot/entrega-whatsapp.js';
import { InatividadeService } from '../src/modules/chatbot/inatividade.service.js';
import { PrismaChatbotRepository } from '../src/modules/chatbot/repositories/prisma-chatbot.repository.js';
import { ItemModule } from '../src/modules/item/item.module.js';
import { ItemService } from '../src/modules/item/item.service.js';
import { UserModule } from '../src/modules/user/user.module.js';
import { UserRepository } from '../src/modules/user/repositories/user.repository.js';

const nomeBanco = 'entrega_' + randomBytes(8).toString('hex');
let admin: Client;
let bancoCriado = false;
let modulo: TestingModule;
let prisma: PrismaService;
let redis: RedisService;
let itens: ItemService;
let servico: InatividadeService;
const fetchFalso = vi.fn();

async function publicar(comJanela: { de: string; em: number } | null) {
  const sessaoRef = randomUUID();
  const dados = {
    operacaoId: randomUUID(),
    sessaoRef,
    fluxo: 'solicitacao' as const,
    cenario: 'medicamento' as const,
    tipo: 'Sim',
    municipio: 'Sinop',
    relato: 'Relato sintético',
    medicamento: 'Dado sintético',
    contatoNome: 'Pessoa Fictícia',
    contatoTelefone: '65999990000',
  };
  const protocolo = await itens.registrar(dados);
  const conteudo = await prisma.conteudoProcesso.findFirstOrThrow({
    where: { sessaoRef },
  });
  const autor = await modulo.get(UserRepository).criar({
    nome: 'Revisor fictício',
    email: randomUUID() + '@example.test',
    senhaHash: 'hash-ficticio',
  });
  // Sem pré-veredito (IA indisponível, tentativas esgotadas): o gestor decide.
  await prisma.conteudoProcesso.update({
    where: { processoId: conteudo.processoId },
    data: { preVereditoTentativas: 3 },
  });
  const confirmado = await itens.confirmarVeredito(
    conteudo.processoId,
    { versao: 1, veredito: 'VIAVEL', frase: 'confirmo aptidao' },
    autor.id,
  );
  await itens.decidir(
    conteudo.processoId,
    {
      versao: confirmado.versao,
      decisao: 'APROVADA',
      texto: 'Orientação publicada com segurança',
      resultadoTriagem: 'VIAVEL',
    },
    autor.id,
  );
  if (comJanela)
    await redis.client.set(chaveDaJanela(sessaoRef), JSON.stringify(comJanela));
  const { numero } = await prisma.versaoRespostaProcesso.findFirstOrThrow({
    where: { processoId: conteudo.processoId, publicadaEm: { not: null } },
  });
  return { protocolo, processoId: conteudo.processoId, numero };
}

async function manifestar(
  tipo: string,
  decisao: 'APROVADA' | 'REPROVADA' | 'CORRECAO_SOLICITADA',
  comJanela: { de: string; em: number } | null,
) {
  const sessaoRef = randomUUID();
  const protocolo = await itens.registrar({
    operacaoId: randomUUID(),
    sessaoRef,
    fluxo: 'manifestacao',
    tipo,
    municipio: 'Sinop',
    relato: 'Relato sintético',
  });
  const { processoId } = await prisma.conteudoProcesso.findFirstOrThrow({
    where: { sessaoRef },
  });
  const autor = await modulo.get(UserRepository).criar({
    nome: 'Revisor fictício',
    email: randomUUID() + '@example.test',
    senhaHash: 'hash-ficticio',
  });
  await itens.decidir(
    processoId,
    {
      versao: 1,
      decisao,
      texto: 'Resposta à manifestação',
      justificativa: 'Motivo interno',
    },
    autor.id,
  );
  if (comJanela)
    await redis.client.set(chaveDaJanela(sessaoRef), JSON.stringify(comJanela));
  return { protocolo, processoId };
}

const entregas = (processoId: string) =>
  prisma.entregaWhatsapp.findMany({ where: { processoId } });

describe('entrega do aviso pelo WhatsApp (PostgreSQL e Redis reais)', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const url = process.env.TEST_REDIS_URL;
    if (!base || !node || !url)
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL, TEST_POSTGRES_NODE_URL e TEST_REDIS_URL.',
      );
    admin = new Client({ connectionString: base });
    await admin.connect();
    await admin.query(
      'CREATE DATABASE ' + nomeBanco + ' OWNER ficdev_app_owner',
    );
    bancoCriado = true;
    await admin.query(
      'GRANT CONNECT ON DATABASE ' + nomeBanco + ' TO ficdev_node',
    );
    const dono = new URL(base);
    dono.pathname = '/' + nomeBanco;
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      { env: { ...process.env, DATABASE_URL: dono.href }, stdio: 'inherit' },
    );
    const nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
    process.env.DATABASE_URL = nodeUrl.href;
    process.env.REDIS_URL = url;
    delete process.env.REDIS_PASSWORD;
    process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-de-integracao';
    process.env.JWT_EXPIRES_IN = '8h';
    modulo = await Test.createTestingModule({
      imports: [
        PrismaModule,
        RedisModule,
        CatalogoModule,
        UserModule,
        ItemModule,
      ],
    }).compile();
    await modulo.init();
    prisma = modulo.get(PrismaService);
    redis = modulo.get(RedisService);
    itens = modulo.get(ItemService);
    const catalogo = modulo.get(CatalogoRepository);
    const s = await catalogo.criar({
      codigo: 'SES01',
      nome: 'SES01',
      descricao: 'Dados sintéticos',
    });
    await catalogo.configurarCategoria({
      servicoId: s.id,
      categoria: 'SOLICITACOES',
      ativo: true,
      acoes: ['ABRIR'],
    });
    const m = await catalogo.criar({
      codigo: 'SES09',
      nome: 'SES09',
      descricao: 'Dados sintéticos',
    });
    await catalogo.configurarCategoria({
      servicoId: m.id,
      categoria: 'MANIFESTACOES',
      ativo: true,
      acoes: ['ABRIR'],
    });
    const env = {
      get: (k: string) => (k === 'WA_GRAPH_VERSION' ? 'v21.0' : ''),
    };
    const canal = {
      credenciais: async () => ({ phoneNumberId: '123456', token: 't' }),
    };
    servico = new InatividadeService(
      env as never,
      {} as never,
      canal as never,
      redis,
      new PrismaChatbotRepository(prisma),
    );
  });

  afterAll(async () => {
    try {
      await modulo?.close();
    } finally {
      try {
        if (bancoCriado)
          await admin.query('DROP DATABASE ' + nomeBanco + ' WITH (FORCE)');
      } finally {
        await admin?.end();
      }
    }
  });

  afterEach(() => {
    fetchFalso.mockReset();
    vi.unstubAllGlobals();
  });

  it('avisa uma vez, sem conteúdo da resposta, e não repete', async () => {
    vi.stubGlobal('fetch', fetchFalso);
    fetchFalso.mockResolvedValue({ ok: true, status: 200 });
    const { protocolo, processoId, numero } = await publicar({
      de: '5565988887777',
      em: Date.now() - 1000,
    });
    await servico.entregarRespostas();
    await servico.entregarRespostas();
    const chamadas = fetchFalso.mock.calls.filter(
      ([, init]) => JSON.parse(init.body as string).to === '5565988887777',
    );
    expect(chamadas).toHaveLength(1);
    const corpo = JSON.parse(chamadas[0]![1].body as string);
    expect(corpo.text.body).toContain(protocolo);
    expect(corpo.text.body).not.toContain('Orientação publicada');
    const [linha] = await entregas(processoId);
    expect(linha).toMatchObject({
      estado: 'ENVIADA',
      tentativas: 1,
      versao: numero,
    });
    expect(linha!.enviadaEm).toBeInstanceOf(Date);
  });

  it('versão substituída não recebe aviso: só a vigente, uma por processo', async () => {
    vi.stubGlobal('fetch', fetchFalso);
    fetchFalso.mockResolvedValue({ ok: true, status: 200 });
    const { processoId, numero } = await publicar({
      de: '5565977776666',
      em: Date.now() - 1000,
    });
    const autor = await prisma.versaoRespostaProcesso.findFirstOrThrow({
      where: { processoId, numero },
      select: { revisorRef: true },
    });
    const atual = await itens.detalhar(processoId);
    const editado = await itens.salvarTexto(
      processoId,
      atual.versao,
      'Orientação revisada com segurança',
      autor.revisorRef!,
    );
    await itens.decidir(
      processoId,
      {
        versao: editado.versao,
        decisao: 'APROVADA',
        texto: 'Orientação revisada com segurança',
        resultadoTriagem: 'VIAVEL',
      },
      autor.revisorRef!,
    );
    await servico.entregarRespostas();
    const linhas = await entregas(processoId);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.versao).toBeGreaterThan(numero);
  });

  it('não permite duas linhas para a mesma versão', async () => {
    const { processoId, numero } = await publicar(null);
    await servico.entregarRespostas();
    await expect(
      prisma.entregaWhatsapp.create({ data: { processoId, versao: numero } }),
    ).rejects.toThrow();
  });

  it('fora da janela e sem canal: não envia e registra', async () => {
    vi.stubGlobal('fetch', fetchFalso);
    const fora = await publicar({
      de: '5565977776666',
      em: Date.now() - JANELA_MS - 5000,
    });
    const web = await publicar(null);
    await servico.entregarRespostas();
    expect(fetchFalso).not.toHaveBeenCalled();
    expect((await entregas(fora.processoId))[0]?.estado).toBe('FORA_DA_JANELA');
    expect((await entregas(web.processoId))[0]?.estado).toBe('SEM_CANAL');
  });

  it('falha registra erro, respeita espera e limite, e a publicação segue', async () => {
    vi.stubGlobal('fetch', fetchFalso);
    fetchFalso.mockResolvedValue({ ok: false, status: 503 });
    const { processoId } = await publicar({
      de: '5565966665555',
      em: Date.now(),
    });
    await servico.entregarRespostas();
    await servico.entregarRespostas();
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    expect((await entregas(processoId))[0]).toMatchObject({
      estado: 'PENDENTE',
      tentativas: 1,
      codigoErro: 'HTTP_503',
    });
    for (const minutos of [10, 60, 120]) {
      await servico.entregarRespostas(Date.now() + minutos * 60_000);
    }
    expect(fetchFalso).toHaveBeenCalledTimes(3);
    expect((await entregas(processoId))[0]).toMatchObject({
      estado: 'FALHOU',
      tentativas: 3,
    });
    const processo = await prisma.processo.findUniqueOrThrow({
      where: { id: processoId },
    });
    expect(processo.situacao).toBe('RESPONDIDO');
  });

  it('manifestação aprovada e reprovada: um aviso por evento, texto próprio, sem conteúdo', async () => {
    vi.stubGlobal('fetch', fetchFalso);
    fetchFalso.mockResolvedValue({ ok: true, status: 200 });
    const agora = { de: '5565955554444', em: Date.now() };
    const aprovada = await manifestar('Reclamação', 'APROVADA', agora);
    const reprovada = await manifestar('Elogio', 'REPROVADA', {
      ...agora,
      de: '5565944443333',
    });
    await servico.entregarRespostas();
    await servico.entregarRespostas();
    expect(fetchFalso).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchFalso.mock.calls) {
      const { text } = JSON.parse(init.body as string);
      expect(text.body).toContain('sua manifestação, protocolo');
      expect(text.body).not.toMatch(/Resposta à manifestação|Motivo interno/);
    }
    expect((await entregas(aprovada.processoId))[0]).toMatchObject({
      evento: 'PUBLICADA',
      estado: 'ENVIADA',
    });
    expect((await entregas(reprovada.processoId))[0]).toMatchObject({
      evento: 'REPROVADA',
      estado: 'ENVIADA',
    });
  });

  it('manifestação fora da janela registra e não envia', async () => {
    vi.stubGlobal('fetch', fetchFalso);
    const { processoId } = await manifestar(
      'Reclamação',
      'CORRECAO_SOLICITADA',
      {
        de: '5565933332222',
        em: Date.now() - JANELA_MS - 5000,
      },
    );
    await servico.entregarRespostas();
    expect(fetchFalso).not.toHaveBeenCalled();
    expect((await entregas(processoId))[0]).toMatchObject({
      evento: 'REPROVADA',
      estado: 'FORA_DA_JANELA',
    });
  });

  it('denúncia não recebe aviso mesmo na janela', async () => {
    vi.stubGlobal('fetch', fetchFalso);
    const { processoId } = await manifestar('Denúncia', 'APROVADA', {
      de: '5565922221111',
      em: Date.now(),
    });
    await servico.entregarRespostas();
    expect(fetchFalso).not.toHaveBeenCalled();
    expect((await entregas(processoId))[0]).toMatchObject({
      estado: 'SEM_CANAL',
      codigoErro: 'SIGILO',
    });
  });

  it('o mesmo número de versão pode ter reprovação e depois publicação', async () => {
    const { processoId } = await manifestar('Reclamação', 'REPROVADA', null);
    await servico.entregarRespostas();
    const [antes] = await entregas(processoId);
    await expect(
      prisma.entregaWhatsapp.create({
        data: { processoId, versao: antes!.versao, evento: 'PUBLICADA' },
      }),
    ).resolves.toBeTruthy();
    await expect(
      prisma.entregaWhatsapp.create({
        data: { processoId, versao: antes!.versao, evento: 'REPROVADA' },
      }),
    ).rejects.toThrow();
  });
});
