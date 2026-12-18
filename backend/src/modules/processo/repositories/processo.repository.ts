import type {
  Canal,
  CpfStatus,
  DecisaoResposta,
  Modalidade,
  MovimentacaoProcesso,
  PendenciaProcesso,
  Prisma,
  Processo,
  Situacao,
  VersaoRespostaProcesso,
} from '../../../generated/prisma/client.js';

export interface AbrirProcesso {
  operacaoId: string;
  servicoCategoriaId: string;
  canal: Exclude<Canal, 'ANONIMO'>;
  modalidade?: Modalidade;
  municipioIbge?: string;
  /** Processo identificado (não anônimo, não denúncia). Ausente vale `false`. */
  identificado?: boolean;
  /** Titular do CPF. Exige `cpfStatus = INFORMADO` e `identificado`; nunca em denúncia. */
  titularRef?: string;
  /** Ausente vale `NAO_SE_APLICA`. Nunca guarda o número. */
  cpfStatus?: CpfStatus;
}

export type ResultadoAbertura = Pick<Processo, 'id' | 'protocolo'>;
export type ProcessoComHistorico = Processo & {
  movimentacoes: MovimentacaoProcesso[];
  pendencias: PendenciaProcesso[];
};

/** Gravação que precisa valer ou falhar junto com a abertura. */
export type ComplementoDaAbertura = (
  tx: Prisma.TransactionClient,
  processoId: string,
) => Promise<unknown>;

export type ProcessoNaRevisao = {
  processoId: string;
  revisaoEsperada: number;
};

export type NovaPendencia =
  | {
      tipo: 'DOCUMENTO_AUSENTE' | 'DOCUMENTO_ILEGIVEL' | 'DOCUMENTO_INVALIDO';
      requisitoId: string;
      campo?: never;
    }
  | {
      tipo: 'DADO_AUSENTE' | 'DADO_INCONSISTENTE';
      campo: string;
      requisitoId?: never;
    };

export type MovimentarProcesso = ProcessoNaRevisao & {
  origem: 'SISTEMA' | 'SERVIDOR';
  responsavelRef?: string;
  motivo?: string;
} & (
    | { evento: 'TRANSFERENCIA'; setorNovo: string }
    | {
        evento: 'MUDANCA_SITUACAO';
        situacaoNova: Situacao;
        pendencias?: readonly NovaPendencia[];
        pendenciasResolvidasIds?: readonly string[];
      }
  );

export type CriarVersaoResposta = ProcessoNaRevisao & { conteudo: string };

export type DecidirResposta = ProcessoNaRevisao & {
  versaoId: string;
  decisao: DecisaoResposta;
  responsavelRef: string;
  motivo?: string;
};

export type PublicarResposta = ProcessoNaRevisao & { versaoId: string };

export abstract class ProcessoRepository {
  abstract abrir(
    dados: AbrirProcesso,
    complementar?: ComplementoDaAbertura,
  ): Promise<ResultadoAbertura>;
  abstract buscar(id: string): Promise<ProcessoComHistorico | null>;
  abstract buscarPorProtocolo(
    protocolo: string,
  ): Promise<ProcessoComHistorico | null>;
  abstract movimentar(dados: MovimentarProcesso): Promise<Processo>;
  abstract criarVersaoResposta(
    dados: CriarVersaoResposta,
  ): Promise<VersaoRespostaProcesso>;
  abstract decidirResposta(dados: DecidirResposta): Promise<Processo>;
  abstract publicarResposta(dados: PublicarResposta): Promise<Processo>;
  abstract buscarRespostaPublicada(
    processoId: string,
  ): Promise<VersaoRespostaProcesso | null>;
}
