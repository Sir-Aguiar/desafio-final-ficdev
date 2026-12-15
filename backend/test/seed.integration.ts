import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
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

async function seed(url: URL) {
  const comando = comandoPrisma(url, 'db', 'seed');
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
      vinculos: 12,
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
});
