import type { DecisaoResposta } from '../../generated/prisma/client.js';
import type { Dicionario } from './dto/dicionario.js';
import type { Cenario, Veredito, Fluxo } from './item.js';
export type NovoItem = {
  operacaoId: string;
  sessaoRef: string;
  fluxo: Fluxo;
  tipo: string;
  municipio: string;
  relato: string;
  cenario?: Cenario;
  medicamento?: string;
  contatoNome?: string;
  contatoTelefone?: string;
};

export type Fonte = Dicionario['fontes'][number];
export type SugestaoFonte = Fonte & { texto: string };
export type ConsultaPublica = {
  protocolo: string;
  situacao: string;
  atualizadoEm: Date;
  pendencias: string[];
  minuta_resposta: string | null;
};
export type Decisao = {
  trechos?: string[];
  versao: number;
  texto: string;
  decisao: DecisaoResposta;
  justificativa?: string;
  resultadoTriagem?: Veredito;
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
  estado: string;
  cenario: string;
  resultadoTriagem: Veredito | null;
};
export type ItemDetalhe = ItemResumo & {
  dicionario: Dicionario | null;
  versoes: { numero: number; dicionario: Dicionario | null }[];
  complementos: {
    orientacao: string;
    resposta: string | null;
    data: Date | null;
  }[];
  rotulos: { detalhe: string; indicacao: string };
  justificativaTriagem: string | null;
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

export type VersaoMinutaResumo = {
  numero: number;
  autor: string | null;
  origem: 'IA' | 'GESTOR' | null;
  criadaEm: Date;
  decisao: DecisaoResposta | null;
  publicadaEm: Date | null;
};
export type VersaoMinuta = VersaoMinutaResumo & { conteudo: string };
export type VersaoSalva = VersaoMinuta & { itemVersao: number };
