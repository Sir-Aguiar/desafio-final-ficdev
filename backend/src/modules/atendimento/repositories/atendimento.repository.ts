import type {
  Atendimento,
  Canal,
  Prisma,
} from '../../../generated/prisma/client.js';

export interface RegistrarAtendimento {
  acao: 'ORIENTAR' | 'CONFERIR' | 'ACOMPANHAR';
  processoId?: string;
  servicoCategoriaId: string;
  canal: Canal;
}

export abstract class AtendimentoRepository {
  abstract registrar(dados: RegistrarAtendimento): Promise<Atendimento>;
  abstract buscar(
    id: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Atendimento | null>;
}
