import type { ConsultaPublica, SugestaoFonte } from '../item.types.js';
import type { PreVeredito } from '../dto/dicionario.js';
import type {
  NovoItem,
  Decisao,
  ItemResumo,
  ItemDetalhe,
  VersaoMinuta,
  VersaoMinutaResumo,
  VersaoSalva,
  DadosPreVeredito,
  ConfirmarVeredito,
} from '../item.types.js';
export abstract class ItemRepository {
  abstract alterarManifestacao(
    id: string,
    versao: number,
    autor: string | null,
    dados: {
      sugestao?: boolean;
      classificacao?: string;
      orgaoSugerido?: string;
      destino?: string;
      justificativa: string;
    },
  ): Promise<ItemDetalhe>;
  abstract disponivel(): Promise<boolean>;
  abstract registrar(novo: NovoItem): Promise<string>;
  abstract consultar(
    protocolo: string,
    sessaoRef: string,
    web?: boolean,
    /** Titular achado pelo CPF digitado. Processo com titular só abre para ele. */
    titularRef?: string,
  ): Promise<ConsultaPublica | null>;
  /** Complemento com documento de apoio: acha o processo com a mesma regra de titular da consulta. */
  abstract localizarParaDocumento(
    protocolo: string,
    sessaoRef: string,
    web?: boolean,
    titularRef?: string,
  ): Promise<{
    processoId: string;
    aceitaDocumento: boolean;
    aberto: boolean;
  } | null>;
  /** Liga as imagens do complemento e audita, na transação do processo. `fechado`: nada é ligado. */
  abstract documentoDeApoioRecebido(
    id: string,
    sessaoRef: string,
    desde: number,
    executorRef: string,
  ): Promise<string[] | 'fechado'>;
  abstract pedirComplemento(
    id: string,
    versao: number,
    orientacao: string,
    autor: string,
  ): Promise<ItemDetalhe>;
  abstract complementar(
    protocolo: string,
    sessao: string,
    revisao: number,
    resposta: string,
  ): Promise<boolean>;
  abstract fontes(id: string, busca: string): Promise<SugestaoFonte[]>;
  abstract listar(): Promise<ItemResumo[]>;
  abstract detalhar(id: string): Promise<ItemDetalhe>;
  abstract salvarTexto(
    id: string,
    versao: number,
    texto: string,
    servidorId: string,
    trechos?: string[],
  ): Promise<ItemDetalhe>;
  abstract decidir(
    id: string,
    dados: Decisao,
    servidorId: string,
  ): Promise<ItemDetalhe>;
  abstract salvarMinuta(
    id: string,
    versao: number,
    texto: string,
    autor: string,
  ): Promise<VersaoSalva>;
  abstract restaurarOriginal(
    id: string,
    versao: number,
    autor: string,
  ): Promise<VersaoSalva>;
  abstract versoesMinuta(id: string): Promise<VersaoMinutaResumo[]>;
  abstract versaoMinuta(id: string, numero: number): Promise<VersaoMinuta>;
  abstract dadosPreVeredito(id: string): Promise<DadosPreVeredito | null>;
  abstract documentosDoAcervo(
    ids: string[],
  ): Promise<{ id: string; tags: string[]; autor: string | null }[]>;
  abstract gravarPreVeredito(
    id: string,
    pre: PreVeredito,
    falha: boolean,
    agora: Date,
  ): Promise<void>;
  abstract pendentesPreVeredito(limite: number): Promise<string[]>;
  abstract confirmarVeredito(
    id: string,
    dados: ConfirmarVeredito,
    autor: string,
  ): Promise<ItemDetalhe>;
}
