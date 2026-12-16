import { PrismaPg } from '@prisma/adapter-pg';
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

async function executarSeed(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SET LOCAL ROLE ficdev_app_owner`;
  // Serializa o seed no mesmo banco antes dos upserts de catálogo e histórico.
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(20261214, 2)`;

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

  const emailGestorDemo = 'ana@ses.mt.gov.br';
  await tx.user.upsert({
    where: { email: emailGestorDemo },
    create: {
      id: idDemo(`usuario:${emailGestorDemo}`),
      nome: 'Ana Gestora de Teste',
      email: emailGestorDemo,
      // Hash bcrypt de custo 10 da credencial fictícia de demonstração.
      senhaHash: '$2b$10$NF8cyJmwK15YGBrTsFMSm.FRJEucDbKJwE5BzoCQX.Fz10DbMebYK',
      ativo: true,
      ...dataCadastro,
    },
    update: {},
  });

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

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }, { schema: 'operacao' }),
});
try {
  await prisma.$transaction(executarSeed, { timeout: 60_000 });
  console.log('Seed KEV-02 concluído.');
} finally {
  await prisma.$disconnect();
}
