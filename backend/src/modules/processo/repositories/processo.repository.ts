import type {
  Canal,
  Modalidade,
  MovimentacaoProcesso,
  Processo,
  Situacao,
} from '../../../generated/prisma/client.js';

export interface AbrirProcesso {
  operacaoId: string;
  servicoCategoriaId: string;
  canal: Exclude<Canal, 'ANONIMO'>;
  modalidade?: Modalidade;
  municipioIbge?: string;
}

export type ResultadoAbertura = Pick<Processo, 'id' | 'protocolo'>;
export type ProcessoComHistorico = Processo & {
  movimentacoes: MovimentacaoProcesso[];
};

export type MovimentarProcesso = {
  processoId: string;
  revisaoEsperada: number;
  origem: 'SISTEMA' | 'SERVIDOR';
  responsavelRef?: string;
  motivo?: string;
} & (
  | { evento: 'TRANSFERENCIA'; setorNovo: string }
  | { evento: 'MUDANCA_SITUACAO'; situacaoNova: Situacao }
);

export abstract class ProcessoRepository {
  abstract abrir(dados: AbrirProcesso): Promise<ResultadoAbertura>;
  abstract buscar(id: string): Promise<ProcessoComHistorico | null>;
  abstract buscarPorProtocolo(
    protocolo: string,
  ): Promise<ProcessoComHistorico | null>;
  abstract movimentar(dados: MovimentarProcesso): Promise<Processo>;
}
