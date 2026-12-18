import type {
  RelatorioGerencial,
  Prisma,
} from '../../../generated/prisma/client.js';
export abstract class RelatorioRepository {
  abstract gerar(
    d: import('../dto/gerar.dto.js').GerarDto,
    autor: string,
  ): Promise<RelatorioGerencial>;
  abstract bloquear(id: string): Promise<void>;
  abstract listar(): Promise<RelatorioGerencial[]>;
  abstract buscar(id: string): Promise<RelatorioGerencial | null>;
  abstract receber(
    chave: string,
    pacote: Prisma.InputJsonValue,
    versoes: Prisma.InputJsonValue,
    id?: string,
    versaoEsperada?: number,
  ): Promise<RelatorioGerencial>;
  abstract atualizar(
    id: string,
    revisao: number,
    dados: Prisma.RelatorioGerencialUpdateManyMutationInput,
    autor: string | null,
    decisao?: string,
  ): Promise<void>;
}
