import { TIPO_DENUNCIA } from '../../item/item.js';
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
  type EventoEntrega,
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
    const semAvisoConcluido = (evento: EventoEntrega) => ({
      entregasWhatsapp: {
        none: { evento, estado: { not: 'PENDENTE' } },
      },
    });
    const processo = {
      protocolo: { not: null },
      OR: [{ modalidade: null }, { modalidade: { not: 'ANONIMA' } }],
      conteudo: { isNot: null },
    } satisfies Prisma.ProcessoWhereInput;
    const select = {
      processoId: true,
      numero: true,
      entregasWhatsapp: {
        select: {
          id: true,
          evento: true,
          tentativas: true,
          atualizadaEm: true,
        },
      },
      processo: {
        select: {
          protocolo: true,
          modalidade: true,
          servicoCategoria: { select: { categoriaCodigo: true } },
          conteudo: { select: { sessaoRef: true, tipo: true } },
          versoesResposta: {
            orderBy: { numero: 'desc' },
            take: 1,
            select: { numero: true },
          },
        },
      },
    } satisfies Prisma.VersaoRespostaProcessoSelect;
    const [publicadas, reprovadas] = await persistir(() =>
      Promise.all([
        this.prisma.versaoRespostaProcesso.findMany({
          where: {
            publicadaEm: { gte: desde },
            ...semAvisoConcluido('PUBLICADA'),
            processo: { ...processo, situacao: 'RESPONDIDO' },
          },
          orderBy: { publicadaEm: 'asc' },
          take: limite,
          select,
        }),
        this.prisma.versaoRespostaProcesso.findMany({
          where: {
            publicadaEm: null,
            decisao: { in: ['REPROVADA', 'CORRECAO_SOLICITADA'] },
            decididaEm: { gte: desde },
            ...semAvisoConcluido('REPROVADA'),
            processo,
          },
          orderBy: { decididaEm: 'asc' },
          take: limite,
          select,
        }),
      ]),
    );
    // Só a versão vigente recebe aviso: uma versão substituída por edição
    // posterior nunca é enviada, e cada processo tem no máximo um aviso.
    const vistos = new Set<string>();
    const candidatas = [
      ...publicadas.map((v) => ({ v, evento: 'PUBLICADA' as const })),
      ...reprovadas.map((v) => ({ v, evento: 'REPROVADA' as const })),
    ];
    return candidatas
      .flatMap(({ v, evento }) => {
        const { protocolo, conteudo } = v.processo;
        if (v.processo.versoesResposta[0]?.numero !== v.numero) return [];
        if (vistos.has(v.processoId)) return [];
        vistos.add(v.processoId);
        if (!protocolo || !conteudo) return [];
        return [
          {
            processoId: v.processoId,
            versao: v.numero,
            evento,
            manifestacao:
              v.processo.servicoCategoria.categoriaCodigo === 'MANIFESTACOES',
            sigiloso:
              conteudo.tipo === TIPO_DENUNCIA ||
              v.processo.modalidade === 'SIGILOSA',
            protocolo,
            sessaoRef: conteudo.sessaoRef,
            entrega:
              v.entregasWhatsapp.find((e) => e.evento === evento) ?? null,
          },
        ];
      })
      .slice(0, limite);
  }

  reservarEntrega(processoId: string, versao: number, evento: EventoEntrega) {
    return persistir(() =>
      this.prisma.entregaWhatsapp.upsert({
        where: { processoId_versao_evento: { processoId, versao, evento } },
        create: { processoId, versao, evento },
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
