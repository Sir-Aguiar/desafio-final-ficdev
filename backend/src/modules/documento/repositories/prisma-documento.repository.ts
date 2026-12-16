import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import {
  DocumentoRepository,
  type AtualizacaoDocumento,
  type CadastroDocumento,
  type DocumentoGestao,
  type FiltroDocumento,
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
} satisfies Prisma.TrechoDocumentoSelect;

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
        const [trechos, total] = await Promise.all([
          tx.trechoDocumento.findMany({
            where,
            select: selecaoTrecho,
            orderBy: [{ indice: 'asc' }, { id: 'asc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          tx.trechoDocumento.count({ where }),
        ]);
        return { trechos, total };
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
}
