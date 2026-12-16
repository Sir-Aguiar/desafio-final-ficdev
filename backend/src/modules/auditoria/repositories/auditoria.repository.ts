import type { EventoDto } from '../dto/auditoria.dto.js';
import type { EventoAuditoria } from '../../../generated/prisma/client.js';
export type EventoLido = EventoAuditoria & {
  executorNome?: string;
  referenciaRotulo?: string;
  fontesLidas?: { titulo: string; versao: string }[];
};
export abstract class AuditoriaRepository {
  abstract receber(dados: EventoDto): Promise<EventoAuditoria>;
  abstract listar(): Promise<EventoLido[]>;
}
