import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { RedisModule } from '../src/infra/redis/redis.module.js';
import { RedisService } from '../src/infra/redis/redis.service.js';
import { ConversaService } from '../src/modules/chatbot/conversa.service.js';
import { ItemModule } from '../src/modules/item/item.module.js';
import { ItemService } from '../src/modules/item/item.service.js';
import { cenarios, type Cenario } from '../src/modules/item/item.js';
import { RelatorioModule } from '../src/modules/relatorio/relatorio.module.js';
import { RelatorioService } from '../src/modules/relatorio/relatorio.service.js';
import { AuditoriaModule } from '../src/modules/auditoria/auditoria.module.js';
import { AuditoriaService } from '../src/modules/auditoria/auditoria.service.js';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  Acao,
  CodigoCategoria,
  Situacao,
} from '../src/generated/prisma/client.js';
import { PrismaModule } from '../src/infra/prisma/prisma.module.js';
import { PrismaService } from '../src/infra/prisma/prisma.service.js';
import { AtendimentoModule } from '../src/modules/atendimento/atendimento.module.js';
import { AtendimentoRepository } from '../src/modules/atendimento/repositories/atendimento.repository.js';
import { CatalogoModule } from '../src/modules/catalogo/catalogo.module.js';
import { CatalogoRepository } from '../src/modules/catalogo/repositories/catalogo.repository.js';
import { ProcessoModule } from '../src/modules/processo/processo.module.js';
import { ProcessoRepository } from '../src/modules/processo/repositories/processo.repository.js';
import type { NovaPendencia } from '../src/modules/processo/repositories/processo.repository.js';
import { UserModule } from '../src/modules/user/user.module.js';
import { UserRepository } from '../src/modules/user/repositories/user.repository.js';
import { DocumentoModule } from '../src/modules/documento/documento.module.js';
import { DocumentoRepository } from '../src/modules/documento/repositories/documento.repository.js';

const nomeBanco = 'kev01_' + randomBytes(8).toString('hex');
let admin: Client;
let dadosAdmin: Client;
let nodeUrl: URL;
let pythonUrl: URL;
let bancoCriado = false;
let modulo: TestingModule;
let catalogo: CatalogoRepository;
let atendimentos: AtendimentoRepository;
let processos: ProcessoRepository;
let users: UserRepository;
let documentos: DocumentoRepository;
let prisma: PrismaService;
const vinculos = new Map<string, string>();
const ids = new Map<string, string>();

function vinculo(codigo: string, categoria: CodigoCategoria) {
  const id = vinculos.get(codigo + categoria);
  if (!id) throw new Error('Vínculo ausente na fixture.');
  return id;
}

function abrirSolicitacao() {
  return processos.abrir({
    operacaoId: randomUUID(),
    servicoCategoriaId: vinculo('SES01', 'SOLICITACOES'),
    canal: 'PORTAL',
  });
}

const matriz: [string, CodigoCategoria, Acao[]][] = [
  ['SES01', 'ORIENTACOES', ['ORIENTAR']],
  ['SES01', 'SOLICITACOES', ['ABRIR']],
  ['SES02', 'ORIENTACOES', ['ORIENTAR']],
  ['SES03', 'SOLICITACOES', ['CONFERIR']],
  ['SES04', 'ORIENTACOES', ['ORIENTAR']],
  ['SES05', 'ORIENTACOES', ['ORIENTAR']],
  ['SES06', 'ORIENTACOES', ['ORIENTAR']],
  ['SES07', 'ORIENTACOES', ['ORIENTAR']],
  ['SES08', 'ORIENTACOES', ['ORIENTAR']],
  ['SES09', 'ORIENTACOES', ['ORIENTAR']],
  ['SES09', 'MANIFESTACOES', ['ABRIR']],
  ['SES10', 'MANIFESTACOES', ['ACOMPANHAR']],
];

describe('Operação no PostgreSQL', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    const node = process.env.TEST_POSTGRES_NODE_URL;
    const python = process.env.TEST_POSTGRES_PYTHON_URL;
    const redis = process.env.TEST_REDIS_URL;
    if (!base || !node || !python || !redis)
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL, TEST_POSTGRES_NODE_URL, TEST_POSTGRES_PYTHON_URL e TEST_REDIS_URL da infraestrutura descartável com o init do Compose.',
      );
    nodeUrl = new URL(node);
    nodeUrl.pathname = '/' + nomeBanco;
    pythonUrl = new URL(python);
    pythonUrl.pathname = '/' + nomeBanco;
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
      {
        env: { ...process.env, DATABASE_URL: url.href },
        stdio: 'inherit',
      },
    );
    dadosAdmin = new Client({ connectionString: url.href });
    await dadosAdmin.connect();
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
        AtendimentoModule,
        ProcessoModule,
        UserModule,
        DocumentoModule,
        ItemModule,
        RelatorioModule,
        AuditoriaModule,
      ],
    }).compile();
    await modulo.init();
    catalogo = modulo.get(CatalogoRepository);
    atendimentos = modulo.get(AtendimentoRepository);
    processos = modulo.get(ProcessoRepository);
    users = modulo.get(UserRepository);
    documentos = modulo.get(DocumentoRepository);
    prisma = modulo.get(PrismaService);

    for (const [codigo, categoria, acoes] of matriz) {
      let servicoId = ids.get(codigo);
      if (!servicoId) {
        const servico = await catalogo.criar({
          codigo,
          nome: codigo,
          descricao: 'Dados sintéticos',
        });
        servicoId = servico.id;
        ids.set(codigo, servicoId);
      }
      const config = await catalogo.configurarCategoria({
        servicoId,
        categoria,
        ativo: true,
        acoes,
      });
      vinculos.set(codigo + categoria, config.id);
    }
  });

  afterAll(async () => {
    try {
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

  /** Parte 9: aprovar solicitação exige veredito confirmado. Sem mudar a versão do item. */
  async function confirmar(
    id: string,
    por: string,
    veredito: 'VIAVEL' | 'NAO_VIAVEL',
  ) {
    await prisma.conteudoProcesso.update({
      where: { processoId: id },
      data: {
        vereditoConfirmado: veredito,
        vereditoConfirmadoPor: por,
        vereditoConfirmadoEm: new Date(),
      },
    });
  }

  async function itemDeTeste(cenario?: Cenario) {
    const itens = modulo.get(ItemService);
    if (cenario) {
      await catalogo.configurarCategoria({
        servicoId: ids.get(cenarios[cenario].codigo)!,
        categoria: 'SOLICITACOES',
        ativo: true,
        acoes: ['ABRIR'],
      });
    }
    const dados = {
      operacaoId: randomUUID(),
      sessaoRef: randomUUID(),
      fluxo: cenario ? ('solicitacao' as const) : ('manifestacao' as const),
      cenario,
      tipo: cenario ? 'Sim' : 'Reclamação',
      municipio: 'Sinop',
      relato: 'Relato sintético',
      medicamento: 'Dado sintético',
      contatoNome: 'Pessoa Fictícia',
      contatoTelefone: '65999990000',
    };
    const protocolo = await itens.registrar(dados);
    const conteudo = await prisma.conteudoProcesso.findFirstOrThrow({
      where: { sessaoRef: dados.sessaoRef },
    });
    const autor = await users.criar({
      nome: 'Revisor fictício',
      email: randomUUID() + '@example.test',
      senhaHash: 'hash-ficticio',
    });
    return {
      itens,
      dados,
      protocolo,
      id: conteudo.processoId,
      autor: autor.id,
    };
  }

  it('materializa as tabelas como dono da aplicação e fornece opções ao frontend', async () => {
    const tabelas = await dadosAdmin.query<{ nome: string; dono: string }>(
      "SELECT tablename AS nome, tableowner AS dono FROM pg_tables WHERE schemaname = 'operacao' ORDER BY tablename",
    );
    expect(
      tabelas.rows.every((tabela) => tabela.dono === 'ficdev_app_owner'),
    ).toBe(true);
    expect(tabelas.rows.map((t) => t.nome)).toEqual(
      [
        'AcessoAnexo',
        'AcessoReplay',
        'Anexo',
        'Atendimento',
        'AtendimentoTrilha',
        'Categoria',
        'ConteudoProcesso',
        'Documento',
        'EntregaWhatsapp',
        'EventoAuditoria',
        'JobIngestao',
        'MovimentacaoProcesso',
        'PassoAtendimento',
        'PendenciaProcesso',
        'Processo',
        'RecebimentoChatbot',
        'RecuperacaoSenha',
        'RelatorioGerencial',
        'RequisitoDocumental',
        'Servico',
        'ServicoCategoria',
        'SigiloAtendimento',
        'TrechoDocumento',
        'Titular',
        'UsoOpenAi',
        'User',
        'VersaoRespostaProcesso',
      ].sort(),
    );
    expect(await catalogo.listarDisponiveis('MANIFESTACOES')).toEqual([
      { id: ids.get('SES09'), nome: 'SES09' },
      { id: ids.get('SES10'), nome: 'SES10' },
    ]);
    expect((await catalogo.buscar(ids.get('SES01')!))?.categorias).toHaveLength(
      2,
    );
  });

  it('habilita pgvector e preserva os limites dos papéis de execução', async () => {
    const extensao = await dadosAdmin.query<{
      versao: string;
      dimensoes: number;
    }>(
      "SELECT extversion AS versao, public.vector_dims('[1,2,3]'::public.vector) AS dimensoes FROM pg_extension WHERE extname = 'vector'",
    );
    expect(extensao.rows).toEqual([{ versao: '0.8.2', dimensoes: 3 }]);
    for (const url of [nodeUrl, pythonUrl]) {
      const login = new Client({ connectionString: url.href });
      await login.connect();
      try {
        expect(
          (await login.query('SELECT current_user AS papel')).rows,
        ).toEqual([{ papel: url.username }]);
        await expect(
          login.query('CREATE TABLE operacao.indevida (id int)'),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(
          login.query('CREATE EXTENSION pageinspect'),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(
          login.query('SELECT * FROM public."_prisma_migrations"'),
        ).rejects.toMatchObject({ code: '42501' });
        if (url === pythonUrl) {
          await expect(
            login.query('SELECT * FROM operacao."Servico"'),
          ).rejects.toMatchObject({ code: '42501' });
          await expect(
            login.query('SELECT * FROM operacao."RecebimentoChatbot"'),
          ).rejects.toMatchObject({ code: '42501' });
          await expect(
            login.query('SELECT id FROM operacao."TrechoDocumento"'),
          ).resolves.toMatchObject({ rows: [] });
          await expect(
            login.query(
              'UPDATE operacao."TrechoDocumento" SET titulo = titulo',
            ),
          ).rejects.toMatchObject({ code: '42501' });
          await login.query(`
            INSERT INTO operacao."TrechoDocumento" (
              id, indice, conteudo, "modeloEmbedding", "embeddingPequeno",
              titulo, tipo, "nomeArquivo", "mimeType", metadados
            )
            SELECT gen_random_uuid(), 0, 'texto', 'text-embedding-3-small',
              ('[' || string_agg('0', ',') || ']')::public.vector,
              'Titulo', 'manual', 'a.txt', 'text/plain', '{}'::jsonb
            FROM generate_series(1, 1536)
          `);
          await expect(
            login.query('DELETE FROM operacao."TrechoDocumento"'),
          ).resolves.toMatchObject({ rowCount: 1 });
        } else {
          await expect(
            login.query('SELECT id FROM operacao."RecebimentoChatbot"'),
          ).resolves.toMatchObject({ rows: [] });
          await expect(
            login.query('SELECT id FROM operacao."TrechoDocumento"'),
          ).resolves.toMatchObject({ rows: [] });
          await expect(
            login.query(
              'INSERT INTO operacao."TrechoDocumento" DEFAULT VALUES',
            ),
          ).rejects.toMatchObject({ code: '42501' });
          await expect(
            login.query('DELETE FROM operacao."TrechoDocumento"'),
          ).rejects.toMatchObject({ code: '42501' });
          await expect(
            login.query('DELETE FROM operacao."Atendimento"'),
          ).rejects.toMatchObject({ code: '42501' });
          await expect(
            login.query(
              'UPDATE operacao."MovimentacaoProcesso" SET motivo = NULL',
            ),
          ).rejects.toMatchObject({ code: '42501' });
        }
      } finally {
        await login.end();
      }
    }
  });

  it('normaliza o e-mail e preserva o hash apenas na persistência', async () => {
    const cadastro = {
      nome: 'Gestora',
      email: ' Gestora@EXAMPLE.COM ',
      senhaHash: 'hash-sintetico',
    };
    await expect(
      users.criar({ ...cadastro, senhaHash: ' ' }),
    ).rejects.toMatchObject({ status: 422 });
    const user = await users.criar(cadastro);
    expect(user.email).toBe('gestora@example.com');
    expect(user).not.toHaveProperty('senhaHash');
    expect(await users.buscar(user.id)).toEqual(user);
    expect(await users.buscarPorEmail(cadastro.email)).toEqual(user);
    expect(await users.listar()).toContainEqual(user);
    await expect(
      users.criar({ ...cadastro, email: user.email }),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      await prisma.user.findUnique({ where: { id: user.id } }),
    ).toHaveProperty('senhaHash', cadastro.senhaHash);
    expect(await users.desativar(user.id)).toMatchObject({ ativo: false });
    expect(await users.buscar(user.id)).not.toHaveProperty('senhaHash');
  });

  it('pagina usuários por nome e ID, incluindo inativos sem expor credenciais', async () => {
    const nome = 'Consulta KEV-05';
    const primeiro = await users.criar({
      nome,
      email: 'consulta1@example.test',
      senhaHash: 'hash-ficticio',
    });
    await users.criar({
      nome,
      email: 'consulta2@example.test',
      senhaHash: 'hash-ficticio',
    });
    await prisma.user.update({
      where: { id: primeiro.id },
      data: { ativo: false },
    });
    const todos = await users.listar();
    const vistos = [];
    for (let page = 1; page <= todos.length; page++) {
      const { usuarios, total } = await users.consultarPagina({
        page,
        limit: 1,
      });
      expect(total).toBe(todos.length);
      expect(usuarios).toHaveLength(1);
      expect(Object.keys(usuarios[0]).sort()).toEqual([
        'ativo',
        'criadoEm',
        'email',
        'id',
        'nome',
      ]);
      vistos.push(usuarios[0]);
    }
    expect(vistos.map((u) => u.id)).toEqual(todos.map((u) => u.id));
    expect(vistos.find((u) => u.id === primeiro.id)?.ativo).toBe(false);
    expect(
      await users.consultarPagina({ page: todos.length + 1, limit: 1 }),
    ).toEqual({ usuarios: [], total: todos.length });
  });

  it('registra e desativa documentos de acervo com vínculo opcional de autoria cadastral', async () => {
    const responsavel = await users.criar({
      nome: 'Acervo',
      email: 'acervo@example.com',
      senhaHash: 'hash-sintetico',
    });
    const servicoId = ids.get('SES01')!;
    const cadastro = {
      titulo: 'Manual',
      tipo: 'manual',
      servicoId,
      modeloEmbedding: 'text-embedding-3-small',
      chaveArquivo: 'acervo/manual.pdf',
      nomeArquivo: 'manual.pdf',
      mimeType: 'application/pdf',
      tamanhoBytes: 1024,
    };
    const inicioVigencia = new Date('2026-12-13T16:00:00Z');
    const fimVigencia = new Date('2026-12-13T08:00:00Z');
    const manual = await documentos.criar({
      ...cadastro,
      cadastradoPorId: responsavel.id,
      inicioVigencia,
      fimVigencia,
    });
    const importado = await documentos.criar({
      ...cadastro,
      titulo: 'Guia importado',
      servicoId: ids.get('SES09')!,
    });
    expect(manual).toMatchObject({
      cadastradoPorId: responsavel.id,
      inicioVigencia: new Date('2026-12-13T00:00:00Z'),
      fimVigencia: new Date('2026-12-13T00:00:00Z'),
    });
    expect(importado).toMatchObject({ cadastradoPorId: null, tags: [] });
    await expect(
      documentos.criar({ ...cadastro, servicoId: randomUUID() }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      documentos.criar({ ...cadastro, cadastradoPorId: randomUUID() }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      documentos.criar({ ...cadastro, tamanhoBytes: 0 }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      documentos.criar({
        ...cadastro,
        inicioVigencia,
        fimVigencia: new Date('2026-12-12T23:59:59Z'),
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(await documentos.listarAtivos(servicoId)).toEqual([manual]);
    expect(await documentos.listarAtivos()).toEqual(
      expect.arrayContaining([manual, importado]),
    );
    await users.desativar(responsavel.id);
    expect(await documentos.desativar(manual.id)).toMatchObject({
      ativo: false,
    });
    expect(await documentos.listarAtivos(servicoId)).toEqual([]);
    expect(await documentos.buscar(manual.id)).toMatchObject({
      cadastradoPorId: responsavel.id,
      ativo: false,
    });
  });

  it('preserva orientação anterior depois de desabilitar ação, vínculo ou serviço', async () => {
    const servicoId = ids.get('SES02')!;
    const entrada = {
      servicoCategoriaId: vinculo('SES02', 'ORIENTACOES'),
      acao: 'ORIENTAR',
      canal: 'PORTAL',
    } as const;
    const anterior = await atendimentos.registrar(entrada);
    expect(anterior.processoId).toBeNull();
    const config = {
      servicoId,
      categoria: 'ORIENTACOES' as const,
      ativo: true,
    };
    await expect(
      catalogo.configurarCategoria({ ...config, acoes: ['ABRIR'] }),
    ).rejects.toMatchObject({ status: 422 });
    await catalogo.configurarCategoria({ ...config, acoes: [] });
    await expect(atendimentos.registrar(entrada)).rejects.toMatchObject({
      status: 409,
    });
    await catalogo.configurarCategoria({
      ...config,
      ativo: false,
      acoes: ['ORIENTAR'],
    });
    await expect(atendimentos.registrar(entrada)).rejects.toMatchObject({
      status: 409,
    });
    const unico = await catalogo.configurarCategoria({
      ...config,
      acoes: ['ORIENTAR', 'ORIENTAR'],
    });
    expect(unico.acoesHabilitadas).toEqual(['ORIENTAR']);
    await catalogo.editar(servicoId, { ativo: false });
    await expect(atendimentos.registrar(entrada)).rejects.toMatchObject({
      status: 409,
    });
    expect(await atendimentos.buscar(anterior.id)).toEqual(anterior);
  });

  it('confere documentos e abre uma única solicitação mesmo com confirmações simultâneas', async () => {
    const conferencia = {
      servicoCategoriaId: vinculo('SES03', 'SOLICITACOES'),
      canal: 'CHATBOT',
      acao: 'CONFERIR',
    } as const;
    expect((await atendimentos.registrar(conferencia)).processoId).toBeNull();
    const entrada = {
      operacaoId: randomUUID(),
      servicoCategoriaId: vinculo('SES01', 'SOLICITACOES'),
      canal: 'PORTAL' as const,
      municipioIbge: '5103403',
    };
    const resultados = await Promise.all([
      processos.abrir(entrada),
      processos.abrir(entrada),
    ]);
    const [abertura, reentrega] = resultados;
    expect(reentrega).toEqual(abertura);
    expect(abertura.protocolo).toMatch(/^MT-[0-9A-Z]{12}$/);
    expect(
      await prisma.atendimento.count({
        where: { processoId: abertura.id, acao: 'ABRIR' },
      }),
    ).toBe(1);
    expect(
      (await processos.buscarPorProtocolo(abertura.protocolo!))?.movimentacoes,
    ).toHaveLength(1);
    await atendimentos.registrar({ ...conferencia, processoId: abertura.id });
    await expect(
      processos.abrir({
        ...entrada,
        operacaoId: randomUUID(),
        servicoCategoriaId: conferencia.servicoCategoriaId,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('mantém a abertura anônima independente do canal e sem acompanhamento', async () => {
    await expect(
      atendimentos.registrar({
        acao: 'ORIENTAR',
        canal: 'ANONIMO',
        servicoCategoriaId: vinculo('SES09', 'ORIENTACOES'),
      }),
    ).rejects.toMatchObject({ status: 422 });
    const entrada = {
      operacaoId: randomUUID(),
      servicoCategoriaId: vinculo('SES09', 'MANIFESTACOES'),
      canal: 'CHATBOT',
      modalidade: 'ANONIMA',
    } as const;
    const abertura = await processos.abrir(entrada);
    expect(abertura.protocolo).toBeNull();
    expect(abertura.id).not.toBe(entrada.operacaoId);
    expect(await processos.abrir(entrada)).toEqual(abertura);
    const eventos = await prisma.atendimento.findMany({
      where: { processoId: abertura.id },
    });
    expect(eventos).toHaveLength(1);
    expect(eventos[0].canal).toBe('ANONIMO');
    await expect(
      atendimentos.registrar({
        servicoCategoriaId: vinculo('SES10', 'MANIFESTACOES'),
        acao: 'ACOMPANHAR',
        canal: 'PORTAL',
        processoId: abertura.id,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('acompanha uma manifestação sigilosa ou indica o canal externo', async () => {
    const abertura = await processos.abrir({
      operacaoId: randomUUID(),
      servicoCategoriaId: vinculo('SES09', 'MANIFESTACOES'),
      canal: 'PORTAL',
      modalidade: 'SIGILOSA',
    });
    expect(abertura.protocolo).toBeTruthy();
    const consulta = {
      servicoCategoriaId: vinculo('SES10', 'MANIFESTACOES'),
      acao: 'ACOMPANHAR',
      canal: 'PORTAL',
    } as const;
    expect(
      (await atendimentos.registrar({ ...consulta, processoId: abertura.id }))
        .desfecho,
    ).toBe('ACOMPANHAMENTO_LOCAL');
    const externo = await atendimentos.registrar(consulta);
    expect(externo.processoId).toBeNull();
    expect(externo.desfecho).toBe('ENCAMINHADO_CANAL_EXTERNO');
  });

  it('controla revisão concorrente, transferência, complemento, encerramento e reabertura', async () => {
    const { id } = await processos.abrir({
      operacaoId: randomUUID(),
      servicoCategoriaId: vinculo('SES01', 'SOLICITACOES'),
      canal: 'PORTAL',
    });
    const base = {
      processoId: id,
      origem: 'SERVIDOR' as const,
      responsavelRef: randomUUID(),
    };
    function mudar(
      revisaoEsperada: number,
      situacaoNova: Situacao,
      motivo?: string,
      pendencias?: readonly NovaPendencia[],
    ) {
      return processos.movimentar({
        ...base,
        revisaoEsperada,
        evento: 'MUDANCA_SITUACAO',
        situacaoNova,
        motivo,
        pendencias,
      });
    }
    await expect(mudar(1, 'ENCERRADO')).rejects.toMatchObject({ status: 422 });
    const concorrentes = await Promise.allSettled([
      mudar(1, 'EM_TRIAGEM'),
      mudar(1, 'EM_TRIAGEM'),
    ]);
    expect(concorrentes.filter((r) => r.status === 'fulfilled')).toHaveLength(
      1,
    );
    expect(concorrentes.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { status: 409 },
    });
    await processos.movimentar({
      ...base,
      revisaoEsperada: 2,
      evento: 'TRANSFERENCIA',
      setorNovo: 'TRIAGEM',
    });
    await expect(mudar(3, 'AGUARDANDO_COMPLEMENTO')).rejects.toMatchObject({
      status: 422,
    });
    await mudar(3, 'AGUARDANDO_COMPLEMENTO', undefined, [
      { tipo: 'DADO_AUSENTE', campo: 'data_solicitacao' },
    ]);
    await mudar(4, 'EM_ANALISE');
    await mudar(5, 'EM_REVISAO');
    await expect(mudar(6, 'ENCERRADO')).rejects.toMatchObject({ status: 422 });
    expect(
      (await mudar(6, 'ENCERRADO', 'Conferência concluída')).encerradoEm,
    ).toBeInstanceOf(Date);
    await expect(mudar(7, 'EM_ANALISE')).rejects.toMatchObject({ status: 422 });
    expect(
      (await mudar(7, 'EM_ANALISE', 'Complementação recebida')).encerradoEm,
    ).toBeNull();
    const historico = (await processos.buscar(id))!.movimentacoes;
    expect(historico.map((m) => m.revisao)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(historico.at(-1)).toMatchObject({
      evento: 'REABERTURA',
      situacaoAnterior: 'ENCERRADO',
      responsavelRef: base.responsavelRef,
    });
  });

  it.each(['RECEBIDO', 'EM_TRIAGEM', 'EM_ANALISE'] as const)(
    'retoma o estado %s registrado antes da falha',
    async (anterior) => {
      const { id } = await abrirSolicitacao();
      const comando = {
        processoId: id,
        origem: 'SISTEMA',
        evento: 'MUDANCA_SITUACAO',
      } as const;
      let revisao = 1;
      if (anterior !== 'RECEBIDO')
        revisao = (
          await processos.movimentar({
            ...comando,
            revisaoEsperada: revisao,
            situacaoNova: 'EM_TRIAGEM',
          })
        ).revisao;
      if (anterior === 'EM_ANALISE')
        revisao = (
          await processos.movimentar({
            ...comando,
            revisaoEsperada: revisao,
            situacaoNova: 'EM_ANALISE',
          })
        ).revisao;
      await expect(
        processos.movimentar({
          ...comando,
          revisaoEsperada: revisao,
          situacaoNova: 'ERRO_PROCESSAMENTO',
          motivo: 'texto livre',
        }),
      ).rejects.toMatchObject({ status: 422 });
      const erro = await processos.movimentar({
        ...comando,
        revisaoEsperada: revisao,
        situacaoNova: 'ERRO_PROCESSAMENTO',
        motivo: 'FALHA_EXTRACAO',
      });
      const transferido = await processos.movimentar({
        processoId: id,
        origem: 'SERVIDOR',
        evento: 'TRANSFERENCIA',
        revisaoEsperada: erro.revisao,
        setorNovo: 'REVISAO',
      });
      const retomar = {
        ...comando,
        revisaoEsperada: transferido.revisao,
        situacaoNova: anterior,
      };
      await expect(
        processos.movimentar({ ...retomar, origem: 'SERVIDOR' }),
      ).rejects.toMatchObject({ status: 422 });
      await expect(
        processos.movimentar({
          ...retomar,
          situacaoNova: anterior === 'EM_ANALISE' ? 'EM_TRIAGEM' : 'EM_ANALISE',
        }),
      ).rejects.toMatchObject({ status: 422 });
      expect(await processos.movimentar(retomar)).toMatchObject({
        situacao: anterior,
      });
    },
  );

  it('reusa, resolve parcialmente e reabre pendências pela exigência correta', async () => {
    const { id } = await abrirSolicitacao();
    const requisitoId = randomUUID();
    const requisitoExterno = randomUUID();
    await dadosAdmin.query(
      'INSERT INTO operacao."RequisitoDocumental" (id, "servicoId", codigo, nome) VALUES ($1,$2,$3,$3),($4,$5,$6,$6)',
      [
        requisitoId,
        ids.get('SES01'),
        'TESTE_DOCUMENTO',
        requisitoExterno,
        ids.get('SES09'),
        'TESTE_OUTRO_SERVICO',
      ],
    );
    const base = {
      processoId: id,
      evento: 'MUDANCA_SITUACAO',
      origem: 'SISTEMA',
    } as const;
    await processos.movimentar({
      ...base,
      revisaoEsperada: 1,
      situacaoNova: 'EM_TRIAGEM',
    });
    const pedir = {
      ...base,
      revisaoEsperada: 2,
      situacaoNova: 'AGUARDANDO_COMPLEMENTO',
    } as const;
    await expect(
      processos.movimentar({
        ...pedir,
        pendencias: [
          { tipo: 'DOCUMENTO_AUSENTE', requisitoId: requisitoExterno },
        ],
      }),
    ).rejects.toMatchObject({ status: 422 });
    const primeira: NovaPendencia = { tipo: 'DOCUMENTO_AUSENTE', requisitoId };
    const segunda: NovaPendencia = {
      tipo: 'DADO_AUSENTE',
      campo: 'data_solicitacao',
    };
    await processos.movimentar({
      ...pedir,
      pendencias: [primeira, primeira, segunda],
    });
    const pendencias = (await processos.buscar(id))!.pendencias;
    const documental = pendencias.find((p) => p.requisitoId === requisitoId)!;
    expect(pendencias).toHaveLength(2);
    const retomar = {
      ...base,
      revisaoEsperada: 3,
      situacaoNova: 'EM_ANALISE',
    } as const;
    await expect(
      processos.movimentar({
        ...retomar,
        pendenciasResolvidasIds: [documental.id, randomUUID()],
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(
      (await processos.buscar(id))?.pendencias.every(
        (p) => p.resolvidaEm === null,
      ),
    ).toBe(true);
    await processos.movimentar({
      ...retomar,
      pendenciasResolvidasIds: [documental.id],
    });
    await processos.movimentar({ ...pedir, revisaoEsperada: 4 });
    expect((await processos.buscar(id))?.pendencias).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          requisitoId,
          revisaoAbertura: 3,
          revisaoResolucao: 4,
          resolvidaEm: expect.any(Date),
        }),
        expect.objectContaining({
          campo: 'data_solicitacao',
          revisaoAbertura: 3,
          resolvidaEm: null,
        }),
      ]),
    );
    await processos.movimentar({ ...retomar, revisaoEsperada: 5 });
    await processos.movimentar({
      ...pedir,
      revisaoEsperada: 6,
      pendencias: [primeira],
    });
    expect(
      (await processos.buscar(id))?.pendencias.filter(
        (p) => p.requisitoId === requisitoId,
      ),
    ).toHaveLength(2);
  });

  it('garante um alvo compatível e uma pendência aberta por alvo sob concorrência no banco', async () => {
    const { id } = await abrirSolicitacao();
    const pool = new Pool({ connectionString: nodeUrl.href, max: 2 });
    const inserir = (campo: string | null) =>
      pool.query(
        'INSERT INTO operacao."PendenciaProcesso" (id, "processoId", tipo, campo, "revisaoAbertura") VALUES ($1, $2, \'DADO_AUSENTE\', $3, 1)',
        [randomUUID(), id, campo],
      );
    try {
      const resultados = await Promise.allSettled([
        inserir('campo_teste'),
        inserir('campo_teste'),
      ]);
      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(
        1,
      );
      expect(resultados.find((r) => r.status === 'rejected')).toMatchObject({
        reason: { code: '23505', constraint: 'pendencia_aberta_unica' },
      });
      await expect(inserir(null)).rejects.toMatchObject({
        code: '23514',
        constraint: 'pendencia_alvo',
      });
    } finally {
      await pool.end();
    }
  });

  it('publica apenas a versão aprovada no ciclo, suspendendo a resposta após reabertura', async () => {
    const { id } = await abrirSolicitacao();
    const mov = {
      processoId: id,
      evento: 'MUDANCA_SITUACAO',
      origem: 'SISTEMA',
    } as const;
    await processos.movimentar({
      ...mov,
      revisaoEsperada: 1,
      situacaoNova: 'EM_TRIAGEM',
    });
    await processos.movimentar({
      ...mov,
      revisaoEsperada: 2,
      situacaoNova: 'EM_ANALISE',
    });
    const [a, b] = await Promise.all([
      processos.criarVersaoResposta({
        processoId: id,
        revisaoEsperada: 3,
        conteudo: 'Minuta A',
      }),
      processos.criarVersaoResposta({
        processoId: id,
        revisaoEsperada: 3,
        conteudo: 'Minuta B',
      }),
    ]);
    expect([a.numero, b.numero].sort((x, y) => x - y)).toEqual([1, 2]);
    const anterior = a.numero === 1 ? a : b;
    const ultima = a.numero === 2 ? a : b;
    await processos.movimentar({
      ...mov,
      revisaoEsperada: 3,
      situacaoNova: 'EM_REVISAO',
    });
    await expect(
      processos.movimentar({
        ...mov,
        revisaoEsperada: 4,
        situacaoNova: 'APROVADO',
      }),
    ).rejects.toMatchObject({ status: 422 });
    const revisao = {
      processoId: id,
      responsavelRef: randomUUID(),
      revisaoEsperada: 4,
    };
    await expect(
      processos.decidirResposta({
        ...revisao,
        versaoId: anterior.id,
        decisao: 'APROVADA',
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      processos.decidirResposta({
        ...revisao,
        versaoId: ultima.id,
        decisao: 'CORRECAO_SOLICITADA',
      }),
    ).rejects.toMatchObject({ status: 422 });
    await processos.decidirResposta({
      ...revisao,
      versaoId: ultima.id,
      decisao: 'CORRECAO_SOLICITADA',
      motivo: 'Revisar a resposta',
    });
    await processos.movimentar({
      ...mov,
      revisaoEsperada: 5,
      situacaoNova: 'EM_ANALISE',
    });
    const resposta = await processos.criarVersaoResposta({
      processoId: id,
      revisaoEsperada: 6,
      conteudo: 'Resposta revisada',
    });
    await processos.movimentar({
      ...mov,
      revisaoEsperada: 6,
      situacaoNova: 'EM_REVISAO',
    });
    await processos.decidirResposta({
      ...revisao,
      revisaoEsperada: 7,
      versaoId: resposta.id,
      decisao: 'APROVADA',
    });
    expect(await processos.buscarRespostaPublicada(id)).toBeNull();
    await expect(
      processos.movimentar({
        ...mov,
        revisaoEsperada: 8,
        situacaoNova: 'RESPONDIDO',
      }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      processos.publicarResposta({
        processoId: id,
        revisaoEsperada: 8,
        versaoId: ultima.id,
      }),
    ).rejects.toMatchObject({ status: 422 });
    await processos.movimentar({
      processoId: id,
      revisaoEsperada: 8,
      evento: 'TRANSFERENCIA',
      setorNovo: 'PUBLICACAO',
      origem: 'SERVIDOR',
    });
    const publicado = await processos.publicarResposta({
      processoId: id,
      revisaoEsperada: 9,
      versaoId: resposta.id,
    });
    expect(publicado.situacao).toBe('RESPONDIDO');
    expect(await processos.buscarRespostaPublicada(id)).toMatchObject({
      id: resposta.id,
      publicadaEm: publicado.encerradoEm,
      revisaoPublicacao: 10,
    });
    await expect(
      processos.movimentar({
        ...mov,
        revisaoEsperada: 10,
        situacaoNova: 'EM_ANALISE',
      }),
    ).rejects.toMatchObject({ status: 422 });
    const reaberto = await processos.movimentar({
      ...mov,
      revisaoEsperada: 10,
      situacaoNova: 'EM_ANALISE',
      origem: 'SERVIDOR',
      responsavelRef: revisao.responsavelRef,
      motivo: 'Novo dado recebido',
    });
    expect(reaberto.encerradoEm).toBeNull();
    const novaResposta = await processos.criarVersaoResposta({
      processoId: id,
      revisaoEsperada: 11,
      conteudo: 'Segunda resposta',
    });
    expect(await processos.buscarRespostaPublicada(id)).toBeNull();
    await processos.movimentar({
      ...mov,
      revisaoEsperada: 11,
      situacaoNova: 'EM_REVISAO',
    });
    await processos.decidirResposta({
      ...revisao,
      revisaoEsperada: 12,
      versaoId: novaResposta.id,
      decisao: 'APROVADA',
    });
    expect(await processos.buscarRespostaPublicada(id)).toBeNull();
    await processos.publicarResposta({
      processoId: id,
      revisaoEsperada: 13,
      versaoId: novaResposta.id,
    });
    expect(await processos.buscarRespostaPublicada(id)).toMatchObject({
      id: novaResposta.id,
    });
    expect(
      (await processos.buscar(id))?.movimentacoes.map((m) => m.situacaoNova),
    ).toEqual([
      'RECEBIDO',
      'EM_TRIAGEM',
      'EM_ANALISE',
      'EM_REVISAO',
      'EM_CORRECAO',
      'EM_ANALISE',
      'EM_REVISAO',
      'APROVADO',
      'APROVADO',
      'RESPONDIDO',
      'EM_ANALISE',
      'EM_REVISAO',
      'APROVADO',
      'RESPONDIDO',
    ]);
  });

  it('conclui manifestação anônima por encerramento administrativo', async () => {
    const { id } = await processos.abrir({
      operacaoId: randomUUID(),
      servicoCategoriaId: vinculo('SES09', 'MANIFESTACOES'),
      canal: 'PORTAL',
      modalidade: 'ANONIMA',
    });
    const base = {
      processoId: id,
      evento: 'MUDANCA_SITUACAO',
      origem: 'SERVIDOR',
      responsavelRef: randomUUID(),
    } as const;
    await processos.movimentar({
      ...base,
      revisaoEsperada: 1,
      situacaoNova: 'EM_TRIAGEM',
    });
    await processos.movimentar({
      ...base,
      revisaoEsperada: 2,
      situacaoNova: 'EM_ANALISE',
    });
    await expect(
      processos.criarVersaoResposta({
        processoId: id,
        revisaoEsperada: 3,
        conteudo: 'Minuta',
      }),
    ).rejects.toMatchObject({ status: 422 });
    await processos.movimentar({
      ...base,
      revisaoEsperada: 3,
      situacaoNova: 'EM_REVISAO',
    });
    const encerrado = await processos.movimentar({
      ...base,
      revisaoEsperada: 4,
      situacaoNova: 'ENCERRADO',
      motivo: 'Triagem administrativa',
    });
    expect(encerrado.encerradoEm).toBeInstanceOf(Date);
    expect(await processos.buscarRespostaPublicada(id)).toBeNull();
  });
  it.each(Object.keys(cenarios) as Cenario[])(
    'persiste cenário %s, idempotência e negativa sem revelar justificativa',
    async (cenario) => {
      const { itens, dados, protocolo, id, autor } = await itemDeTeste(cenario);
      expect(await itens.registrar(dados)).toBe(protocolo);
      await expect(
        itens.registrar({ ...dados, relato: 'Outro conteúdo' }),
      ).rejects.toMatchObject({ status: 409 });
      expect(await itens.consultar(protocolo, randomUUID())).toBeNull();
      expect(await itens.consultar('inexistente', dados.sessaoRef)).toBeNull();
      const antes = await itens.detalhar(id);
      expect(antes.cenario).toBe(cenarios[cenario].rotulo);
      expect(antes.textoResposta).toBe('');
      expect(antes.dicionario).toMatchObject({
        servico_codigo: cenarios[cenario].codigo,
        minuta_resposta: null,
        revisao: null,
        resultado_proposto: null,
      });
      await confirmar(id, autor, 'NAO_VIAVEL');
      await expect(
        itens.decidir(
          id,
          {
            versao: 1,
            decisao: 'APROVADA',
            texto: 'Resposta',
            resultadoTriagem: 'NAO_VIAVEL',
          },
          autor,
        ),
      ).rejects.toMatchObject({ status: 422 });
      expect((await itens.detalhar(id)).versao).toBe(1);
      const decidido = await itens.decidir(
        id,
        {
          versao: 1,
          decisao: 'APROVADA',
          texto: 'Resposta negativa aprovada',
          resultadoTriagem: 'NAO_VIAVEL',
          justificativa: 'Motivo somente interno',
        },
        autor,
      );
      expect(decidido.resultadoTriagem).toBe('NAO_VIAVEL');
      expect(decidido.justificativaTriagem).toBe('Motivo somente interno');
      expect(await itens.consultar(protocolo, dados.sessaoRef)).toStrictEqual({
        protocolo,
        atualizadoEm: expect.any(Date),
        pendencias: [],
        situacao: 'Respondida',
        minuta_resposta: 'Resposta negativa aprovada',
      });
      expect(decidido.dicionario).toMatchObject({
        versao_esquema: 1,
        protocolo,
        categoria: 'solicitacoes',
        situacao: 'RESPONDIDO',
        minuta_resposta: 'Resposta negativa aprovada',
        revisao: {
          decisao: 'APROVADA',
          responsavel: autor,
          versao_aprovada: decidido.dicionario!.versao,
        },
      });
      const alterado = await itens.salvarTexto(
        id,
        decidido.versao,
        'Alteração',
        autor,
      );
      expect(alterado.dicionario).toMatchObject({
        versao: decidido.dicionario!.versao + 1,
        situacao: 'EM_ANALISE',
        revisao: null,
        resultado_proposto: null,
        minuta_resposta: 'Alteração',
      });
      expect(await processos.buscarRespostaPublicada(id)).toBeNull();
      expect(await itens.consultar(protocolo, dados.sessaoRef)).toStrictEqual({
        protocolo,
        atualizadoEm: expect.any(Date),
        pendencias: [],
        situacao: 'Em análise',
        minuta_resposta: null,
      });
      await confirmar(id, autor, 'VIAVEL');
      if (cenario === 'consulta') {
        // SES04: sem o encaminhamento anexado, aprovar como Viável é recusado (F-121).
        await expect(
          itens.decidir(
            id,
            {
              versao: alterado.versao,
              texto: 'Alteração',
              decisao: 'APROVADA',
              resultadoTriagem: 'VIAVEL',
            },
            autor,
          ),
        ).rejects.toMatchObject({ status: 422 });
        await prisma.anexo.create({
          data: {
            sessaoRef: dados.sessaoRef,
            processoId: id,
            origemId: randomUUID(),
            tipo: 'IMAGEM',
            mimeType: 'image/png',
            tamanhoBytes: 1,
            chaveArquivo: randomUUID() + '.png',
          },
        });
      }
      const republicado = await itens.decidir(
        id,
        {
          versao: alterado.versao,
          texto: 'Alteração',
          decisao: 'APROVADA',
          resultadoTriagem: 'VIAVEL',
        },
        autor,
      );
      expect(republicado.dicionario?.versao).toBe(alterado.dicionario!.versao);
      expect(
        (await itens.consultar(protocolo, dados.sessaoRef))?.minuta_resposta,
      ).toBe('Alteração');
      const anterior = await prisma.versaoRespostaProcesso.findUniqueOrThrow({
        where: {
          processoId_numero: {
            processoId: id,
            numero: decidido.dicionario!.versao,
          },
        },
      });
      expect(anterior.dicionario).toEqual(decidido.dicionario);
      const eventos = await prisma.eventoAuditoria.findMany({
        where: { referenciaId: id },
      });
      expect(eventos.map((e) => e.etapa)).toEqual(
        expect.arrayContaining(['RECEPCAO', 'REVISAO_HUMANA']),
      );
      const json = JSON.stringify(eventos);
      for (const privado of [
        dados.relato,
        dados.contatoNome,
        dados.contatoTelefone,
        'Motivo somente interno',
      ])
        expect(json).not.toContain(privado);
    },
  );

  it.each([true, false])(
    'RF10 conversa com PostgreSQL e Redis (web=%s)',
    async (web) => {
      const { itens, id, dados, protocolo, autor } =
        await itemDeTeste('medicamento');
      const conversa = new ConversaService(modulo.get(RedisService), itens);
      const inesperado = async (): Promise<never> => {
        throw new Error('O comando não deve chegar ao provedor');
      };
      const consultar = 'consultar ' + protocolo;
      const enviar = (texto: string, sessao = dados.sessaoRef) =>
        conversa.responder(
          sessao,
          randomUUID(),
          texto,
          inesperado,
          inesperado,
          undefined,
          { web },
        );
      // F-104: a consulta pede o CPF; processo antigo (sem titular) segue só pelo protocolo ("não tenho").
      const consulta = async (sessao = dados.sessaoRef) => {
        expect(await enviar(consultar, sessao)).toContain('CPF do titular');
        return enviar('não tenho', sessao);
      };
      await itens.pedirComplemento(
        id,
        1,
        'Indique o documento faltante',
        autor,
      );
      const aviso = await consulta();
      const comando = aviso.match(/complementar MT-\w+ \d+/)?.[0];
      expect(comando).toBeTruthy();
      expect(await enviar(comando + ' Dado reservado', randomUUID())).toContain(
        'Não encontrei',
      );
      expect(await enviar(comando + ' Dado reservado')).toContain(protocolo);
      const item = await itens.detalhar(id);
      expect(item.estado).toBe('EM_ANALISE');
      const minuta = await itens.salvarTexto(
        id,
        item.versao,
        'PUBLICO-V1',
        autor,
      );
      expect(await consulta()).not.toContain('PUBLICO-V1');
      await confirmar(id, autor, 'VIAVEL');
      const aprovado = await itens.decidir(
        id,
        {
          versao: minuta.versao,
          decisao: 'APROVADA',
          texto: minuta.textoResposta,
          resultadoTriagem: 'VIAVEL',
          justificativa: 'PRIVADO',
        },
        autor,
      );
      const retorno = await consulta();
      expect(retorno).toContain('Último andamento');
      expect(retorno).toContain('PUBLICO-V1');
      expect(retorno).not.toMatch(
        /PRIVADO|Dado reservado|Sinop|Pessoa Fictícia|Relato sintético/,
      );
      expect((await consulta(randomUUID())).includes('PUBLICO-V1')).toBe(web);
      const editado = await itens.salvarTexto(
        id,
        aprovado.versao,
        'PUBLICO-V2',
        autor,
      );
      const suspenso = await consulta();
      expect(suspenso).toContain('Em análise');
      expect(suspenso).not.toContain('PUBLICO');
      await itens.decidir(
        id,
        {
          versao: editado.versao,
          decisao: 'APROVADA',
          texto: editado.textoResposta,
          resultadoTriagem: 'VIAVEL',
        },
        autor,
      );
      expect(await consulta()).toContain('PUBLICO-V2');
    },
  );

  it('RF10 recusa RECEBIDO para RESPONDIDO e oculta rascunho em revisão', async () => {
    const { itens, id, dados, protocolo, autor } = await itemDeTeste();
    const antes = await processos.buscar(id);
    const mudanca = {
      processoId: id,
      origem: 'SISTEMA',
      evento: 'MUDANCA_SITUACAO',
    } as const;
    await expect(
      processos.movimentar({
        ...mudanca,
        revisaoEsperada: 1,
        situacaoNova: 'RESPONDIDO',
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(await processos.buscar(id)).toEqual(antes);
    const salvo = await itens.salvarTexto(id, 1, 'RASCUNHO INTERNO', autor);
    expect(salvo.estado).toBe('EM_ANALISE');
    await processos.movimentar({
      ...mudanca,
      revisaoEsperada: 3,
      situacaoNova: 'EM_REVISAO',
    });
    expect(await itens.consultar(protocolo, dados.sessaoRef)).toStrictEqual({
      protocolo,
      atualizadoEm: expect.any(Date),
      situacao: 'Em análise',
      minuta_resposta: null,
      pendencias: [],
    });
    await expect(
      itens.decidir(
        id,
        {
          versao: salvo.versao,
          texto: salvo.textoResposta,
          decisao: 'APROVADA',
        },
        '',
      ),
    ).rejects.toMatchObject({ status: 422 });
    expect((await processos.buscar(id))?.situacao).toBe('EM_REVISAO');
  });

  it('RF10 impede publicar por outro caminho e não revela denúncia pendente na web', async () => {
    const { itens, id, protocolo, dados } = await itemDeTeste();
    await prisma.conteudoProcesso.update({
      where: { processoId: id },
      data: { tipo: 'Denúncia' },
    });
    expect(await itens.consultar(protocolo, randomUUID(), true)).toBeNull();
    const v = await prisma.versaoRespostaProcesso.findFirstOrThrow({
      where: { processoId: id },
    });
    await expect(
      processos.publicarResposta({
        processoId: id,
        revisaoEsperada: 1,
        versaoId: v.id,
      }),
    ).rejects.toMatchObject({ status: 422 });
    expect(
      (await itens.consultar(protocolo, dados.sessaoRef))?.minuta_resposta,
    ).toBeNull();
    expect((await processos.buscar(id))?.situacao).toBe('RECEBIDO');
  });

  it('RF10 complementa na origem uma vez, mantém o histórico e não publica dados internos', async () => {
    const { itens, protocolo, id, dados, autor } =
      await itemDeTeste('medicamento');
    const pedido = await itens.pedirComplemento(
      id,
      1,
      'Informe o dado faltante',
      autor,
    );
    expect(pedido.estado).toBe('AGUARDANDO_COMPLEMENTO');
    const consulta = await itens.consultar(protocolo, dados.sessaoRef, true);
    expect(consulta?.pendencias[0]).toContain('Informe o dado faltante');
    const revisao = Number(consulta?.pendencias[0].match(/MT-\w+ (\d+)/)?.[1]);
    expect(
      (await itens.consultar(protocolo, randomUUID(), true))?.pendencias,
    ).toEqual([]);
    expect(
      await itens.complementar(protocolo, randomUUID(), revisao, 'Outro'),
    ).toBe(false);
    await expect(
      itens.decidir(
        id,
        {
          versao: pedido.versao,
          decisao: 'APROVADA',
          texto: 'Aviso',
          resultadoTriagem: 'VIAVEL',
        },
        autor,
      ),
    ).rejects.toMatchObject({ status: 422 });
    const responder = () =>
      itens.complementar(protocolo, dados.sessaoRef, revisao, 'Dado privado');
    expect(await Promise.all([responder(), responder()])).toEqual([true, true]);
    const novo = await itens.detalhar(id);
    expect(novo.protocolo).toBe(protocolo);
    expect(novo.estado).toBe('EM_ANALISE');
    expect(novo.versao).toBe(pedido.versao + 1);
    expect(novo.dicionario?.pendencias[0].situacao).toBe('resolvida');
    expect(
      novo.dicionario?.dados_extraidos['complemento_' + revisao]?.valor,
    ).toBe('Dado privado');
    expect(novo.versoes[1].dicionario?.pendencias[0].situacao).toBe('aberta');
    expect(
      novo.historico.filter((m) => m.motivo === 'COMPLEMENTO_RECEBIDO'),
    ).toHaveLength(1);
    expect(
      JSON.stringify(await itens.consultar(protocolo, dados.sessaoRef)),
    ).not.toContain('Dado privado');
    await expect(
      itens.decidir(
        id,
        {
          versao: novo.versao,
          decisao: 'APROVADA',
          texto: dados.relato,
          resultadoTriagem: 'VIAVEL',
        },
        autor,
      ),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('RF10 vincula trechos do serviço e revalida antes da publicação', async () => {
    const { itens, id, autor } = await itemDeTeste('medicamento');
    const servicoId = ids.get('SES01')!;
    const doc = await documentos.criar({
      titulo: 'Referência RF10',
      tipo: 'manual',
      servicoId,
      modeloEmbedding: 'text-embedding-3-small',
      chaveArquivo: 'acervo/rf10.txt',
      nomeArquivo: 'rf10.txt',
      mimeType: 'text/plain',
      tamanhoBytes: 120,
    });
    await dadosAdmin.query(
      `INSERT INTO operacao."TrechoDocumento"
      (id,indice,conteudo,"documentoId","servicoId","modeloEmbedding","embeddingPequeno",titulo,tipo,"nomeArquivo","mimeType",metadados)
      SELECT gen_random_uuid(),0,'Evidência de teste',$1,$2,'text-embedding-3-small',
      ('[' || string_agg('1', ',') || ']')::public.vector,'Referência RF10','manual','rf10.txt','text/plain','{}'::jsonb
      FROM generate_series(1,1536)`,
      [doc.id, servicoId],
    );
    const [fonte] = await itens.fontes(id, 'Evidência');
    expect(fonte.documento_id).toBe(doc.id);
    const r = await itens.salvarTexto(id, 1, 'Resposta pública', autor, [
      fonte.trecho_ref,
    ]);
    expect(r.dicionario?.fontes[0]).toMatchObject({
      titulo: doc.titulo,
      versao: fonte.versao,
      trecho_ref: fonte.trecho_ref,
    });
    await confirmar(id, autor, 'VIAVEL');
    const decidir = () =>
      itens.decidir(
        id,
        {
          versao: r.versao,
          decisao: 'APROVADA',
          texto: r.textoResposta,
          resultadoTriagem: 'VIAVEL',
        },
        autor,
      );
    await dadosAdmin.query(
      'UPDATE operacao."Documento" SET ativo=false WHERE id=$1',
      [doc.id],
    );
    expect(await itens.fontes(id, 'Evidência')).toEqual([]);
    await expect(decidir()).rejects.toMatchObject({ status: 422 });
    await dadosAdmin.query(
      'UPDATE operacao."Documento" SET ativo=true WHERE id=$1',
      [doc.id],
    );
    const aprovado = await decidir();
    expect(aprovado.dicionario?.fontes).toEqual(r.dicionario?.fontes);
    await dadosAdmin.query(
      'UPDATE operacao."Documento" SET titulo=$1 WHERE id=$2',
      ['Outro título', doc.id],
    );
    expect((await itens.detalhar(id)).dicionario?.fontes[0].titulo).toBe(
      doc.titulo,
    );
  });

  it('RF10 monta dicionário de legado sem JSON e preserva decisão', async () => {
    const { itens, id, autor } = await itemDeTeste();
    const aprovado = await itens.decidir(
      id,
      { versao: 1, decisao: 'APROVADA', texto: 'Mensagem pública' },
      autor,
    );
    await dadosAdmin.query(
      'UPDATE operacao."VersaoRespostaProcesso" SET dicionario=NULL WHERE "processoId"=$1',
      [id],
    );
    expect((await itens.detalhar(id)).dicionario?.revisao).toEqual(
      aprovado.dicionario?.revisao,
    );
  });

  it('RF10 mantém a primeira versão e protege os dados da revisão reprovada', async () => {
    const { itens, protocolo, dados, id, autor } = await itemDeTeste();
    const inicial = await itens.detalhar(id);
    expect(inicial.dicionario).toMatchObject({
      protocolo,
      versao: 1,
      versao_esquema: 1,
      situacao: 'RECEBIDO',
      resultado_proposto: null,
      minuta_resposta: null,
      revisao: null,
      dados_extraidos: {
        municipio: {
          valor: dados.municipio,
          origem: 'ConteudoProcesso.municipio',
        },
      },
    });
    expect(await itens.registrar(dados)).toBe(protocolo);
    expect(
      await prisma.versaoRespostaProcesso.count({ where: { processoId: id } }),
    ).toBe(1);
    const reprovado = await itens.decidir(
      id,
      {
        versao: inicial.versao,
        decisao: 'REPROVADA',
        justificativa: 'Interna',
        texto: 'Não divulgar',
      },
      autor,
    );
    expect(reprovado.dicionario?.revisao).toMatchObject({
      decisao: 'REPROVADA',
      responsavel: autor,
      versao_aprovada: null,
    });
    expect(await itens.consultar(protocolo, dados.sessaoRef)).toStrictEqual({
      protocolo,
      atualizadoEm: expect.any(Date),
      pendencias: [],
      situacao: 'Em análise',
      minuta_resposta: null,
    });
  });

  it.each(['protocolo', 'categoria'])(
    'RF10 bloqueia dicionário inválido (%s) e preserva a falha auditada',
    async (campo) => {
      const { itens, protocolo, dados, id, autor } = await itemDeTeste();
      const original = (await itens.detalhar(id)).dicionario!;
      const invalido = {
        ...original,
        [campo]: campo === 'categoria' ? 'fora_da_lista' : undefined,
      };
      await prisma.versaoRespostaProcesso.update({
        where: { processoId_numero: { processoId: id, numero: 1 } },
        data: { dicionario: invalido },
      });
      await expect(
        itens.decidir(
          id,
          {
            versao: 1,
            decisao: 'APROVADA',
            texto: 'Não liberar',
          },
          autor,
        ),
      ).rejects.toThrow('DICIONARIO_INVALIDO');
      expect((await processos.buscar(id))?.situacao).toBe('ERRO_PROCESSAMENTO');
      expect(
        await prisma.eventoAuditoria.count({
          where: { referenciaId: id, codigoErro: 'DICIONARIO_INVALIDO' },
        }),
      ).toBe(1);
      expect(
        (await itens.consultar(protocolo, dados.sessaoRef))?.minuta_resposta,
      ).toBeNull();
    },
  );

  it('RF10 não entrega um texto divergente do dicionário aprovado', async () => {
    const { itens, id, autor, protocolo, dados } = await itemDeTeste();
    const aprovado = await itens.decidir(
      id,
      { versao: 1, decisao: 'APROVADA', texto: 'Original' },
      autor,
    );
    await prisma.versaoRespostaProcesso.update({
      where: {
        processoId_numero: {
          processoId: id,
          numero: aprovado.dicionario!.versao,
        },
      },
      data: {
        dicionario: { ...aprovado.dicionario!, minuta_resposta: 'Divergente' },
      },
    });
    expect(
      (await itens.consultar(protocolo, dados.sessaoRef))?.minuta_resposta,
    ).toBeNull();
    await expect(
      itens.salvarTexto(id, aprovado.versao, 'Outra minuta', autor),
    ).rejects.toThrow('DICIONARIO_INVALIDO');
    expect((await processos.buscar(id))?.situacao).toBe('ERRO_PROCESSAMENTO');
  });

  it('serializa revisões concorrentes e retira publicação ao editar manifestação', async () => {
    const { itens, dados, protocolo, id, autor } = await itemDeTeste();
    const resultados = await Promise.allSettled([
      itens.decidir(
        id,
        { versao: 1, decisao: 'APROVADA', texto: 'Resposta A' },
        autor,
      ),
      itens.decidir(
        id,
        { versao: 1, decisao: 'APROVADA', texto: 'Resposta B' },
        autor,
      ),
    ]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { status: 409 },
    });
    const publicado = await itens.consultar(protocolo, dados.sessaoRef);
    expect(publicado?.minuta_resposta).toMatch(/^Resposta [AB]$/);
    const editado = await itens.salvarTexto(
      id,
      2,
      'Nova minuta interna',
      autor,
    );
    expect(editado.situacao).toBe('Aguardando análise');
    expect(await itens.consultar(protocolo, dados.sessaoRef)).toStrictEqual({
      protocolo,
      atualizadoEm: expect.any(Date),
      pendencias: [],
      situacao: 'Em análise',
      minuta_resposta: null,
    });
    const novamente = await itens.decidir(
      id,
      { versao: 3, decisao: 'APROVADA', texto: 'Nova resposta aprovada' },
      autor,
    );
    expect(novamente.decisoes).toHaveLength(2);
    expect(
      (await itens.consultar(protocolo, dados.sessaoRef))?.minuta_resposta,
    ).toBe('Nova resposta aprovada');
  });

  it('reverte decisão real se a persistência da auditoria falhar', async () => {
    const { itens, id, autor } = await itemDeTeste();
    await dadosAdmin.query(
      `CREATE FUNCTION operacao.rejeitar_evento_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."referenciaId" = '${id}'::uuid THEN RAISE EXCEPTION 'falha auditada de teste'; END IF; RETURN NEW; END $$; CREATE TRIGGER rejeitar_evento_teste BEFORE INSERT ON operacao."EventoAuditoria" FOR EACH ROW EXECUTE FUNCTION operacao.rejeitar_evento_teste()`,
    );
    try {
      await expect(
        itens.decidir(
          id,
          { versao: 1, decisao: 'APROVADA', texto: 'Não deve publicar' },
          autor,
        ),
      ).rejects.toBeDefined();
      const atual = await itens.detalhar(id);
      expect(atual.versao).toBe(1);
      expect(atual.decisoes).toHaveLength(0);
      expect(atual.situacao).toBe('Aguardando análise');
    } finally {
      await dadosAdmin.query(
        'DROP TRIGGER rejeitar_evento_teste ON operacao."EventoAuditoria"; DROP FUNCTION operacao.rejeitar_evento_teste()',
      );
    }
  });

  it('migra legado sem perda e recusa resultados conflitantes', async () => {
    const { id } = await itemDeTeste('consulta');
    const sql = readFileSync(
      'prisma/migrations/20261218000000_contrato_triagem/migration.sql',
      'utf8',
    );
    await dadosAdmin.query(
      'UPDATE operacao."ConteudoProcesso" SET veredito = $1 WHERE "processoId" = $2',
      ['NAO_VIAVEL', id],
    );
    await dadosAdmin.query(sql);
    expect(
      (
        await prisma.conteudoProcesso.findUniqueOrThrow({
          where: { processoId: id },
        })
      ).resultadoTriagem,
    ).toBe('NAO_VIAVEL');
    await dadosAdmin.query(sql);
    await dadosAdmin.query(
      'UPDATE operacao."ConteudoProcesso" SET veredito = $1 WHERE "processoId" = $2',
      ['VIAVEL', id],
    );
    await expect(dadosAdmin.query(sql)).rejects.toThrow(
      'Conflito no resultado',
    );
    await dadosAdmin.query('ROLLBACK');
    await dadosAdmin.query(
      'UPDATE operacao."ConteudoProcesso" SET veredito = $1 WHERE "processoId" = $2',
      ['NAO_VIAVEL', id],
    );
  });

  it('persiste ferramentas/fontes idempotentes e bloqueia alteração dos eventos', async () => {
    const auditoria = modulo.get(AuditoriaService);
    const evento = {
      chave: randomUUID(),
      referenciaId: randomUUID(),
      referenciaTipo: 'SOLICITACAO' as const,
      etapa: 'CONSULTA_ACERVO' as const,
      executorTipo: 'AGENTE' as const,
      resultado: 'CONCLUIDA' as const,
      ferramenta: 'BUSCAR_TRECHOS',
      duracaoMs: 15,
      fontes: [{ documentoId: randomUUID(), versao: 'V1' }],
      modelo: { nome: 'LOCAL', instrucoes: 'TRIAGEM', versao: 1 },
    };
    await auditoria.receber(evento);
    await auditoria.receber(evento);
    expect(
      await prisma.eventoAuditoria.count({ where: { chave: evento.chave } }),
    ).toBe(1);
    const permissoes =
      await prisma.$queryRaw`SELECT has_table_privilege(current_user, 'operacao."EventoAuditoria"', 'SELECT') AS leitura, has_table_privilege(current_user, 'operacao."EventoAuditoria"', 'UPDATE') AS alteracao, has_table_privilege(current_user, 'operacao."EventoAuditoria"', 'DELETE') AS exclusao`;
    expect(permissoes).toEqual([
      { leitura: true, alteracao: false, exclusao: false },
    ]);
    await expect(
      auditoria.receber({ ...evento, duracaoMs: 99 }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      prisma.$executeRaw`UPDATE operacao."EventoAuditoria" SET resultado = 'FALHOU' WHERE chave = ${evento.chave}`,
    ).rejects.toBeDefined();
    await expect(
      prisma.$executeRaw`DELETE FROM operacao."EventoAuditoria" WHERE chave = ${evento.chave}`,
    ).rejects.toBeDefined();
  });

  it('revisa relatório independentemente, corrige e publica somente a versão aprovada', async () => {
    const relatorios = modulo.get(RelatorioService);
    const pacote = {
      periodo: { inicio: '2026-11-01', fim: '2026-11-30' },
      filtros: { categoria: null },
      versaoDados: {
        extraidoEm: '2026-12-01T00:00:00Z',
        ultimoEventoEm: '2026-11-30T00:00:00Z',
      },
      indicadores: [],
      fontes: [],
      limitacoes: ['Sintético'],
      texto: 'Minuta inicial',
    };
    const chave = randomUUID();
    const recebido = await relatorios.receber(chave, pacote);
    await expect(relatorios.publicada(recebido.id)).rejects.toMatchObject({
      status: 422,
    });
    await relatorios.decidir(
      recebido.id,
      { versao: 1, decisao: 'CORRECAO', justificativa: 'Revisar' },
      randomUUID(),
    );
    const revisado = await relatorios.receber(randomUUID(), {
      ...pacote,
      texto: 'Minuta corrigida',
      relatorioId: recebido.id,
      versaoEsperada: 1,
    });
    expect(revisado.versaoAtual).toBe(2);
    await relatorios.decidir(
      recebido.id,
      { versao: 2, decisao: 'APROVADO' },
      randomUUID(),
    );
    expect(await relatorios.publicada(recebido.id)).toMatchObject({
      versao: 2,
      texto: 'Minuta corrigida',
    });
    expect((await relatorios.receber(chave, pacote)).id).toBe(recebido.id);
    await expect(
      relatorios.receber(chave, { ...pacote, texto: 'Outro texto' }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
