import { Inject, Injectable } from '@nestjs/common';
import type {
  CodigoCategoria,
  Prisma,
} from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import {
  ChatbotRepository,
  type OrientacaoRegistrada,
  type EstadoFinalEntrega,
} from './chatbot.repository.js';

const select = {
  id: true,
  atendimentoId: true,
  tipo: true,
  resumo: true,
} as const;

@Injectable()
export class PrismaChatbotRepository implements ChatbotRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  buscarRecebimento(id: string) {
    return persistir(() =>
      this.prisma.recebimentoChatbot.findUnique({ where: { id }, select }),
    );
  }

  buscarVinculo(servico: string, categoria: CodigoCategoria) {
    return persistir(() =>
      this.prisma.servicoCategoria.findFirst({
        where: {
          ativo: true,
          categoriaCodigo: categoria,
          servico: { codigo: servico, ativo: true },
        },
        select: { id: true },
      }),
    );
  }

  inserirSeAusente({
    orientacao,
    ...dados
  }: Prisma.RecebimentoChatbotUncheckedCreateInput & {
    orientacao?: OrientacaoRegistrada;
  }) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.recebimentoChatbot.createMany({
          data: [dados],
          skipDuplicates: true,
        });
        if (count && orientacao && dados.servicoCategoriaId) {
          await tx.atendimento.create({
            data: {
              servicoCategoriaId: dados.servicoCategoriaId,
              acao: 'ORIENTAR',
              canal: orientacao.canal,
              desfecho: 'ORIENTADO',
            },
          });
        }
        return tx.recebimentoChatbot.findUniqueOrThrow({
          where: { id: dados.id },
          select,
        });
      }),
    );
  }

  async listarEntregasPendentes(desde: Date, limite: number) {
    const versoes = await persistir(() =>
      this.prisma.versaoRespostaProcesso.findMany({
        where: {
          publicadaEm: { gte: desde },
          OR: [
            { entregaWhatsapp: null },
            { entregaWhatsapp: { estado: 'PENDENTE' } },
          ],
          processo: {
            situacao: 'RESPONDIDO',
            protocolo: { not: null },
            OR: [{ modalidade: null }, { modalidade: { not: 'ANONIMA' } }],
            conteudo: { isNot: null },
          },
        },
        orderBy: { publicadaEm: 'asc' },
        take: limite,
        select: {
          processoId: true,
          numero: true,
          entregaWhatsapp: {
            select: { id: true, tentativas: true, atualizadaEm: true },
          },
          processo: {
            select: {
              protocolo: true,
              conteudo: { select: { sessaoRef: true } },
              versoesResposta: {
                orderBy: { numero: 'desc' },
                take: 1,
                select: { numero: true },
              },
            },
          },
        },
      }),
    );
    // Só a versão vigente recebe aviso: uma versão substituída por edição
    // posterior nunca é enviada, e cada processo tem no máximo um aviso.
    const vistos = new Set<string>();
    return versoes.flatMap((v) => {
      const { protocolo, conteudo } = v.processo;
      if (v.processo.versoesResposta[0]?.numero !== v.numero) return [];
      if (vistos.has(v.processoId)) return [];
      vistos.add(v.processoId);
      return protocolo && conteudo
        ? [
            {
              processoId: v.processoId,
              versao: v.numero,
              protocolo,
              sessaoRef: conteudo.sessaoRef,
              entrega: v.entregaWhatsapp,
            },
          ]
        : [];
    });
  }

  reservarEntrega(processoId: string, versao: number) {
    return persistir(() =>
      this.prisma.entregaWhatsapp.upsert({
        where: { processoId_versao: { processoId, versao } },
        create: { processoId, versao },
        update: {},
        select: {
          id: true,
          estado: true,
          tentativas: true,
          atualizadaEm: true,
        },
      }),
    );
  }

  async iniciarTentativa(id: string, tentativasAnteriores: number) {
    const { count } = await persistir(() =>
      this.prisma.entregaWhatsapp.updateMany({
        where: { id, estado: 'PENDENTE', tentativas: tentativasAnteriores },
        data: { tentativas: { increment: 1 }, atualizadaEm: new Date() },
      }),
    );
    return count === 1;
  }

  async falharTentativa(id: string, codigoErro: string) {
    await persistir(() =>
      this.prisma.entregaWhatsapp.update({
        where: { id },
        data: { codigoErro, atualizadaEm: new Date() },
      }),
    );
  }

  async concluirEntrega(
    id: string,
    estado: EstadoFinalEntrega,
    codigoErro?: string,
  ) {
    const agora = new Date();
    await persistir(() =>
      this.prisma.entregaWhatsapp.update({
        where: { id },
        data: {
          estado,
          codigoErro: codigoErro ?? null,
          atualizadaEm: agora,
          enviadaEm: estado === 'ENVIADA' ? agora : null,
        },
      }),
    );
  }
}
