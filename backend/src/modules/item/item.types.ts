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
  /** Solicitação e manifestação que não é denúncia. Ausente vale `false`. */
  identificado?: boolean;
  /** Só com `cpfStatus = INFORMADO`; nunca em denúncia. */
  titularRef?: string;
  cpfStatus?: 'INFORMADO' | 'RECUSADO' | 'NAO_SE_APLICA';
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
  /** Pré-veredito com a flag de informações incompletas (selo da lista). */
  informacoesIncompletas: boolean;
};
export type ItemDetalhe = ItemResumo & {
  dicionario: Dicionario | null;
  /** Sugestão da IA. Nula só enquanto gera ou se a IA falhou (motivo e). */
  preVeredito: Veredito | null;
  analise: string | null;
  fontes: {
    documentoId: string;
    titulo: string;
    esfera: 'ESTADUAL' | 'NACIONAL' | 'NAO_INFORMADA';
  }[];
  motivosIncompletos: ('a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h')[];
  motivosIncompletosTexto: string[];
  /** SES04: há imagem de encaminhamento anexada? `null` nos demais cenários. */
  encaminhamentoAnexado: boolean | null;
  /** Há imagem de documento de apoio anexada? `null` em manifestação. */
  documentoApoioAnexado: boolean | null;
  /** Aviso ao gestor enquanto a SES04 está sem encaminhamento; `null` caso contrário. */
  avisoSemEncaminhamento: string | null;
  /** Ainda sem pré-veredito e com tentativas restantes. */
  preVereditoPendente: boolean;
  confirmacao: {
    veredito: Veredito;
    analise: string | null;
    justificativa: string | null;
    confirmadoPor: string | null;
    confirmadoEm: Date;
  } | null;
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

export type DadosPreVeredito = {
  denuncia: boolean;
  solicitacao: boolean;
  servicoCodigo: string;
  rotulo: string;
  detalhe: string | null;
  indicacao: string | null;
  /** Há documento de apoio anexado? `null` em manifestação. */
  encaminhamento: boolean | null;
  /** SES04: sem anexo o pré-veredito fica retido (motivo g). */
  exigeEncaminhamento: boolean;
};
export type ConfirmarVeredito = {
  versao: number;
  veredito: Veredito;
  analise?: string;
  justificativa?: string;
  /** Já validada e normalizada pelo serviço. */
  frase: string;
};
