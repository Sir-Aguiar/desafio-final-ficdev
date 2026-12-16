import type { RequisitoDocumental } from '../../../generated/prisma/client.js';

export interface CadastroRequisito {
  servicoId: string;
  codigo: string;
  nome: string;
  obrigatorio: boolean;
}

export interface FiltroRequisito {
  page: number;
  limit: number;
  ativo?: boolean;
}

export type AtualizacaoRequisito = Partial<
  Pick<RequisitoDocumental, 'nome' | 'obrigatorio' | 'ativo'>
>;

export abstract class RequisitoRepository {
  abstract criar(dados: CadastroRequisito): Promise<RequisitoDocumental>;
  abstract listar(
    servicoId: string,
    filtro: FiltroRequisito,
  ): Promise<{ requisitos: RequisitoDocumental[]; total: number }>;
  abstract buscar(
    servicoId: string,
    id: string,
  ): Promise<RequisitoDocumental | null>;
  abstract editar(
    servicoId: string,
    id: string,
    dados: AtualizacaoRequisito,
  ): Promise<RequisitoDocumental | null>;
}
