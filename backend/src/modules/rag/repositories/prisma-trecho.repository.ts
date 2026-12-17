import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { origemDoTrecho } from '../../documento/origem-trecho.js';
import {
  TrechoRepository,
  type BuscaTrechos,
  type TrechoEncontrado,
} from './trecho.repository.js';

const DIMENSAO = 1536;

const servicoSelect = {
  codigo: true,
  nome: true,
  descricao: true,
} satisfies Prisma.ServicoSelect;
const MENSAGEM = 'Não foi possível consultar o acervo.';

type Linha = {
  conteudo: string;
  titulo: string;
  documentoId: string | null;
  nomeArquivo: string;
  indice: number;
  distancia: number | string;
  metadados: unknown;
};

@Injectable()
export class PrismaTrechoRepository implements TrechoRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async servicosAtivos() {
    return consultar(() =>
      this.prisma.servico.findMany({
        // Só serviços que oferecem orientação: a dúvida é registrada nessa categoria.
        where: {
          ativo: true,
          categorias: { some: { categoriaCodigo: 'ORIENTACOES', ativo: true } },
        },
        select: servicoSelect,
        orderBy: { codigo: 'asc' },
      }),
    );
  }

  async servicoAtivoPorCodigo(codigo: string): Promise<{ id: string } | null> {
    return consultar(() =>
      this.prisma.servico.findFirst({
        where: { codigo, ativo: true },
        select: { id: true },
      }),
    );
  }

  async buscar(busca: BuscaTrechos): Promise<TrechoEncontrado[]> {
    const vetor = literal(busca.vetor);
    return consultar(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('search_path', 'operacao, public', true)`;
        await tx.$queryRaw`SELECT set_config('hnsw.iterative_scan', 'relaxed_order', true)`;
        const linhas = await tx.$queryRaw<Linha[]>`
          SELECT
            t.conteudo,
            t.titulo,
            t."documentoId",
            t."nomeArquivo",
            t.indice,
            t.metadados,
            (t."embeddingPequeno" <=> CAST(${vetor} AS public.vector)) AS distancia
          FROM operacao."TrechoDocumento" t
          JOIN operacao."Documento" d
            ON d.id = t."documentoId" AND d.ativo
          WHERE t."embeddingPequeno" IS NOT NULL
            AND t."modeloEmbedding" = 'text-embedding-3-small'
            AND t."servicoId" = CAST(${busca.servicoId} AS uuid)
            AND (t."inicioVigencia" IS NULL OR t."inicioVigencia" <= (now() AT TIME ZONE 'America/Cuiaba')::date)
            AND (t."fimVigencia" IS NULL OR t."fimVigencia" >= (now() AT TIME ZONE 'America/Cuiaba')::date)
            AND (d."inicioVigencia" IS NULL OR d."inicioVigencia" <= (now() AT TIME ZONE 'America/Cuiaba')::date)
            AND (d."fimVigencia" IS NULL OR d."fimVigencia" >= (now() AT TIME ZONE 'America/Cuiaba')::date)
            AND (t."embeddingPequeno" <=> CAST(${vetor} AS public.vector)) <= ${busca.distanciaMaxima}
          ORDER BY t."embeddingPequeno" <=> CAST(${vetor} AS public.vector)
          LIMIT ${busca.limite}
        `;
        return linhas.map(paraTrecho);
      }),
    );
  }
}

async function consultar<T>(executar: () => Promise<T>): Promise<T> {
  try {
    return await executar();
  } catch (erro) {
    if (erro instanceof ApplicationError) throw erro;
    if (
      erro instanceof Prisma.PrismaClientKnownRequestError ||
      erro instanceof Prisma.PrismaClientInitializationError
    ) {
      throw new ApplicationError(503, MENSAGEM, erro);
    }
    throw erro;
  }
}

function literal(vetor: number[]): string {
  if (vetor.length !== DIMENSAO) throw new ApplicationError(503, MENSAGEM);
  return `[${vetor.map(formatar).join(',')}]`;
}

function formatar(valor: number): string {
  if (!Number.isFinite(valor)) throw new ApplicationError(503, MENSAGEM);
  const texto = valor.toFixed(8);
  if (!/^-?\d+\.\d+$/.test(texto)) throw new ApplicationError(503, MENSAGEM);
  return texto;
}

function paraTrecho(linha: Linha): TrechoEncontrado {
  const distancia = Number(linha.distancia);
  if (!linha.documentoId || !Number.isFinite(distancia)) {
    throw new ApplicationError(503, MENSAGEM);
  }
  return {
    conteudo: linha.conteudo,
    titulo: linha.titulo,
    documentoId: linha.documentoId,
    nomeArquivo: linha.nomeArquivo,
    indice: linha.indice,
    distancia,
    origem: origemDoTrecho(linha.metadados),
  };
}
