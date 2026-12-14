import { randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { Prisma, Processo } from '../../../generated/prisma/client.js';
import { persistir } from '../../../infra/prisma/db.js';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { CatalogoRepository } from '../../catalogo/repositories/catalogo.repository.js';
import { proximaMovimentacao } from '../movimentacao.js';
import {
  ProcessoRepository,
  type AbrirProcesso,
  type MovimentarProcesso,
} from './processo.repository.js';

const historico = {
  movimentacoes: { orderBy: { revisao: 'asc' } },
} satisfies Prisma.ProcessoInclude;

function gerarProtocolo() {
  const alfabeto = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  return (
    'MT-' + Array.from(randomBytes(12), (byte) => alfabeto[byte % 32]).join('')
  );
}

function aberturaExistente(processo: Processo, dados: AbrirProcesso) {
  if (
    processo.servicoCategoriaId !== dados.servicoCategoriaId ||
    processo.modalidade !== (dados.modalidade ?? null)
  ) {
    throw new ApplicationError(
      409,
      'ID de operação já utilizado em outra abertura.',
    );
  }
  return { id: processo.id, protocolo: processo.protocolo };
}

@Injectable()
export class PrismaProcessoRepository implements ProcessoRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CatalogoRepository) private readonly catalogo: CatalogoRepository,
  ) {}

  buscar(id: string) {
    return persistir(() =>
      this.prisma.processo.findUnique({ where: { id }, include: historico }),
    );
  }

  buscarPorProtocolo(protocolo: string) {
    return persistir(() =>
      this.prisma.processo.findUnique({
        where: { protocolo },
        include: historico,
      }),
    );
  }

  abrir(dados: AbrirProcesso) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const where = { operacaoAberturaId: dados.operacaoId };
        const anterior = await tx.processo.findUnique({ where });
        if (anterior) return aberturaExistente(anterior, dados);

        const { servicoCategoriaId, modalidade } = dados;
        const vinculo = await this.catalogo.exigirAcaoHabilitada(
          servicoCategoriaId,
          'ABRIR',
          tx,
        );
        if (
          (vinculo.categoriaCodigo === 'MANIFESTACOES') !==
          (modalidade != null)
        ) {
          throw new ApplicationError(
            422,
            'Informe modalidade apenas para manifestações.',
          );
        }
        if (
          dados.municipioIbge !== undefined &&
          !/^\d{7}$/.test(dados.municipioIbge)
        ) {
          throw new ApplicationError(422, 'Código IBGE inválido.');
        }
        const anonima = modalidade === 'ANONIMA';
        const id = randomUUID();
        // ON CONFLICT DO NOTHING permite verificar a reentrega ou tentar outro
        // protocolo dentro da mesma transação, inclusive sob concorrência.
        for (let tentativa = 0; tentativa < 5; tentativa++) {
          const protocolo = anonima ? null : gerarProtocolo();
          const insercao = await tx.processo.createMany({
            data: {
              id,
              ...where,
              protocolo,
              servicoCategoriaId,
              modalidade,
              municipioIbge: anonima ? null : dados.municipioIbge,
            },
            skipDuplicates: true,
          });
          if (!insercao.count) {
            const concorrente = await tx.processo.findUnique({ where });
            if (concorrente) return aberturaExistente(concorrente, dados);
            continue;
          }
          const canal = anonima ? 'ANONIMO' : dados.canal;
          await tx.atendimento.create({
            data: {
              servicoCategoriaId,
              processoId: id,
              canal,
              acao: 'ABRIR',
              desfecho: 'PROCESSO_ABERTO',
            },
          });
          await tx.movimentacaoProcesso.create({
            data: {
              processoId: id,
              revisao: 1,
              evento: 'ABERTURA',
              situacaoNova: 'RECEBIDO',
              origem: canal,
            },
          });
          return { id, protocolo };
        }
        throw new ApplicationError(409, 'Falha ao reservar protocolo único.');
      }),
    );
  }

  movimentar(dados: MovimentarProcesso) {
    return persistir(() =>
      this.prisma.$transaction(async (tx) => {
        const id = dados.processoId;
        const atual = await tx.processo.findUniqueOrThrow({ where: { id } });
        const nova = proximaMovimentacao(atual, dados);
        const resultado = await tx.processo.updateMany({
          where: { id, revisao: dados.revisaoEsperada },
          data: {
            situacao: nova.situacao,
            setorAtual: nova.setor,
            encerradoEm: nova.encerradoEm,
            revisao: { increment: 1 },
          },
        });
        if (resultado.count !== 1)
          throw new ApplicationError(409, 'Revisão desatualizada.');
        await tx.movimentacaoProcesso.create({
          data: {
            processoId: id,
            revisao: atual.revisao + 1,
            evento: nova.evento,
            situacaoAnterior: atual.situacao,
            situacaoNova: nova.situacao,
            setorAnterior: atual.setorAtual,
            setorNovo: nova.setor,
            origem: dados.origem,
            responsavelRef: dados.responsavelRef,
            motivo: dados.motivo?.trim(),
          },
        });
        return tx.processo.findUniqueOrThrow({ where: { id } });
      }),
    );
  }
}
