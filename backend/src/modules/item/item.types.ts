import type { DecisaoResposta } from '../../generated/prisma/client.js';
import type { Fluxo } from './item.js';
export type NovoItem = {
  operacaoId: string;
  sessaoRef: string;
  fluxo: Fluxo;
  tipo: string;
  municipio: string;
  relato: string;
  medicamento?: string;
  contatoNome?: string;
  contatoTelefone?: string;
};

export type Decisao = {
  versao: number;
  texto: string;
  decisao: DecisaoResposta;
  justificativa?: string;
  resultadoTriagem?: 'VIAVEL' | 'NAO_VIAVEL';
};

import type {
  MovimentacaoProcesso,
  Prisma,
} from '../../generated/prisma/client.js';
import type { SituacaoDoItem } from './item.js';
export type ItemResumo = {
  id: string;
  protocolo: string | null;
  fluxo: Fluxo;
  tipo: string;
  municipio: string;
  abertoEm: Date;
  situacao: SituacaoDoItem;
  resultadoTriagem: string | null;
};
export type ItemDetalhe = ItemResumo & {
  relato: string;
  historico: MovimentacaoProcesso[];
  medicamento: string | null;
  contatoNome: string | null;
  contatoTelefone: string | null;
  textoResposta: string;
  versao: number;
  classificacao: string | null;
  classificacaoSugerida: string | null;
  historicoClassificacao: Prisma.JsonValue;
  orgaoSugerido: string | null;
  encaminhamentos: Prisma.JsonValue;
  decisoes: {
    numero: number;
    decisao: DecisaoResposta | null;
    autor: string | null;
    decididaEm: Date | null;
    justificativa: string | null;
  }[];
};
