import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { Client } from 'pg';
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

const nomeBanco = 'kev01_' + randomBytes(8).toString('hex');
const papel = nomeBanco + '_api';
const senha = randomBytes(24).toString('hex');
let admin: Client;
let bancoCriado = false;
let papelCriado = false;
let modulo: TestingModule;
let catalogo: CatalogoRepository;
let atendimentos: AtendimentoRepository;
let processos: ProcessoRepository;
let prisma: PrismaService;
const vinculos = new Map<string, string>();
const ids = new Map<string, string>();

function vinculo(codigo: string, categoria: CodigoCategoria) {
  const id = vinculos.get(codigo + categoria);
  if (!id) throw new Error('Vínculo ausente na fixture.');
  return id;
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
    if (!base)
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL de uma instância PostgreSQL descartável.',
      );
    admin = new Client({ connectionString: base });
    await admin.connect();
    await admin.query('CREATE DATABASE ' + nomeBanco);
    bancoCriado = true;
    await admin.query(`CREATE ROLE ${papel} LOGIN PASSWORD '${senha}'`);
    papelCriado = true;

    const url = new URL(base);
    url.pathname = '/' + nomeBanco;
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'db', 'push'],
      {
        env: { ...process.env, DATABASE_URL: url.href },
        stdio: 'inherit',
      },
    );
    const dono = new Client({ connectionString: url.href });
    await dono.connect();
    try {
      await dono.query('GRANT USAGE ON SCHEMA operacao TO ' + papel);
      await dono.query(
        'GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA operacao TO ' +
          papel,
      );
    } finally {
      await dono.end();
    }
    url.username = papel;
    url.password = senha;
    process.env.DATABASE_URL = url.href;
    process.env.REDIS_URL = 'redis://localhost';
    modulo = await Test.createTestingModule({
      imports: [
        PrismaModule,
        CatalogoModule,
        AtendimentoModule,
        ProcessoModule,
      ],
    }).compile();
    await modulo.init();
    catalogo = modulo.get(CatalogoRepository);
    atendimentos = modulo.get(AtendimentoRepository);
    processos = modulo.get(ProcessoRepository);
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
        if (bancoCriado)
          await admin.query('DROP DATABASE ' + nomeBanco + ' WITH (FORCE)');
        if (papelCriado) await admin.query('DROP ROLE ' + papel);
      } finally {
        await admin?.end();
      }
    }
  });

  it('materializa seis tabelas e fornece opções ativas ao frontend', async () => {
    const tabelas = await prisma.$queryRaw<
      { nome: string }[]
    >`SELECT table_name AS nome FROM information_schema.tables WHERE table_schema = 'operacao' ORDER BY table_name`;
    expect(tabelas.map((t) => t.nome)).toEqual(
      [
        'Atendimento',
        'Categoria',
        'MovimentacaoProcesso',
        'Processo',
        'Servico',
        'ServicoCategoria',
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
    ) {
      return processos.movimentar({
        ...base,
        revisaoEsperada,
        evento: 'MUDANCA_SITUACAO',
        situacaoNova,
        motivo,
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
    await mudar(3, 'AGUARDANDO_COMPLEMENTO');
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
});
