import type { Documento } from '../../../generated/prisma/client.js';

export type CadastroDocumento = Pick<
  Documento,
  | 'titulo'
  | 'tipo'
  | 'servicoId'
  | 'modeloEmbedding'
  | 'chaveArquivo'
  | 'nomeArquivo'
  | 'mimeType'
  | 'tamanhoBytes'
> &
  Partial<
    Pick<
      Documento,
      | 'cadastradoPorId'
      | 'descricao'
      | 'autor'
      | 'inicioVigencia'
      | 'fimVigencia'
      | 'tags'
    >
  >;

export interface FiltroDocumento {
  page: number;
  limit: number;
  search?: string;
  servicoId?: string;
  ativo?: boolean;
}

export type DocumentoGestao = Documento & {
  servicoNome: string;
  cadastradoPorNome: string | null;
  trechos: number;
  indexado: boolean;
};

export type TrechoListado = {
  indice: number;
  conteudo: string;
  modeloEmbedding: string;
  criadoEm: Date;
};

export type AtualizacaoDocumento = Partial<
  Pick<
    Documento,
    | 'titulo'
    | 'tipo'
    | 'servicoId'
    | 'descricao'
    | 'autor'
    | 'inicioVigencia'
    | 'fimVigencia'
    | 'tags'
    | 'ativo'
  >
>;

export abstract class DocumentoRepository {
  abstract criar(dados: CadastroDocumento): Promise<Documento>;
  abstract buscar(id: string): Promise<Documento | null>;
  abstract listar(
    filtro: FiltroDocumento,
  ): Promise<{ documentos: DocumentoGestao[]; total: number }>;
  abstract buscarGestao(id: string): Promise<DocumentoGestao | null>;
  abstract listarTrechos(
    documentoId: string,
    filtro: Pick<FiltroDocumento, 'page' | 'limit'>,
  ): Promise<{ trechos: TrechoListado[]; total: number }>;
  abstract listarAtivos(servicoId?: string): Promise<Documento[]>;
  abstract editar(
    id: string,
    dados: AtualizacaoDocumento,
  ): Promise<Documento | null>;
  abstract desativar(id: string): Promise<Documento>;
}
