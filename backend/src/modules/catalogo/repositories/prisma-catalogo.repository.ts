import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type {
  Acao,
  CodigoCategoria,
  Prisma,
  Servico,
} from '../../../generated/prisma/client.js';
import { dbOf, persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import {
  CatalogoRepository,
  type CadastroServico,
  type ConfiguracaoCategoria,
  type FiltroServico,
} from './catalogo.repository.js';

const categorias: Record<
  CodigoCategoria,
  { nome: string; acoes: readonly Acao[] }
> = {
  ORIENTACOES: { nome: 'Orientações', acoes: ['ORIENTAR'] },
  SOLICITACOES: { nome: 'Solicitações', acoes: ['ABRIR', 'CONFERIR'] },
  MANIFESTACOES: { nome: 'Manifestações', acoes: ['ABRIR', 'ACOMPANHAR'] },
};

const opcaoServico = { id: true, nome: true } satisfies Prisma.ServicoSelect;

const servicoGravado = {
  id: true,
  codigo: true,
  nome: true,
  descricao: true,
  ativo: true,
  criadoEm: true,
  atualizadoEm: true,
} satisfies Prisma.ServicoSelect;

@Injectable()
export class PrismaCatalogoRepository implements CatalogoRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async exigirAcaoHabilitada(
    id: string,
    acao: Acao,
    tx?: Prisma.TransactionClient,
  ) {
    const vinculo = await persistir(() =>
      dbOf(this.prisma, tx).servicoCategoria.findFirst({
        where: {
          id,
          ativo: true,
          servico: { ativo: true },
          acoesHabilitadas: { has: acao },
        },
        select: { categoriaCodigo: true },
      }),
    );
    if (!vinculo)
      throw new ApplicationError(
        409,
        'Ação indisponível neste serviço e categoria.',
      );
    return vinculo;
  }

  listar({ page, limit, search, ativo, sort, order }: FiltroServico) {
    const where: Prisma.ServicoWhereInput = {
      ...(ativo === undefined ? {} : { ativo }),
      ...(search
        ? {
            OR: [
              { codigo: { contains: search, mode: 'insensitive' } },
              { nome: { contains: search, mode: 'insensitive' } },
              { descricao: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const direcao = order;
    const campo: Prisma.ServicoOrderByWithRelationInput =
      sort === 'codigo'
        ? { codigo: direcao }
        : sort === 'nome'
          ? { nome: direcao }
          : { criadoEm: direcao };

    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const [servicos, total] = await Promise.all([
          tx.servico.findMany({
            where,
            select: servicoGravado,
            orderBy: [campo, { id: 'asc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          tx.servico.count({ where }),
        ]);
        return { servicos, total };
      }),
    );
  }

  criar({ codigo, nome, descricao }: CadastroServico) {
    return persistir(() =>
      this.prisma.servico.create({
        data: { codigo, nome, descricao },
        select: servicoGravado,
      }),
    );
  }

  editar(
    id: string,
    {
      nome,
      descricao,
      ativo,
    }: Partial<Pick<Servico, 'nome' | 'descricao' | 'ativo'>>,
  ) {
    return persistir(() =>
      this.prisma.servico.update({
        where: { id },
        data: { nome, descricao, ativo },
      }),
    );
  }

  buscar(id: string) {
    return persistir(() =>
      this.prisma.servico.findUnique({
        where: { id },
        include: { categorias: true },
      }),
    );
  }

  listarAtivos() {
    return persistir(() =>
      this.prisma.servico.findMany({
        where: { ativo: true },
        select: opcaoServico,
        orderBy: [{ nome: 'asc' }, { id: 'asc' }],
      }),
    );
  }

  listarDisponiveis(categoria?: CodigoCategoria) {
    return persistir(() =>
      this.prisma.servico.findMany({
        where: {
          ativo: true,
          categorias: {
            some: {
              ativo: true,
              categoriaCodigo: categoria,
              acoesHabilitadas: { isEmpty: false },
            },
          },
        },
        select: opcaoServico,
        orderBy: [{ nome: 'asc' }, { id: 'asc' }],
      }),
    );
  }

  async configurarCategoria({
    servicoId,
    categoria,
    ativo,
    acoes,
  }: ConfiguracaoCategoria) {
    const definicao = categorias[categoria];
    if (acoes.some((acao) => !definicao.acoes.includes(acao))) {
      throw new ApplicationError(422, 'Ação incompatível com a categoria.');
    }
    const dados = { ativo, acoesHabilitadas: [...new Set(acoes)] };
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.categoria.upsert({
          where: { codigo: categoria },
          create: { codigo: categoria, nome: definicao.nome },
          update: { nome: definicao.nome },
        });
        return tx.servicoCategoria.upsert({
          where: {
            servicoId_categoriaCodigo: {
              servicoId,
              categoriaCodigo: categoria,
            },
          },
          create: { servicoId, categoriaCodigo: categoria, ...dados },
          update: dados,
        });
      }),
    );
  }
}
