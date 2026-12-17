import { isDeepStrictEqual } from 'node:util';
import { ApplicationError } from '../../../common/errors/application-error.js';
import type { EventoDto } from '../dto/auditoria.dto.js';
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { persistir } from '../../../infra/prisma/db.js';
import { AuditoriaRepository } from './auditoria.repository.js';
@Injectable()
export class PrismaAuditoriaRepository implements AuditoriaRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  receber(dados: EventoDto) {
    return persistir(() =>
      this.db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${dados.chave}))`;
        const anterior = await tx.eventoAuditoria.findUnique({
          where: { chave: dados.chave },
        });
        if (anterior) {
          for (const campo of Object.keys(dados) as (keyof EventoDto)[])
            if (!isDeepStrictEqual(anterior[campo], dados[campo]))
              throw new ApplicationError(409, 'Chave de evento reutilizada.');
          return anterior;
        }
        return tx.eventoAuditoria.create({ data: dados });
      }),
    );
  }
  listar() {
    return persistir(async () => {
      const eventos = await this.db.eventoAuditoria.findMany({
        orderBy: [{ ocorridoEm: 'desc' }, { id: 'desc' }],
      });
      const [usuarios, processos, documentos] = await Promise.all([
        this.db.user.findMany({
          where: {
            id: {
              in: eventos.flatMap((e) =>
                e.executorRef ? [e.executorRef] : [],
              ),
            },
          },
          select: { id: true, nome: true },
        }),
        this.db.processo.findMany({
          where: {
            id: {
              in: eventos
                .filter((e) => e.referenciaTipo !== 'RELATORIO')
                .map((e) => e.referenciaId),
            },
          },
          select: { id: true, protocolo: true },
        }),
        this.db.documento.findMany({ select: { id: true, titulo: true } }),
      ]);
      return eventos.map((e) => ({
        ...e,
        executorNome: usuarios.find((u) => u.id === e.executorRef)?.nome,
        referenciaRotulo:
          processos.find((p) => p.id === e.referenciaId)?.protocolo ??
          e.referenciaId,
        fontesLidas: (
          e.fontes as { documentoId: string; versao: string }[]
        ).map((f) => ({
          titulo:
            documentos.find((d) => d.id === f.documentoId)?.titulo ??
            f.documentoId,
          versao: f.versao,
        })),
      }));
    });
  }
}
