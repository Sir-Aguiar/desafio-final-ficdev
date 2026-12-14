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

export abstract class DocumentoRepository {
  abstract criar(dados: CadastroDocumento): Promise<Documento>;
  abstract buscar(id: string): Promise<Documento | null>;
  abstract listarAtivos(servicoId?: string): Promise<Documento[]>;
  abstract desativar(id: string): Promise<Documento>;
}
