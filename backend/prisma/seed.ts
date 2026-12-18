import { text } from 'node:stream/consumers';
import { PrismaPg } from '@prisma/adapter-pg';
import { hash } from 'bcrypt';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type {
  CodigoCategoria,
  Prisma,
} from '../src/generated/prisma/client.js';
import {
  categorias,
  dataDemo,
  idDemo,
  inicioDemo,
  montarProcesso,
  semanas,
  servicos,
} from './demo.js';
import { lerEntrada } from '../src/scripts/entrada-gestor.js';

const dataCadastro = { criadoEm: inicioDemo, atualizadoEm: inicioDemo };
const orientacoes = servicos.filter((servico) => servico.vinculos.ORIENTACOES);

async function inserirCatalogo(tx: Prisma.TransactionClient) {
  for (const categoria of categorias) {
    await tx.categoria.upsert({
      where: { codigo: categoria.codigo },
      create: categoria,
      update: {},
    });
  }

  const vinculos = new Map<string, string>();
  for (const { codigo, nome, descricao, vinculos: configuracao } of servicos) {
    const servico = await tx.servico.upsert({
      where: { codigo },
      create: {
        id: idDemo(`servico:${codigo}`),
        codigo,
        nome,
        descricao,
        ...dataCadastro,
      },
      update: {},
    });

    for (const { codigo: categoriaCodigo } of categorias) {
      const acoesHabilitadas = configuracao[categoriaCodigo];
      if (!acoesHabilitadas) continue;
      const chave = `${codigo}/${categoriaCodigo}`;
      const dadosVinculo = { servicoId: servico.id, categoriaCodigo };
      const vinculo = await tx.servicoCategoria.upsert({
        where: { servicoId_categoriaCodigo: dadosVinculo },
        create: {
          id: idDemo(`vinculo:${chave}`),
          ...dadosVinculo,
          acoesHabilitadas,
        },
        update: {},
      });
      vinculos.set(chave, vinculo.id);
    }
  }

  return (codigo: string, categoria: CodigoCategoria) => {
    const id = vinculos.get(`${codigo}/${categoria}`);
    if (!id)
      throw new Error(
        `Vínculo de demonstração ausente em ${codigo}/${categoria}.`,
      );
    return id;
  };
}

async function inserirAtendimento(
  tx: Prisma.TransactionClient,
  atendimento: Prisma.AtendimentoUncheckedCreateInput & { id: string },
) {
  await tx.atendimento.upsert({
    where: { id: atendimento.id },
    create: atendimento,
    update: {},
  });
}

async function inserirProcesso(
  tx: Prisma.TransactionClient,
  dados: ReturnType<typeof montarProcesso>,
) {
  const { processo, canal, movimentos, pendencias, versoes } = dados;
  const { id: processoId, servicoCategoriaId } = await tx.processo.upsert({
    where: { operacaoAberturaId: processo.operacaoAberturaId },
    create: processo,
    update: {},
  });
  await inserirAtendimento(tx, {
    id: idDemo(`atendimento:abertura:${processo.operacaoAberturaId}`),
    servicoCategoriaId,
    processoId,
    canal,
    acao: 'ABRIR',
    desfecho: 'PROCESSO_ABERTO',
    registradoEm: processo.abertoEm,
  });

  for (const movimento of movimentos) {
    await tx.movimentacaoProcesso.upsert({
      where: { processoId_revisao: { processoId, revisao: movimento.revisao } },
      create: { ...movimento, processoId },
      update: {},
    });
  }
  for (const pendencia of pendencias) {
    await tx.pendenciaProcesso.upsert({
      where: { id: pendencia.id },
      create: { ...pendencia, processoId },
      update: {},
    });
  }
  for (const versao of versoes) {
    await tx.versaoRespostaProcesso.upsert({
      where: { processoId_numero: { processoId, numero: versao.numero } },
      create: { ...versao, processoId },
      update: {},
    });
  }
}

const emailGestorDemo = 'ana@ses.mt.gov.br';
// Hash bcrypt de custo 10 da credencial fictícia de demonstração.
const hashGestorDemo =
  '$2b$10$NF8cyJmwK15YGBrTsFMSm.FRJEucDbKJwE5BzoCQX.Fz10DbMebYK';

/** E-mail, nome e senha, por `--stdin` ou pelo ambiente. Sem senha: padrão. */
async function lerGestor() {
  const [email, nome, senha] = process.argv.includes('--stdin')
    ? (await text(process.stdin)).replace(/\r?\n$/, '').split('\n')
    : [
        process.env.GESTOR_EMAIL,
        process.env.GESTOR_NOME,
        process.env.GESTOR_SENHA,
      ];
  if (!senha) return null;
  return lerEntrada(
    [email || emailGestorDemo, nome || 'Gestor', senha].join('\n'),
  );
}

/**
 * Nunca altera conta existente. A senha padrão só entra se não há gestor e
 * `SEED_EXIGIR_GESTOR_SENHA` não é `1` (deploy da master: falha sem senha).
 */
async function garantirGestor(
  tx: Prisma.TransactionClient,
  definido: Awaited<ReturnType<typeof lerGestor>>,
) {
  if (!definido && process.env.SEED_EXIGIR_GESTOR_SENHA === '1') {
    // Ambiente público: a conta de demonstração nunca é criada.
    if (await tx.user.count({ where: { ativo: true } })) return;
    throw new Error(
      'GESTOR_SENHA é obrigatório neste ambiente: não há gestor ativo e a conta de demonstração fica desativada. Defina GESTOR_EMAIL, GESTOR_NOME e GESTOR_SENHA.',
    );
  }
  const email = definido?.email ?? emailGestorDemo;
  if (await tx.user.findUnique({ where: { email } })) return;
  if (!definido && (await tx.user.count({ where: { ativo: true } }))) return;
  await tx.user.create({
    data: {
      id: idDemo(`usuario:${email}`),
      nome: definido?.nome ?? 'Ana Gestora de Teste',
      email,
      senhaHash: definido ? await hash(definido.senha, 10) : hashGestorDemo,
      ativo: true,
      ...dataCadastro,
    },
  });
  console.log('Gestor inicial criado.');
}

async function executarSeed(
  tx: Prisma.TransactionClient,
  gestor: Awaited<ReturnType<typeof lerGestor>>,
) {
  // Conexão administrativa reduz privilégios; `ficdev_node` já tem os grants.
  const [papel] = await tx.$queryRaw<{ dono: boolean }[]>`
    SELECT pg_has_role(current_user, 'ficdev_app_owner', 'member') AS dono`;
  if (papel?.dono) await tx.$executeRaw`SET LOCAL ROLE ficdev_app_owner`;
  // Serializa o seed no mesmo banco antes dos upserts de catálogo e histórico.
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(20261214, 2)`;

  // Catálogo presente: o seed já rodou e nada é recriado nem sobrescrito.
  if (await tx.categoria.count()) {
    await garantirGestor(tx, gestor);
    console.log('Seed já aplicado: catálogo e dados mantidos.');
    return;
  }
  await garantirGestor(tx, gestor);
  const vinculo = await inserirCatalogo(tx);
  const operadores = [
    { nome: 'Lia Figueira de Teste', email: 'lia.kev02@example.invalid' },
    { nome: 'Caio Vereda de Teste', email: 'caio.kev02@example.invalid' },
  ];
  const responsaveis: string[] = [];
  for (const operador of operadores) {
    const { id } = await tx.user.upsert({
      where: { email: operador.email },
      create: {
        id: idDemo(`usuario:${operador.email}`),
        ...operador,
        senhaHash: '!',
        ativo: false,
        ...dataCadastro,
      },
      update: {},
    });
    responsaveis.push(id);
  }

  for (const [semana, { solicitacoes, manifestacao }] of semanas.entries()) {
    const responsavel = responsaveis[semana % responsaveis.length];
    const solicitacao = vinculo('SES01', 'SOLICITACOES');
    for (const [posicao, etapas] of solicitacoes.entries()) {
      await inserirProcesso(
        tx,
        montarProcesso(semana, posicao, null, etapas, solicitacao, responsavel),
      );
    }
    await inserirProcesso(
      tx,
      montarProcesso(
        semana,
        2,
        manifestacao.modalidade,
        manifestacao.etapas,
        vinculo('SES09', 'MANIFESTACOES'),
        responsavel,
      ),
    );

    await inserirAtendimento(tx, {
      id: idDemo(`atendimento:${semana}:orientacao`),
      servicoCategoriaId: vinculo(orientacoes[semana].codigo, 'ORIENTACOES'),
      acao: 'ORIENTAR',
      canal: 'CHATBOT',
      desfecho: 'ORIENTADO',
      registradoEm: dataDemo(semana, 2),
    });
    await inserirAtendimento(tx, {
      id: idDemo(`atendimento:${semana}:conferencia`),
      servicoCategoriaId: vinculo('SES03', 'SOLICITACOES'),
      acao: 'CONFERIR',
      canal: 'PORTAL',
      desfecho: 'DOCUMENTOS_CONFERIDOS',
      registradoEm: dataDemo(semana, 25),
    });
    await inserirAtendimento(tx, {
      id: idDemo(`atendimento:${semana}:canal-externo`),
      servicoCategoriaId: vinculo('SES10', 'MANIFESTACOES'),
      acao: 'ACOMPANHAR',
      canal: 'CHATBOT',
      desfecho: 'ENCAMINHADO_CANAL_EXTERNO',
      registradoEm: dataDemo(semana, 50),
    });
  }
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString)
  throw new Error(
    'Defina DATABASE_URL para o PostgreSQL local de demonstração.',
  );

const gestor = await lerGestor();
const prisma = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString, password: process.env.PGPASSWORD },
    { schema: 'operacao' },
  ),
});
try {
  const [schema] = await prisma.$queryRaw<{ pronto: boolean }[]>`
    SELECT to_regclass('operacao."User"') IS NOT NULL AS pronto`;
  if (schema?.pronto) {
    await prisma.$transaction((tx) => executarSeed(tx, gestor), {
      timeout: 60_000,
    });
    console.log('Seed KEV-02 concluído.');
  } else {
    console.log('Seed adiado: aplique as migrations e suba a stack de novo.');
  }
} finally {
  await prisma.$disconnect();
}
