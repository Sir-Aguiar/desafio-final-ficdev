import type {
  Documento,
  Prisma,
  SituacaoIngestao,
} from '../../../generated/prisma/client.js';
import type { OrigemTrecho } from '../origem-trecho.js';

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
  origem: OrigemTrecho | null;
  versao: number | null;
};

export type OrigemDoJob = {
  id: string;
  titulo: string;
  tipo: string;
  servicoId: string;
  modeloEmbedding: string;
  nomeArquivo: string;
  mimeType: string;
  tamanhoBytes: number;
  descricao?: string | null;
  autor?: string | null;
  inicioVigencia?: Date | null;
  fimVigencia?: Date | null;
  tags?: string[];
  chaveArquivo: string;
};

export type JobAberto = {
  id: string;
  documentoId: string;
  versao: number;
  situacao: SituacaoIngestao;
};

export type JobListado = {
  id: string;
  documentoId: string;
  documentoTitulo: string;
  documentoAtivo: boolean;
  versao: number;
  situacao: SituacaoIngestao;
  parametros: Prisma.JsonValue;
  trechos: number;
  codigoErro: string | null;
  motivo: string | null;
  criadoEm: Date;
  iniciadoEm: Date | null;
  concluidoEm: Date | null;
};

export interface FiltroIngestao {
  page: number;
  limit: number;
  situacao?: SituacaoIngestao;
}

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
  abstract abrirJob(
    documento: OrigemDoJob,
  ): Promise<{ job: JobAberto; novo: boolean }>;
  abstract registrarFila(id: string, mensagemFila: string): Promise<void>;
  abstract marcarFalha(id: string, codigoErro: string, motivo: string): Promise<void>;
  abstract listarJobs(
    filtro: FiltroIngestao,
  ): Promise<{ jobs: JobListado[]; total: number }>;
}
