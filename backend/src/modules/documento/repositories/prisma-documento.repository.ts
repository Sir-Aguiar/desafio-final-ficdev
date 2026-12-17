import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { origemDoTrecho, versaoDoTrecho } from '../origem-trecho.js';
import {
  DocumentoRepository,
  type AtualizacaoDocumento,
  type CadastroDocumento,
  type DocumentoGestao,
  type FiltroDocumento,
  type FiltroIngestao,
  type JobAberto,
  type JobListado,
  type OrigemDoJob,
} from './documento.repository.js';

const selecaoDocumento = {
  id: true,
  titulo: true,
  tipo: true,
  servicoId: true,
  cadastradoPorId: true,
  descricao: true,
  autor: true,
  inicioVigencia: true,
  fimVigencia: true,
  tags: true,
  modeloEmbedding: true,
  chaveArquivo: true,
  nomeArquivo: true,
  mimeType: true,
  tamanhoBytes: true,
  ativo: true,
  criadoEm: true,
  atualizadoEm: true,
} satisfies Prisma.DocumentoSelect;

const selecaoGestao = {
  ...selecaoDocumento,
  servico: { select: { nome: true } },
  cadastradoPor: { select: { nome: true } },
} satisfies Prisma.DocumentoSelect;

const selecaoTrecho = {
  indice: true,
  conteudo: true,
  modeloEmbedding: true,
  criadoEm: true,
  metadados: true,
} satisfies Prisma.TrechoDocumentoSelect;

const PRAZO_JOB_ABERTO_MS = 10 * 60 * 1000;

type LinhaGestao = Prisma.DocumentoGetPayload<{ select: typeof selecaoGestao }>;
type Banco = Prisma.TransactionClient;

function paraGestao(linha: LinhaGestao, trechos: number): DocumentoGestao {
  const { servico, cadastradoPor, ...documento } = linha;
  return {
    ...documento,
    servicoNome: servico.nome,
    cadastradoPorNome: cadastradoPor?.nome ?? null,
    trechos,
    indexado: trechos > 0,
  };
}

async function filtrarDocumentos(
  tx: Banco,
  {
    search,
    servicoId,
    ativo,
  }: Pick<FiltroDocumento, 'search' | 'servicoId' | 'ativo'>,
): Promise<Prisma.DocumentoWhereInput> {
  const idsDaTag = search ? await idsComTag(tx, search) : [];
  return {
    ...(servicoId === undefined ? {} : { servicoId }),
    ...(ativo === undefined ? {} : { ativo }),
    ...(search
      ? {
          OR: [
            { titulo: { contains: search, mode: 'insensitive' } },
            { nomeArquivo: { contains: search, mode: 'insensitive' } },
            ...(idsDaTag.length > 0 ? [{ id: { in: idsDaTag } }] : []),
          ],
        }
      : {}),
  };
}

async function idsComTag(tx: Banco, search: string) {
  const termo = `%${search.replace(/[%_\\]/g, '\\$&')}%`;
  const linhas = await tx.$queryRaw<{ id: string }[]>`
    SELECT id
    FROM operacao."Documento"
    WHERE EXISTS (
      SELECT 1
      FROM unnest(tags) AS tag
      WHERE tag ILIKE ${termo} ESCAPE '\\'
    )
  `;
  return linhas.map((linha) => linha.id);
}

async function contarTrechos(tx: Banco, ids: string[]) {
  const quantidades = new Map<string, number>();
  if (ids.length === 0) return quantidades;
  const grupos = await tx.trechoDocumento.groupBy({
    by: ['documentoId'],
    where: { documentoId: { in: ids } },
    _count: { _all: true },
  });
  for (const grupo of grupos) {
    if (grupo.documentoId) quantidades.set(grupo.documentoId, grupo._count._all);
  }
  return quantidades;
}

function normalizarVigencia(data?: Date | null): Date | undefined | null {
  if (!data) return data;
  if (Number.isNaN(data.getTime())) {
    throw new ApplicationError(422, 'Informe uma data de vigência válida.');
  }
  const dia = new Date(data);
  dia.setUTCHours(0, 0, 0, 0);
  return dia;
}

@Injectable()
export class PrismaDocumentoRepository implements DocumentoRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async criar({
    titulo,
    tipo,
    servicoId,
    cadastradoPorId,
    descricao,
    autor,
    inicioVigencia,
    fimVigencia,
    tags,
    modeloEmbedding,
    chaveArquivo,
    nomeArquivo,
    mimeType,
    tamanhoBytes,
  }: CadastroDocumento) {
    if (
      !Number.isInteger(tamanhoBytes) ||
      tamanhoBytes <= 0 ||
      tamanhoBytes > 2_147_483_647
    ) {
      throw new ApplicationError(
        422,
        'Informe um tamanho de arquivo válido em bytes.',
      );
    }
    const inicio = normalizarVigencia(inicioVigencia);
    const fim = normalizarVigencia(fimVigencia);
    if (inicio && fim && fim < inicio) {
      throw new ApplicationError(
        422,
        'O fim da vigência deve ser igual ou posterior ao início.',
      );
    }
    return persistir(() =>
      this.prisma.documento.create({
        data: {
          titulo,
          tipo,
          servicoId,
          cadastradoPorId,
          descricao,
          autor,
          tags,
          inicioVigencia: inicio,
          fimVigencia: fim,
          modeloEmbedding,
          chaveArquivo,
          nomeArquivo,
          mimeType,
          tamanhoBytes,
        },
        select: selecaoDocumento,
      }),
    );
  }

  buscar(id: string) {
    return persistir(() =>
      this.prisma.documento.findUnique({
        where: { id },
        select: selecaoDocumento,
      }),
    );
  }

  listar({ page, limit, search, servicoId, ativo }: FiltroDocumento) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const where = await filtrarDocumentos(tx, { search, servicoId, ativo });
        const [linhas, total] = await Promise.all([
          tx.documento.findMany({
            where,
            select: selecaoGestao,
            orderBy: [{ atualizadoEm: 'desc' }, { id: 'asc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          tx.documento.count({ where }),
        ]);
        const quantidades = await contarTrechos(
          tx,
          linhas.map((linha) => linha.id),
        );
        return {
          documentos: linhas.map((linha) =>
            paraGestao(linha, quantidades.get(linha.id) ?? 0),
          ),
          total,
        };
      }),
    );
  }

  buscarGestao(id: string) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const linha = await tx.documento.findUnique({
          where: { id },
          select: selecaoGestao,
        });
        if (!linha) return null;
        const quantidades = await contarTrechos(tx, [id]);
        return paraGestao(linha, quantidades.get(id) ?? 0);
      }),
    );
  }

  listarTrechos(
    documentoId: string,
    { page, limit }: Pick<FiltroDocumento, 'page' | 'limit'>,
  ) {
    const where = { documentoId };
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const [linhas, total] = await Promise.all([
          tx.trechoDocumento.findMany({
            where,
            select: selecaoTrecho,
            orderBy: [{ indice: 'asc' }, { id: 'asc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          tx.trechoDocumento.count({ where }),
        ]);
        return {
          trechos: linhas.map(({ metadados, ...trecho }) => ({
            ...trecho,
            origem: origemDoTrecho(metadados),
            versao: versaoDoTrecho(metadados),
          })),
          total,
        };
      }),
    );
  }

  listarAtivos(servicoId?: string) {
    return persistir(() =>
      this.prisma.documento.findMany({
        where: { ativo: true, servicoId },
        select: selecaoDocumento,
        orderBy: [{ titulo: 'asc' }, { id: 'asc' }],
      }),
    );
  }

  async editar(id: string, dados: AtualizacaoDocumento) {
    const atual = await this.buscar(id);
    if (!atual) return null;
    const inicio =
      dados.inicioVigencia === undefined
        ? atual.inicioVigencia
        : normalizarVigencia(dados.inicioVigencia);
    const fim =
      dados.fimVigencia === undefined
        ? atual.fimVigencia
        : normalizarVigencia(dados.fimVigencia);
    if (inicio && fim && fim < inicio) {
      throw new ApplicationError(
        422,
        'O fim da vigência deve ser igual ou posterior ao início.',
      );
    }
    return persistir(() =>
      this.prisma.documento.update({
        where: { id },
        data: {
          titulo: dados.titulo,
          tipo: dados.tipo,
          servicoId: dados.servicoId,
          descricao: dados.descricao,
          autor: dados.autor,
          inicioVigencia:
            dados.inicioVigencia === undefined ? undefined : inicio,
          fimVigencia: dados.fimVigencia === undefined ? undefined : fim,
          tags: dados.tags,
          ativo: dados.ativo,
        },
        select: selecaoDocumento,
      }),
    );
  }

  desativar(id: string) {
    return persistir(() =>
      this.prisma.documento.update({
        where: { id },
        data: { ativo: false },
        select: selecaoDocumento,
      }),
    );
  }

  abrirJob(documento: OrigemDoJob) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${documento.id}))`;
        const aberto = await tx.jobIngestao.findFirst({
          where: {
            documentoId: documento.id,
            situacao: { in: ['ENFILEIRADO', 'PROCESSANDO'] },
          },
          select: selecaoJob,
        });
        const agora = new Date();
        if (aberto && !jobExpirado(aberto, agora)) {
          return { job: paraJob(aberto), novo: false };
        }
        if (aberto) {
          await tx.jobIngestao.update({
            where: { id: aberto.id },
            data: {
              situacao: 'FALHOU',
              codigoErro: 'TEMPO_ESGOTADO',
              motivo:
                'A indexação anterior não terminou no prazo. Uma nova tentativa foi enfileirada.',
              concluidoEm: agora,
            },
          });
        }
        const ultimo = await tx.jobIngestao.aggregate({
          where: { documentoId: documento.id },
          _max: { versao: true },
        });
        const criado = await tx.jobIngestao.create({
          data: {
            documentoId: documento.id,
            versao: (ultimo._max.versao ?? 0) + 1,
            situacao: 'ENFILEIRADO',
            parametros: parametrosDoJob(documento),
          },
          select: selecaoJob,
        });
        return { job: paraJob(criado), novo: true };
      }),
    );
  }

  registrarFila(id: string, mensagemFila: string) {
    return persistir(async () => {
      await this.prisma.jobIngestao.update({
        where: { id },
        data: { mensagemFila },
      });
    });
  }

  marcarFalha(id: string, codigoErro: string, motivo: string) {
    return persistir(async () => {
      await this.prisma.jobIngestao.updateMany({
        where: { id, situacao: { not: 'INDEXADO' } },
        data: {
          situacao: 'FALHOU',
          codigoErro,
          motivo,
          concluidoEm: new Date(),
        },
      });
    });
  }

  listarJobs({ page, limit, situacao }: FiltroIngestao) {
    const where = situacao ? { situacao } : {};
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const [linhas, total] = await Promise.all([
          tx.jobIngestao.findMany({
            where,
            select: selecaoJobLista,
            orderBy: [{ criadoEm: 'desc' }, { versao: 'desc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          tx.jobIngestao.count({ where }),
        ]);
        return {
          jobs: linhas.map(paraJobLista),
          total,
        };
      }),
    );
  }
}

const selecaoJob = {
  id: true,
  documentoId: true,
  versao: true,
  situacao: true,
  criadoEm: true,
  iniciadoEm: true,
} satisfies Prisma.JobIngestaoSelect;

const selecaoJobLista = {
  id: true,
  documentoId: true,
  versao: true,
  situacao: true,
  parametros: true,
  trechos: true,
  codigoErro: true,
  motivo: true,
  criadoEm: true,
  iniciadoEm: true,
  concluidoEm: true,
  documento: { select: { titulo: true, ativo: true } },
} satisfies Prisma.JobIngestaoSelect;

type LinhaJob = Prisma.JobIngestaoGetPayload<{ select: typeof selecaoJob }>;
type LinhaJobLista = Prisma.JobIngestaoGetPayload<{
  select: typeof selecaoJobLista;
}>;

function paraJob(linha: LinhaJob): JobAberto {
  return {
    id: linha.id,
    documentoId: linha.documentoId,
    versao: linha.versao,
    situacao: linha.situacao,
  };
}

function paraJobLista(linha: LinhaJobLista): JobListado {
  const { documento, ...job } = linha;
  return {
    ...job,
    documentoTitulo: documento.titulo,
    documentoAtivo: documento.ativo,
  };
}

function jobExpirado(
  job: { criadoEm: Date; iniciadoEm: Date | null },
  agora: Date,
) {
  const marco = job.iniciadoEm ?? job.criadoEm;
  return agora.getTime() - marco.getTime() > PRAZO_JOB_ABERTO_MS;
}

function parametrosDoJob(documento: OrigemDoJob): Prisma.InputJsonValue {
  return {
    titulo: documento.titulo,
    tipo: documento.tipo,
    servicoId: documento.servicoId,
    modeloEmbedding: documento.modeloEmbedding,
    nomeArquivo: documento.nomeArquivo,
    mimeType: documento.mimeType,
    tamanhoBytes: documento.tamanhoBytes,
    descricao: documento.descricao ?? null,
    autor: documento.autor ?? null,
    inicioVigencia: dataIso(documento.inicioVigencia),
    fimVigencia: dataIso(documento.fimVigencia),
    tags: documento.tags ?? [],
  };
}

function dataIso(data?: Date | null) {
  if (!data) return null;
  const dia = String(data.getUTCDate()).padStart(2, '0');
  const mes = String(data.getUTCMonth() + 1).padStart(2, '0');
  return `${data.getUTCFullYear()}-${mes}-${dia}`;
}
