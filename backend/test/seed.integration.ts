import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { compare, getRounds } from 'bcrypt';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Situacao,
  type Atendimento,
  type MovimentacaoProcesso,
  type PendenciaProcesso,
  type Processo,
  type VersaoRespostaProcesso,
} from '../src/generated/prisma/client.js';

const tabelas = [
  'Atendimento',
  'Categoria',
  'Documento',
  'MovimentacaoProcesso',
  'PendenciaProcesso',
  'Processo',
  'RequisitoDocumental',
  'Servico',
  'ServicoCategoria',
  'User',
  'VersaoRespostaProcesso',
];
const bancos: string[] = [];
const conexoes: Client[] = [];
const executar = promisify(execFile);
let admin: Client;
let primeiro: { url: URL; db: Client };
let segundo: { url: URL; db: Client };

function comandoPrisma(url: URL, ...comando: string[]) {
  return {
    args: ['node_modules/prisma/build/index.js', ...comando],
    options: {
      env: { ...process.env, DATABASE_URL: url.href },
      encoding: 'utf8' as const,
    },
  };
}

async function bancoLimpo(base: URL) {
  const nome = 'kev02_' + randomBytes(8).toString('hex');
  await admin.query(`CREATE DATABASE ${nome} OWNER ficdev_app_owner`);
  bancos.push(nome);
  const url = new URL(base);
  url.pathname = '/' + nome;
  url.searchParams.set('schema', 'public');

  const migrate = comandoPrisma(url, 'migrate', 'deploy');
  expect(
    execFileSync(process.execPath, migrate.args, migrate.options),
  ).toContain('Applying migration');
  expect(
    execFileSync(process.execPath, migrate.args, migrate.options),
  ).toContain('No pending migrations to apply');
  const db = new Client({ connectionString: url.href });
  await db.connect();
  conexoes.push(db);
  return { url, db };
}

async function seed(url: URL, ambiente: Record<string, string> = {}) {
  const comando = comandoPrisma(url, 'db', 'seed');
  Object.assign(comando.options.env, ambiente);
  const { stdout } = await executar(
    process.execPath,
    comando.args,
    comando.options,
  );
  expect(stdout).toContain('Seed KEV-02 concluído.');
}

async function instantaneo(db: Client) {
  const dados = [];
  for (const tabela of tabelas) {
    const { rows } = await db.query(
      `SELECT to_jsonb(linha) AS registro FROM operacao."${tabela}" linha ORDER BY to_jsonb(linha)::text`,
    );
    dados.push([tabela, rows]);
  }
  return dados;
}

describe('Seed de demonstração do KEV-02', () => {
  beforeAll(async () => {
    const base = process.env.TEST_POSTGRES_ADMIN_URL;
    if (!base)
      throw new Error(
        'Informe TEST_POSTGRES_ADMIN_URL do PostgreSQL descartável com pgvector.',
      );
    admin = new Client({ connectionString: base });
    await admin.connect();
    primeiro = await bancoLimpo(new URL(base));
    segundo = await bancoLimpo(new URL(base));
    await seed(primeiro.url);
    await seed(segundo.url);
  }, 120_000);

  afterAll(async () => {
    try {
      await Promise.all(conexoes.map((db) => db.end()));
      for (const banco of bancos) {
        await admin.query(`DROP DATABASE ${banco} WITH (FORCE)`);
      }
    } finally {
      await admin?.end();
    }
  });

  it('reproduz todos os registros em uma base nova e após duas reexecuções concorrentes', async () => {
    const dados = await instantaneo(primeiro.db);
    expect(await instantaneo(segundo.db)).toEqual(dados);
    await Promise.all([seed(primeiro.url), seed(primeiro.url)]);
    expect(await instantaneo(primeiro.db)).toEqual(dados);
  }, 60_000);

  it('cria um gestor de demonstração ativo com hash bcrypt de custo 10', async () => {
    const { rows } = await primeiro.db.query<{
      ativo: boolean;
      senhaHash: string;
    }>('SELECT ativo, "senhaHash" FROM operacao."User" WHERE email = $1', [
      'ana@ses.mt.gov.br',
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].ativo).toBe(true);
    expect(getRounds(rows[0].senhaHash)).toBe(10);
    expect(await compare('senha-local', rows[0].senhaHash)).toBe(true);
  });

  it('com SEED_EXIGIR_GESTOR_SENHA=1 falha sem senha e sem gestor, sem criar a conta de demonstração', async () => {
    const banco = await bancoLimpo(
      new URL(process.env.TEST_POSTGRES_ADMIN_URL!),
    );
    const modoMaster = { SEED_EXIGIR_GESTOR_SENHA: '1' };
    await expect(seed(banco.url, modoMaster)).rejects.toThrow(/GESTOR_SENHA/);
    const contar = () =>
      banco.db.query('SELECT count(*)::int AS n FROM operacao."User"');
    expect((await contar()).rows[0].n).toBe(0);

    await seed(banco.url, {
      ...modoMaster,
      GESTOR_EMAIL: 'gestor.gp@example.invalid',
      GESTOR_NOME: 'Gestor GP',
      GESTOR_SENHA: 'senha-forte-de-teste-123',
    });
    const { rows } = await banco.db.query<{ email: string }>(
      'SELECT email FROM operacao."User" WHERE ativo',
    );
    expect(rows.map((r) => r.email)).toEqual(['gestor.gp@example.invalid']);

    // Banco reaproveitado: gestor existente, sem senha, é no-op seguro.
    await seed(banco.url, modoMaster);
    expect(
      (
        await banco.db.query('SELECT 1 FROM operacao."User" WHERE email = $1', [
          'ana@ses.mt.gov.br',
        ])
      ).rowCount,
    ).toBe(0);
  }, 60_000);

  it('modo estrito num banco da develop: cria o gestor próprio sem alterar o existente nem sobrescrever senha', async () => {
    const banco = await bancoLimpo(
      new URL(process.env.TEST_POSTGRES_ADMIN_URL!),
    );
    await seed(banco.url); // develop: conta de demonstração
    const hashDemo = async () =>
      (
        await banco.db.query<{ senhaHash: string }>(
          'SELECT "senhaHash" FROM operacao."User" WHERE email = $1',
          ['ana@ses.mt.gov.br'],
        )
      ).rows[0].senhaHash;
    const antes = await hashDemo();
    const master = (senha: string) => ({
      SEED_EXIGIR_GESTOR_SENHA: '1',
      GESTOR_EMAIL: 'gestor.master@example.invalid',
      GESTOR_NOME: 'Gestor Master',
      GESTOR_SENHA: senha,
    });
    await seed(banco.url, master('senha-master-numero-um'));
    const lerMaster = async () =>
      (
        await banco.db.query<{ senhaHash: string; ativo: boolean }>(
          'SELECT "senhaHash", ativo FROM operacao."User" WHERE email = $1',
          ['gestor.master@example.invalid'],
        )
      ).rows;
    const [criado] = await lerMaster();
    expect(criado.ativo).toBe(true);
    expect(await compare('senha-master-numero-um', criado.senhaHash)).toBe(true);
    expect(await hashDemo()).toBe(antes);

    // Segunda execução com outra senha: nunca sobrescreve.
    await seed(banco.url, master('senha-master-numero-dois'));
    const [depois] = await lerMaster();
    expect(depois.senhaHash).toBe(criado.senhaHash);
  }, 60_000);

  it('cobre as oito semanas, os recursos do catálogo e todas as situações', async () => {
    const { rows } = await primeiro.db.query(`
      SELECT
        (SELECT count(*)::int FROM operacao."Categoria") AS categorias,
        (SELECT count(*)::int FROM operacao."Servico") AS servicos,
        (SELECT count(*)::int FROM operacao."ServicoCategoria") AS vinculos,
        (SELECT count(*)::int FROM operacao."Atendimento") AS atendimentos,
        (SELECT count(*)::int FROM operacao."User" WHERE NOT ativo AND email LIKE '%@example.invalid') AS operadores_inativos,
        (SELECT count(*)::int FROM operacao."Documento") AS documentos,
        (SELECT count(*)::int FROM operacao."RequisitoDocumental") AS requisitos,
        count(*)::int AS processos,
        count(DISTINCT date_trunc('week', "abertoEm" AT TIME ZONE 'America/Cuiaba'))::int AS semanas,
        count(DISTINCT "municipioIbge")::int AS municipios,
        count(DISTINCT modalidade)::int AS modalidades,
        count(DISTINCT situacao)::int AS situacoes
      FROM operacao."Processo"
    `);
    expect(rows[0]).toEqual({
      categorias: 3,
      servicos: 10,
      vinculos: 16,
      atendimentos: 48,
      operadores_inativos: 2,
      documentos: 0,
      requisitos: 0,
      processos: 24,
      semanas: 8,
      municipios: 3,
      modalidades: 3,
      situacoes: Object.keys(Situacao).length,
    });
    const { rows: independentes } = await primeiro.db.query(`
      SELECT desfecho, count(*)::int AS total FROM operacao."Atendimento"
      WHERE "processoId" IS NULL GROUP BY desfecho
    `);
    expect(independentes).toEqual(
      expect.arrayContaining([
        { desfecho: 'ORIENTADO', total: 8 },
        { desfecho: 'DOCUMENTOS_CONFERIDOS', total: 8 },
        { desfecho: 'ENCAMINHADO_CANAL_EXTERNO', total: 8 },
      ]),
    );
  });

  it('mantém histórico, anonimato, complementação e publicação coerentes', async () => {
    const { db } = primeiro;
    const { rows: processos } = await db.query<Processo>(
      'SELECT * FROM operacao."Processo"',
    );
    const { rows: movimentos } = await db.query<MovimentacaoProcesso>(
      'SELECT * FROM operacao."MovimentacaoProcesso" ORDER BY revisao',
    );
    const { rows: atendimentos } = await db.query<Atendimento>(
      'SELECT * FROM operacao."Atendimento" WHERE "processoId" IS NOT NULL',
    );
    const { rows: versoes } = await db.query<VersaoRespostaProcesso>(
      'SELECT * FROM operacao."VersaoRespostaProcesso"',
    );
    const { rows: pendencias } = await db.query<PendenciaProcesso>(
      'SELECT * FROM operacao."PendenciaProcesso"',
    );

    expect(movimentos.filter((m) => m.evento === 'TRANSFERENCIA')).toHaveLength(
      2,
    );
    expect(movimentos.filter((m) => m.evento === 'REABERTURA')).toHaveLength(2);
    expect(pendencias.filter((p) => !p.resolvidaEm)).toHaveLength(2);
    expect(pendencias.filter((p) => p.resolvidaEm)).toHaveLength(1);
    expect(versoes.filter((v) => v.publicadaEm)).toHaveLength(6);

    for (const processo of processos) {
      const historico = movimentos.filter((m) => m.processoId === processo.id);
      const abertura = atendimentos.filter((a) => a.processoId === processo.id);
      expect(abertura).toEqual([
        expect.objectContaining({
          acao: 'ABRIR',
          desfecho: 'PROCESSO_ABERTO',
          registradoEm: processo.abertoEm,
        }),
      ]);
      expect(historico[0]).toMatchObject({
        evento: 'ABERTURA',
        situacaoNova: 'RECEBIDO',
        registradaEm: processo.abertoEm,
      });
      expect(historico.at(-1)).toMatchObject({
        revisao: processo.revisao,
        situacaoNova: processo.situacao,
        setorNovo: processo.setorAtual,
      });
      const concluido = ['ENCERRADO', 'RESPONDIDO'].includes(processo.situacao);
      expect(processo.encerradoEm).toEqual(
        concluido ? historico.at(-1)?.registradaEm : null,
      );
      for (const [indice, movimento] of historico.entries()) {
        expect(movimento.revisao).toBe(indice + 1);
        if (indice === 0) continue;
        const anterior = historico[indice - 1];
        expect(movimento.situacaoAnterior).toBe(anterior.situacaoNova);
        expect(movimento.setorAnterior).toBe(anterior.setorNovo);
        expect(movimento.registradaEm.getTime()).toBeGreaterThan(
          anterior.registradaEm.getTime(),
        );
      }

      const respostas = versoes.filter((v) => v.processoId === processo.id);
      if (processo.modalidade === 'ANONIMA') {
        expect(processo).toMatchObject({
          protocolo: null,
          municipioIbge: null,
        });
        expect(abertura[0].canal).toBe('ANONIMO');
        expect(respostas).toHaveLength(0);
      }
      for (const resposta of respostas.filter((v) => v.publicadaEm)) {
        expect(resposta.decisao).toBe('APROVADA');
        expect(
          historico.find((m) => m.revisao === resposta.revisaoDecisao),
        ).toMatchObject({
          situacaoNova: 'APROVADO',
          registradaEm: resposta.decididaEm,
        });
        expect(
          historico.find((m) => m.revisao === resposta.revisaoPublicacao),
        ).toMatchObject({
          situacaoNova: 'RESPONDIDO',
          registradaEm: resposta.publicadaEm,
        });
      }
      for (const pendencia of pendencias.filter(
        (p) => p.processoId === processo.id,
      )) {
        expect(pendencia).toMatchObject({
          tipo: 'DADO_AUSENTE',
          requisitoId: null,
        });
        expect(
          historico.find((m) => m.revisao === pendencia.revisaoAbertura),
        ).toMatchObject({
          situacaoNova: 'AGUARDANDO_COMPLEMENTO',
          registradaEm: pendencia.abertaEm,
        });
        if (pendencia.resolvidaEm) {
          expect(
            historico.find((m) => m.revisao === pendencia.revisaoResolucao),
          ).toMatchObject({
            situacaoNova: 'EM_ANALISE',
            registradaEm: pendencia.resolvidaEm,
          });
        }
      }
    }
  });

  it('concilia os indicadores analíticos com os registros da demonstração', async () => {
    const { db } = primeiro;
    const { rows } = await db.query(`
      SELECT
        (SELECT sum(total_atendimentos)::int FROM analitico.vw_atendimentos_semanais
         WHERE semana >= '2026-10-19' AND semana < '2026-12-14') AS atendimentos,
        (SELECT sum(total_eventos)::int FROM analitico.vw_fluxo_processos_semanal
         WHERE evento = 'ABERTURA' AND categoria = 'SOLICITACOES') AS solicitacoes,
        (SELECT sum(total_eventos)::int FROM analitico.vw_fluxo_processos_semanal
         WHERE evento = 'ABERTURA' AND categoria = 'MANIFESTACOES') AS manifestacoes,
        (SELECT sum(total_eventos)::int FROM analitico.vw_fluxo_processos_semanal
         WHERE evento IN ('RESPONDIDO', 'ENCERRADO')) AS conclusoes,
        (SELECT sum(total_eventos)::int FROM analitico.vw_fluxo_processos_semanal
         WHERE evento = 'REABERTURA') AS reaberturas,
        (SELECT sum(total_processos)::int FROM analitico.vw_processos_situacao_atual) AS processos,
        (SELECT sum(total_processos)::int FROM analitico.vw_processos_municipio_mensal
         WHERE municipio_ibge IS NULL) AS municipios_ausentes,
        (SELECT sum(pendencias_abertas)::int FROM analitico.vw_pendencias_semanais) AS pendencias_abertas,
        (SELECT sum(total_decisoes)::int FROM analitico.vw_revisoes_semanais) AS decisoes,
        (SELECT count(*)::int FROM operacao."VersaoRespostaProcesso"
         WHERE "decididaEm" IS NOT NULL) AS versoes_decididas,
        (SELECT sum(total_falhas)::int FROM analitico.vw_falhas_processamento_semanais) AS falhas,
        (SELECT count(*)::int FROM pg_views
         WHERE schemaname = 'analitico' AND viewowner = 'ficdev_app_owner') AS views
    `);
    expect(rows[0]).toEqual({
      atendimentos: 48,
      solicitacoes: 16,
      manifestacoes: 8,
      conclusoes: 11,
      reaberturas: 2,
      processos: 24,
      municipios_ausentes: 5,
      pendencias_abertas: 2,
      decisoes: rows[0].versoes_decididas,
      versoes_decididas: expect.any(Number),
      falhas: 2,
      views: 8,
    });

    const falhas = await db.query(`
      SELECT codigo_falha, sum(total_falhas)::int AS total
      FROM analitico.vw_falhas_processamento_semanais GROUP BY 1 ORDER BY 1
    `);
    expect(falhas.rows).toEqual([
      { codigo_falha: 'FALHA_EXTRACAO', total: 1 },
      { codigo_falha: 'LIMITE_TENTATIVAS', total: 1 },
    ]);
  });

  it('reconta passagens por setor após transferência e reabertura', async () => {
    const { db } = primeiro;
    await db.query('BEGIN');
    try {
      await db.query(`
        INSERT INTO operacao."Processo" (id, "operacaoAberturaId", "servicoCategoriaId", "abertoEm")
        SELECT '11481871-f9ca-8b41-86c5-3ac0da32c001', '11481871-f9ca-8b41-86c5-3ac0da32c002',
               sc.id, '2026-12-14 03:00+00'
        FROM operacao."ServicoCategoria" sc
        JOIN operacao."Servico" s ON s.id = sc."servicoId"
        WHERE s.codigo = 'SES01' AND sc."categoriaCodigo" = 'SOLICITACOES';

        INSERT INTO operacao."MovimentacaoProcesso" (
          id, "processoId", revisao, evento, "situacaoNova", "setorNovo", origem, "registradaEm"
        )
        SELECT gen_random_uuid(), '11481871-f9ca-8b41-86c5-3ac0da32c001', revisao,
               evento::operacao."Evento", situacao::operacao."Situacao", setor, 'SISTEMA', momento::timestamptz
        FROM (VALUES
          (1, 'ABERTURA', 'RECEBIDO', NULL, '2026-12-14 03:00+00'),
          (2, 'TRANSFERENCIA', 'RECEBIDO', 'ANALISE_CEAF', '2026-12-14 05:00+00'),
          (3, 'MUDANCA_SITUACAO', 'EM_TRIAGEM', 'ANALISE_CEAF', '2026-12-14 06:00+00'),
          (4, 'TRANSFERENCIA', 'EM_TRIAGEM', 'SETOR_FICTICIO', '2026-12-14 08:00+00'),
          (5, 'MUDANCA_SITUACAO', 'ENCERRADO', 'SETOR_FICTICIO', '2026-12-14 12:00+00'),
          (6, 'REABERTURA', 'EM_ANALISE', 'SETOR_FICTICIO', '2026-12-15 08:00+00'),
          (7, 'MUDANCA_SITUACAO', 'ENCERRADO', 'SETOR_FICTICIO', '2026-12-15 10:00+00'),
          (8, 'REABERTURA', 'EM_ANALISE', 'SETOR_FICTICIO', '2026-12-15 11:00+00')
        ) AS m(revisao, evento, situacao, setor, momento);
      `);
      const { rows } = await db.query(`
        SELECT setor, passagens_concluidas::int AS passagens, segundos_totais::int AS segundos
        FROM analitico.vw_permanencia_setor_semanal
        WHERE semana_saida = '2026-12-14' ORDER BY setor
      `);
      expect(rows).toEqual([
        { setor: 'ANALISE_CEAF', passagens: 1, segundos: 10800 },
        { setor: 'OUTROS_SETORES', passagens: 2, segundos: 21600 },
      ]);
      const abertura = await db.query(`
        SELECT total_eventos::int AS total FROM analitico.vw_fluxo_processos_semanal
        WHERE semana = '2026-12-07' AND evento = 'ABERTURA' AND categoria = 'SOLICITACOES'
      `);
      expect(abertura.rows).toEqual([{ total: 3 }]);
    } finally {
      await db.query('ROLLBACK');
    }
  });

  it('carrega pendências documentais fictícias sem duplicar registros', async () => {
    const fixture = await readFile(
      new URL('../prisma/fixtures/kev12-pendencias.sql', import.meta.url),
      'utf8',
    );
    await segundo.db.query(fixture);
    await segundo.db.query(fixture);
    const { rows } = await segundo.db.query(`
      SELECT tipo, total_pendencias::int AS total, pendencias_abertas::int AS abertas
      FROM analitico.vw_pendencias_semanais WHERE documental ORDER BY tipo
    `);
    expect(rows).toEqual([
      { tipo: 'DOCUMENTO_AUSENTE', total: 1, abertas: 1 },
      { tipo: 'DOCUMENTO_ILEGIVEL', total: 1, abertas: 0 },
    ]);
  });
});
